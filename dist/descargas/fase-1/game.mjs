import { DIRECTIONS, HEIGHT, SAVE_KEY, ScriptMachine, WIDTH, readSave, walk } from './runtime.mjs';
import { improveScene } from './enhancements.mjs';

const status = document.querySelector('#estado');
const verify = new URLSearchParams(location.search).has('qa');
const gameData = await fetch('game-data.json').then(response => {
  if (!response.ok) throw new Error('No se pudo cargar el proyecto');
  return response.json();
}).catch(error => {
  status.textContent = error.message;
  throw error;
});
const values = Object.create(null);
const savedItems = new Set(Object.keys(gameData.scenes.Cargar[0].scripts[0][2].reduce((result, block) => {
  if (block[0] === 'load') result[block[1]] = true;
  return result;
}, {})));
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
    this.held = new Map();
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
    const media = new Set(actors.flatMap(actor => [...actor.looks, ...actor.sounds]));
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
    const actorData = gameData.scenes[this.name];
    this.models = actorData.map((data, index) => {
      const button = (this.exploring && data.name in DIRECTIONS) || data.scripts.some(([event]) => event === 'tap');
      const sprite = data.looks.length ? this.add.image(WIDTH / 2, HEIGHT / 2, data.looks[0]).setName(data.name) : null;
      const actor = { data, sprite, button, index };
      if (sprite) {
        let depth = index;
        if (this.exploring && button && !/^(Cofre|Portal)/.test(data.name)) depth = 900 + index;
        sprite.setDepth(depth);
      }
      if (button && sprite) this.bind(actor);
      return [data.name, actor];
    });
    this.actors = new Map(this.models);
    this.machine = new ScriptMachine(this, values);
    this.extra = improveScene(this, values);
    this.machine.start(this.models.map(([, actor]) => actor));
    if (this.exploring) {
      this.visible(this.actors.get('Darius — capa delantera'), false);
      this.renderExplorer();
    }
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
      };
    }
  }

  inspect() {
    return {
      actors: [...this.actors].filter(([, a]) => a.sprite?.visible).map(([name, a]) => {
        const { x, y, width, height } = a.sprite.getBounds();
        return { name, x, y, width, height, cx: a.sprite.x, cy: a.sprite.y, depth: a.sprite.depth, button: a.button };
      }),
      labels: [...this.labels].filter(([, t]) => t.visible && t.text).map(([name, t]) => {
        const { x, y, width, height } = t.getBounds();
        return { name, x, y, width, height, text: t.text };
      }),
    };
  }

  bind(actor) {
    const { sprite, data } = actor;
    const direction = this.exploring && data.name in DIRECTIONS;
    if (direction) {
      const area = new Phaser.Geom.Circle(sprite.width / 2, sprite.height / 2, 45);
      sprite.setInteractive(area, Phaser.Geom.Circle.Contains);
      sprite.input.cursor = 'pointer';
    } else {
      sprite.setInteractive({ useHandCursor: true });
    }
    sprite.on('pointerover', () => sprite.setTint(0xffedc2));
    sprite.on('pointerout', () => sprite.clearTint());
    if (direction) {
      sprite.on('pointerdown', pointer => {
        this.held.set(pointer.id, data.name);
        this.move(16.7);
      });
    } else {
      const pressed = new Set();
      sprite.on('pointerdown', pointer => pressed.add(pointer.id));
      sprite.on('pointerupoutside', pointer => pressed.delete(pointer.id));
      sprite.on('pointerup', pointer => {
        if (!pressed.delete(pointer.id)) return;
        if (data.name === 'CONTINUAR' && !this.saved) {
          this.notify('Todavía no hay una partida guardada.');
          return;
        }
        this.machine.tap(actor);
      });
    }
  }

  release(pointer) {
    this.held.delete(pointer.id);
  }

  clearHeld() {
    this.held.clear();
    this.input.keyboard.resetKeys();
  }

  ownsMovement(actor) {
    return this.exploring && actor.data.name === 'Darius explorador';
  }

  move(delta) {
    if (values.Bloqueo) {
      const crossing = this.actors.get('Darius — capa delantera').sprite;
      crossing.setDepth(crossing.y + crossing.displayHeight / 2);
      this.walking = false;
      return;
    }
    let dx = 0;
    let dy = 0;
    const held = new Set(this.held.values());
    for (const [name, [vx, vy]] of Object.entries(DIRECTIONS)) {
      if (held.has(name) || this.inputKeys[name].some(key => key.isDown)) {
        dx += vx;
        dy += vy;
      }
    }
    const amount = Math.min(delta, 40) / Math.max(1, Math.hypot(dx, dy));
    const [x, y] = walk(values.X, values.Y, dx * 0.42 * amount, dy * 0.16 * amount);
    this.walking = x !== values.X || y !== values.Y;
    values.X = x;
    values.Y = y;
    if (dx) this.look(this.actors.get('Darius explorador'), dx > 0 ? 1 : 2);
    this.renderExplorer();
  }

  renderExplorer() {
    const actor = this.actors.get('Darius explorador');
    this.place(actor, values.X, values.Y);
    actor.sprite.setVisible(!values.Bloqueo);
    const groundDepth = sprite => sprite.y + sprite.displayHeight / 2;
    const portal = this.actors.get('Portal del guardián').sprite;
    const chest = this.actors.get('Cofre del sendero').sprite;
    portal.setDepth(groundDepth(portal));
    chest.setDepth(groundDepth(chest));
    actor.sprite.setDepth(groundDepth(actor.sprite));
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
    const room = Math.max(40, Math.min(text.x, WIDTH - text.x) * 2 - 22);
    const base = text.getData('baseSize');
    text.setFontSize(base);
    if (text.width > room) text.setFontSize(Math.max(14, Math.floor(base * room / text.width)));
  }

  change(name, old, value) {
    return this.extra?.change(name, old, value) ?? value;
  }

  go(name) {
    if (!(name in gameData.scenes)) throw new Error('Escena desconocida: ' + name);
    this.scene.restart({ name });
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
      const records = Object.fromEntries(Object.entries(snapshot).filter(([name]) => savedItems.has(name) || name.startsWith('Maestría ')));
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
  type: Phaser.AUTO,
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
