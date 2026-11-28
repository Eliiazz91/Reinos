import { DIRECTIONS, HEIGHT, SAVE_KEY, ScriptMachine, WIDTH, readSave, walk } from './runtime.mjs';
import { explorationActors, setupExplorer } from './explorer.mjs';
import { atmosphere, loadArt, skinScene } from './skin.mjs';
import { extraMedia, improveScene } from './enhancements.mjs';

const status = document.querySelector('#estado');
const query = new URLSearchParams(location.search);
const verify = query.has('qa');
const gameData = await fetch('game-data.json').then(response => {
  if (!response.ok) throw new Error('No se pudo cargar el proyecto');
  return response.json();
}).catch(error => {
  status.textContent = error.message;
  throw error;
});
await document.fonts.load('600 20px Cinzel').catch(() => []);
const values = Object.create(null);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const savedItems = new Set(Object.keys(gameData.scenes.Cargar[0].scripts[0][2].reduce((result, block) => {
  if (block[0] === 'load') result[block[1]] = true;
  return result;
}, {})));
const saveTools = document.querySelector('#partida');
const saveStatus = document.querySelector('#estado-partida');
document.querySelector('#exportar').addEventListener('click', () => {
  const data = readSave(localStorage);
  if (!data) {
    saveStatus.textContent = 'Guarda una partida desde Eldoria primero.';
    return;
  }
  const href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, values: data })], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = 'Tres-Reinos-partida.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
});
document.querySelector('#importar').addEventListener('change', async event => {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 262144) throw new Error('Archivo demasiado grande.');
    const raw = await file.text();
    const data = readSave({ getItem: () => raw });
    if (!data || !Number.isInteger(data.Capitulo) || data.Capitulo < 1 || data.Capitulo > 7 || !Number.isFinite(data.Oro)) {
      throw new Error('Formato de partida inválido.');
    }
    const safe = Object.fromEntries(Object.entries(data).filter(([key, value]) =>
      (savedItems.has(key) || /^(Maestría [1-3]|Alijo [1-6])$/.test(key)) && Number.isFinite(value)));
    if (readSave(localStorage) && !confirm('¿Reemplazar la partida guardada de este navegador?')) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, values: safe }));
    location.reload();
  } catch (error) {
    saveStatus.textContent = error.message || 'No se pudo importar la partida.';
  } finally {
    input.value = '';
  }
});
if (!verify && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
let residentMedia = new Set();
const keysForDirections = { '▲': ['UP', 'W'], '▼': ['DOWN', 'S'], '◀': ['LEFT', 'A'], '▶': ['RIGHT', 'D'] };

class Chronicle extends Phaser.Scene {
  constructor() {
    super('cronicas');
  }

  init({ name = 'Inicio' } = {}) {
    this.name = name;
    this.exploring = /^Explorar[1-6]$/.test(name);
    this.models = [];
    this.labels = new Map();
    this.explorer = null;
    this.skin = null;
    this.atmosphere = null;
    this.transitioning = false;
    this.reducedMotion = reduceMotion.matches;
    this.saved = readSave(localStorage);
    this.loadingFailed = false;
    this.walking = false;
    this.roll = null;
    this.activeSound = new Set();
    if (name === 'Inicializar' || name === 'Cargar') {
      for (const name of Object.keys(values)) delete values[name];
    }
  }

  preload() {
    status.textContent = 'Cargando…';
    status.hidden = false;
    this.load.once('loaderror', () => {
      this.loadingFailed = true;
      status.textContent = 'Falta un recurso. Recarga la página para volver a intentar.';
    });
    this.inputKeys = {};
    for (const [direction, names] of Object.entries(keysForDirections)) {
      this.inputKeys[direction] = names.map(key => this.input.keyboard.addKey(key));
    }
    const actors = gameData.scenes[this.name];
    const media = new Set([
      ...actors.flatMap(actor => [...actor.looks, ...actor.sounds]),
      ...extraMedia(this.name, gameData),
    ]);
    for (const file of residentMedia) {
      if (media.has(file)) continue;
      if (gameData.assets[file] === 'images' && this.textures.exists(file)) this.textures.remove(file);
      if (gameData.assets[file] === 'sounds' && this.cache.audio.exists(file)) this.cache.audio.remove(file);
    }
    residentMedia = media;
    for (const file of media) {
      if (gameData.assets[file] === 'images' && !this.textures.exists(file)) {
        this.load.image(file, 'assets/' + file);
      } else if (gameData.assets[file] === 'sounds' && !this.cache.audio.exists(file)) {
        this.load.audio(file, 'assets/' + file);
      }
    }
  }

  create() {
    if (this.loadingFailed) return;
    status.hidden = true;
    saveTools.hidden = this.name !== 'Inicio';
    if (saveTools.hidden) saveTools.open = false;
    loadArt(this);
    const source = gameData.scenes[this.name];
    const actorData = this.exploring ? explorationActors(source) : source;
    this.models = actorData.map((data, index) => {
      const button = data.scripts.some(([event]) => event === 'tap');
      const sprite = data.looks.length ? this.add.image(WIDTH / 2, HEIGHT / 2, data.looks[0]).setName(data.name) : null;
      const actor = { data, sprite, button, index };
      if (sprite) {
        let depth = index;
        if (this.exploring && button && !/^(Cofre|Portal)/.test(data.name)) depth = 900 + index;
        sprite.setDepth(depth);
      }
      if (this.exploring && data.name in DIRECTIONS) sprite?.setVisible(false);
      if (button && sprite && !(data.name in DIRECTIONS)) this.bind(actor);
      return [data.name, actor];
    });
    this.actors = new Map(this.models);
    this.machine = new ScriptMachine(this, values);
    this.extra = improveScene(this, values, gameData);
    this.machine.start(this.models.map(([, actor]) => actor));
    this.extra?.ready?.();
    this.skin = skinScene(this, values);
    const camera = this.cameras.main;
    camera.setScroll(0, 0);
    if (this.exploring) this.explorer = setupExplorer(this, values);
    this.atmosphere = atmosphere(this, values);
    if (!this.reducedMotion && !['Inicializar', 'Cargar'].includes(this.name)) camera.fadeIn(240, 8, 15, 18);
    this.input.on('pointerup', this.release, this);
    this.input.on('pointerupoutside', this.release, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.clearHeld, this);
    const cancellation = new AbortController();
    const cancel = () => this.clearHeld();
    this.game.canvas.addEventListener('touchcancel', cancel, { signal: cancellation.signal });
    document.addEventListener('visibilitychange', cancel, { signal: cancellation.signal });
    this.events.once('shutdown', () => {
      cancellation.abort();
      this.clearHeld();
      this.game.events.off(Phaser.Core.Events.BLUR, this.clearHeld, this);
      for (const sound of this.activeSound) sound.destroy();
      this.activeSound.clear();
    });
    if (verify) {
      const readyName = this.name;
      window.chronicle = {
        name: () => readyName,
        state: () => ({ ...values }),
        inspect: () => this.inspect(),
        seed: patch => Object.assign(values, patch),
        jump: name => this.go(name),
        seedRoll: value => { this.roll = value; },
        extra: () => this.extra?.inspect?.() ?? {},
        joystick: () => this.explorer?.controls,
        viewport: () => ({ x: camera.scrollX, y: camera.scrollY, fade: camera.fadeEffect.isRunning }),
      };
    }
  }

  inspect() {
    return {
      actors: [...this.actors].filter(([, a]) => a.sprite?.visible).map(([name, a]) => {
        const { x, y, width, height } = a.sprite.getBounds();
        return { name, x, y, width, height, cx: a.sprite.x, cy: a.sprite.y, depth: a.sprite.depth, opacity: a.sprite.alpha, button: a.button };
      }),
      labels: [...this.labels].filter(([, t]) => t.visible && t.text).map(([name, t]) => {
        const { x, y, width, height } = t.getBounds();
        return { name, x, y, width, height, text: t.text };
      }),
    };
  }

  bind(actor) {
    const { sprite, data } = actor;
    const pressed = new Set();
    sprite.setInteractive({ useHandCursor: true });
    sprite.on('pointerover', () => sprite.setTint(0xffedc2));
    sprite.on('pointerout', () => sprite.clearTint());
    sprite.on('pointerdown', pointer => pressed.add(pointer.id));
    sprite.on('pointerupoutside', pointer => pressed.delete(pointer.id));
    sprite.on('pointerup', pointer => {
      if (!pressed.delete(pointer.id) || this.transitioning) return;
      if (data.name === 'CONTINUAR' && !this.saved) {
        this.notify('Todavía no hay una partida guardada.');
        return;
      }
      if (this.exploring && ['ENTRAR AL PORTAL', 'Portal del guardián'].includes(data.name)) {
        this.explorer.activate();
        return;
      }
      this.machine.tap(actor);
    });
  }

  release(pointer) {
    this.explorer?.released(pointer);
  }

  clearHeld() {
    this.explorer?.reset();
    this.input.keyboard.resetKeys();
  }

  ownsMovement() {
    return false;
  }

  move(delta) {
    this.walking = false;
    if (values.Bloqueo || this.transitioning) return;
    let [dx, dy] = this.explorer.vector();
    for (const [name, [vx, vy]] of Object.entries(DIRECTIONS)) {
      if (this.inputKeys[name].some(key => key.isDown)) {
        dx += vx;
        dy += vy;
      }
    }
    const amount = Math.min(delta, 40) / Math.max(1, Math.hypot(dx, dy));
    const [x, y] = walk(values.X, values.Y, dx * 0.44 * amount, dy * 0.19 * amount);
    this.walking = x !== values.X || y !== values.Y;
    values.X = x;
    values.Y = y;
    this.explorer.update(delta, dx);
  }

  update(_, delta) {
    if (!this.machine || this.loadingFailed || this.machine.pendingScene) return;
    if (this.exploring) this.move(delta);
    this.machine.tick(delta);
    for (const [name, text] of this.labels) {
      const value = String(values[name] ?? '');
      if (text.text !== value) {
        text.setText(value);
        this.fitText(text);
      }
    }
    this.extra?.update(delta);
    this.atmosphere?.(delta);
  }

  onBroadcast(message) {
    this.extra?.send?.(message);
  }

  random() {
    return this.roll ?? Math.random();
  }

  sensor(kind) {
    const pointer = this.input.activePointer;
    if (kind === 'FINGER_X') return pointer.x - WIDTH / 2;
    if (kind === 'FINGER_Y') return HEIGHT / 2 - pointer.y;
    return +pointer.isDown;
  }

  place(actor, x, y) {
    actor.sprite?.setPosition(WIDTH / 2 + x, HEIGHT / 2 - y);
  }

  glide(actor, x, y, duration) {
    if (!actor.sprite) return;
    if (!duration) this.place(actor, x, y);
    else this.tweens.add({ targets: actor.sprite, x: WIDTH / 2 + x, y: HEIGHT / 2 - y, duration, ease: 'Linear' });
  }

  look(actor, index) {
    if (!actor.sprite || !actor.data.looks.length) return;
    const file = actor.data.looks[Phaser.Math.Clamp(Math.floor(Number(index) || 1), 1, actor.data.looks.length) - 1];
    if (actor.sprite.texture.key !== file) {
      actor.sprite.setTexture(file);
      if (actor.sprite.input) actor.sprite.setSizeToFrame();
    }
  }

  visible(actor, show) {
    actor.sprite?.setVisible(show);
    for (const text of actor.texts ?? []) text.setVisible(show);
  }

  showText(actor, name, x, y, size, color) {
    let text = this.labels.get(name);
    if (!text) {
      text = this.add.text(WIDTH / 2 + x, HEIGHT / 2 - y, '', {
        fontFamily: 'Georgia, serif', color,
        padding: { x: 5, y: 2 }, stroke: '#15130f', strokeThickness: 4,
      }).setOrigin(0.5).setDepth(1200);
      this.labels.set(name, text);
      (actor.texts ??= []).push(text);
    }
    let pixelSize = Math.round(size * 0.61);
    if (name === 'Mensaje') {
      if (this.exploring) text.setY(668);
      else if (['Mapa', 'Mazmorra'].includes(this.name)) text.setY(686);
      else if (['Equipo', 'Talentos', 'Edificios'].includes(this.name)) text.setY(693);
      else if (this.name.startsWith('Batalla') || this.name === 'Tutorial') text.setY(689);
    }
    if (['Equipo', 'Talentos', 'Edificios'].includes(this.name) && y === 232) text.setY(143);
    if (this.name.startsWith('Batalla') && y === -312 && ['Daño', 'Pociones'].includes(name)) text.setY(689);
    if (this.exploring && name === 'Botín texto') text.setY(699);
    if (name.startsWith('Talento ')) pixelSize = Math.min(pixelSize, 23);
    text.setData('baseSize', pixelSize);
    text.setText(String(values[name] ?? ''));
    this.fitText(text);
  }

  fitText(text) {
    const room = text.getData('maxWidth') ?? Math.max(40, Math.min(text.x, WIDTH - text.x) * 2 - 22);
    const base = text.getData('baseSize');
    text.setFontSize(base);
    if (text.width > room) text.setFontSize(Math.max(14, Math.floor(base * room / text.width)));
  }

  change(name, old, value) {
    return this.extra?.change?.(name, old, value) ?? value;
  }

  go(name) {
    if (!(name in gameData.scenes)) throw new Error('Escena desconocida: ' + name);
    if (this.transitioning) return;
    const immediate = this.reducedMotion || ['Inicializar', 'Cargar'].includes(this.name);
    if (immediate) {
      this.scene.restart({ name });
      return;
    }
    this.transitioning = true;
    this.clearHeld();
    const camera = this.cameras.main;
    const finish = () => this.scene.restart({ name });
    const defeat = /^(Victoria|Derrota)/.test(name) && /^(Batalla|Tutorial)/.test(this.name);
    const fade = () => {
      camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, finish);
      camera.fadeOut(190, 8, 15, 18);
    };
    if (defeat) this.time.delayedCall(390, fade);
    else fade();
  }

  play(file) {
    if (!this.cache.audio.exists(file)) return;
    const sound = this.sound.add(file);
    this.activeSound.add(sound);
    sound.once('complete', () => {
      this.activeSound.delete(sound);
      sound.destroy();
    });
    sound.play();
  }

  notify(message) {
    this.notice?.destroy();
    const text = this.add.text(780, 644, message, {
      fontFamily: 'Georgia, serif', fontSize: 27, color: '#fff3ce',
      backgroundColor: '#231e15', padding: { x: 20, y: 9 },
    }).setOrigin(0.5).setDepth(2000);
    this.notice = text;
    this.time.delayedCall(2800, () => text.destroy());
  }

  persist(snapshot) {
    try {
      const records = Object.fromEntries(Object.entries(snapshot).filter(([name]) => savedItems.has(name)));
      this.extra?.persist(records);
      localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 1, values: records }));
      this.saved = records;
    } catch {
      values.Mensaje = 'No se pudo guardar. Comprueba el almacenamiento del navegador.';
      this.notify(values.Mensaje);
    }
  }
}

new Phaser.Game({
  type: verify && query.has('canvas') ? Phaser.CANVAS : Phaser.AUTO,
  fps: { smoothStep: false },
  parent: 'juego',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#12150f',
  scene: [Chronicle],
  input: { activePointers: 4, touch: { capture: true } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: false },
  callbacks: { postBoot: game => game.canvas.setAttribute('aria-label', 'Pantalla del juego') },
});
