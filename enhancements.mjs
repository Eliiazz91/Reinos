import { groundDepth } from './runtime.mjs';
const heroes = ['Darius', 'Lyra', 'Kael'];
const palette = [0xe5b869, 0x90dca6, 0xbeb1f9];
const masteries = [
  { name: 'Juramento del acero', detail: '+8 de daño por rango', bonus: 8 },
  { name: 'Eco de la cazadora', detail: '+6 de daño y 1 de vigor por rango', bonus: 6 },
  { name: 'Llama del alba', detail: '+5 de daño y 3 PV propios por rango', bonus: 5 },
];
const caches = [[105, 18], [-30, 30], [195, -45], [-105, 15], [278, -25], [65, 38]];
const rarities = ['Común', 'Poco común', 'Raro', 'Épico', 'Legendario', 'Mítico'];
const echoes = [
  { scene: 'Batalla2', name: 'Centinela', hint: 'Armadura · reduce 4 de daño físico', bonus: 8 },
  { scene: 'Batalla3', name: 'Acechador', hint: 'Emboscada · inflige 4 de daño adicional', bonus: 0 },
  { scene: 'Batalla5', name: 'Devorador', hint: 'Vigor · comienza con 18 PV adicionales', bonus: 18 },
];
const masterKey = index => 'Maestría ' + (index + 1);
const extraKey = key => /^(Maestría [1-3]|Alijo [1-6])$/.test(key);
const rank = (values, index) => Phaser.Math.Clamp(Number(values[masterKey(index)]) || 0, 0, 3);

function panel(scene, x, y, width, height, accent = 0xb89250, depth = 1400) {
  const plate = scene.add.graphics().setDepth(depth);
  plate.fillStyle(0x0e181b, 0.97).fillRoundedRect(x, y + 3, width, height, 10);
  plate.fillGradientStyle(0x26363a, 0x26363a, 0x10181b, 0x10181b, 1)
    .fillRect(x + 5, y + 5, width - 10, height - 10);
  plate.lineStyle(2, accent, 0.9).strokeRoundedRect(x, y, width, height, 10);
  plate.lineStyle(1, accent, 0.35).strokeRoundedRect(x + 5, y + 5, width - 10, height - 10, 6);
  return plate;
}

function caption(scene, x, y, text, size = 25, color = '#efdfbc', depth = 1401) {
  return scene.add.text(x, y, text, {
    fontFamily: 'Georgia, serif', color, fontSize: size,
    stroke: '#100e0b', strokeThickness: 2,
  }).setOrigin(0.5).setDepth(depth);
}

function plateButton(scene, x, y, width, height, label, accent, action) {
  const plate = panel(scene, x - width / 2, y - height / 2, width, height, accent);
  const title = caption(scene, x, y, label, 23);
  const hit = scene.add.zone(x, y, width, height).setDepth(1402).setInteractive({ useHandCursor: true });
  const pointers = new Set();
  hit.on('pointerdown', pointer => pointers.add(pointer.id));
  hit.on('pointerupoutside', pointer => pointers.delete(pointer.id));
  hit.on('pointerover', () => title.setColor('#fff5d6'));
  hit.on('pointerout', () => title.setColor('#efdfbc'));
  hit.on('pointerup', pointer => { if (pointers.delete(pointer.id)) action(); });
  return { plate, title, hit };
}

function masteryTree(scene, values) {
  const columns = [['Fuerza', 'Bastión', 'Liderazgo'], ['Precisión', 'Veneno', 'Evasión'], ['Arcano', 'Incendio', 'Barrera']];
  const rows = [282, 373, 464];
  const lanes = scene.add.graphics().setDepth(1100);
  const tiles = masteries.map(({ name, detail }, index) => {
    const x = 275 + index * 510;
    const tile = plateButton(scene, x, 567, 424, 66, name, palette[index], () => {
      const level = rank(values, index);
      if (level >= 3) values.Mensaje = 'Esta maestría alcanzó el rango máximo.';
      else if (values.Academia < 3 || values['Talento C ' + (index + 1)] < 2 || values.Puntos < 2) {
        values.Mensaje = 'Maestría: requiere Academia 3, talento III al rango 2 y 2 puntos.';
      } else {
        values.Puntos -= 2;
        values[masterKey(index)] = level + 1;
        values.Mensaje = name + ' · rango ' + (level + 1) + '/3';
        scene.persist({ ...scene.saved, ...values });
      }
    });
    tile.title.setY(555);
    caption(scene, x, 580, detail, 17, '#d5c8ad');
    const progress = caption(scene, x + 177, 553, '', 17, '#f3cd82');
    return { tile, progress };
  });
  return {
    ready() {
      scene.actors.get('VOLVER').sprite.setPosition(780, 639);
      columns.forEach((items, c) => {
        const x = 275 + 510 * c;
        lanes.fillStyle(0x0c121e, 1).fillRect(x - 230, 250, 460, 350);
        lanes.lineStyle(2, palette[c], 0.7).lineBetween(x, 290, x, 534);
        items.forEach((name, r) => {
          const sprite = scene.actors.get(name).sprite;
          sprite.setY(rows[r]).setDepth(1150);
          scene.labels.get('Talento ' + 'ABC'[r] + ' ' + (c + 1))?.setY(rows[r] - 12);
        });
      });
    },
    update() {
      tiles.forEach(({ progress }, i) => {
        const text = rank(values, i) + '/3';
        if (progress.text !== text) progress.setText(text);
      });
    },
    inspect: () => tiles.map(({ tile: { hit } }, i) => ({ name: masteries[i].name, x: hit.x, y: hit.y, width: hit.width, height: hit.height })),
  };
}

function forgeCatalogue(scene, values) {
  panel(scene, 40, 585, 1480, 35);
  const label = caption(scene, 780, 602, 'Toca una pieza para inspeccionar sus atributos.', 22);
  for (const [name, actor] of scene.actors) {
    if (!/ [1-3]$/.test(name)) continue;
    const sprite = actor.sprite;
    sprite.setInteractive({ useHandCursor: true });
    sprite.on('pointerup', () => {
      const [part, hero] = name.split(' ');
      const level = Phaser.Math.Clamp(values[name] || 1, 1, 6);
      const distance = level - 1;
      const stats = {
        Arma: `+${8 * distance} ataque`,
        Armadura: `−${3 * distance} daño recibido`,
        Casco: `−${2 * distance} daño recibido`,
        Pantalones: `−${2 * distance} daño recibido`,
        Botas: `+${2 * distance}% evasión`,
        Guantes: `+${3 * distance} daño`,
        Anillo: `+${2 * distance} daño`,
        Amuleto: `+${8 * distance} PV máximos`,
      };
      label.setText(`${heroes[hero - 1]} · ${part} · ${rarities[level - 1]} · ${stats[part]}`);
    });
  }
  return { update() {}, inspect: () => ({ inspectedItem: label.text }) };
}

function moteTexture(scene) {
  if (scene.textures.exists('brasa')) return;
  const texture = scene.textures.createCanvas('brasa', 24, 24);
  const ctx = texture.context;
  const glow = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.22, 'rgba(255,255,255,0.92)');
  glow.addColorStop(0.52, 'rgba(255,255,255,0.28)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 24, 24);
  texture.refresh();
}

function burst(scene, x, y, color, count = 14) {
  moteTexture(scene);
  const emitter = scene.add.particles(x, y, 'brasa', {
    emitting: false, speed: { min: 40, max: 205 }, angle: { min: 190, max: 350 },
    scale: { start: 0.95, end: 0.1 }, alpha: { start: 0.96, end: 0 },
    lifespan: { min: 280, max: 570 }, gravityY: 95, tint: color, blendMode: 'ADD',
  }).setDepth(1150);
  emitter.explode(count);
  scene.time.delayedCall(610, () => emitter.destroy());
}

function trail(scene, values, number) {
  const [x, y] = caches[number - 1];
  const key = 'Alijo ' + number;
  moteTexture(scene);
  const marker = scene.add.particles(780 + x, 360 - y + 68, 'brasa', {
    tint: [0xeacb81, 0xffecb5], frequency: 125, maxAliveParticles: 12,
    speedX: { min: -18, max: 18 }, speedY: { min: -36, max: -11 },
    lifespan: 760, alpha: { start: 0.9, end: 0 }, scale: { start: 1, end: 0.14 },
    blendMode: 'ADD',
  }).setDepth(560);
  const discovery = plateButton(scene, 780 + x, 360 - y + 9, 215, 55, 'Recoger alijo', 0xf0c477, () => {
    if (values[key] || values.Bloqueo || !near()) return;
    values[key] = 1;
    values.Oro += 12 + number * 4;
    values.Material += 1;
    values['Botín texto'] = `Alijo recuperado · +${12 + number * 4} oro · +1 material`;
    burst(scene, marker.x, marker.y, [0xffce72, 0xffffff], 22);
    chime(scene, [440, 554.37, 659.25, 880]);
    scene.persist({ ...scene.saved, ...values });
  });
  function near() {
    return Math.abs(values.X - x) < 90 && Math.abs(values.Y - y) < 30;
  }
  function show(visible) {
    discovery.plate.setVisible(visible);
    discovery.title.setVisible(visible);
    discovery.hit.setVisible(visible);
    discovery.hit.input.enabled = visible;
  }
  show(false);
  const walker = scene.actors.get('Darius explorador').sprite;
  let stepTimer = 0;
  return {
    update(dt) {
      marker.setVisible(!values[key]);
      show(!values[key] && near() && !values.Bloqueo);
      if (scene.walking && !scene.reducedMotion) {
        stepTimer += dt;
        if (stepTimer > 225) {
          stepTimer = 0;
          burst(scene, walker.x, walker.y + 77, [0xbba47c, 0xd4b992], 3);
        }
      }
    },
    inspect: () => ({ x, y, key, button: discovery.hit.visible ? { x: discovery.hit.x, y: discovery.hit.y } : null }),
  };
}

export function extraMedia(name, data) {
  return name === 'BatallaRoguelike'
    ? echoes.map(echo => data.scenes[echo.scene].find(actor => actor.name === 'Jefe').looks[0])
    : [];
}

function battle(scene, values, data) {
  const fighter = name => scene.actors.get(name).sprite;
  const sprites = [...heroes, 'Jefe'].map(fighter);
  let booted = false;
  let time = 0;
  let hits = 0;
  let lastHit = 0;
  let maxKael = 0;
  let flash = 0;
  let lastTurn = 0;
  let trait = null;
  if (scene.name === 'BatallaRoguelike' && values.Habitación > 1 && values.Habitación < 10) {
    trait = echoes[(values.Habitación - 2) % echoes.length];
    const texture = data.scenes[trait.scene].find(actor => actor.name === 'Jefe').looks[0];
    fighter('Jefe').setTexture(texture);
    panel(scene, 893, 545, 642, 33, 0x8a79a8, 1110);
    caption(scene, 1214, 561, trait.name + ' · ' + trait.hint, 19, '#e4d6ff', 1111);
  }
  const active = scene.add.graphics().setDepth(1130);
  const fallen = new Set();
  const shadows = sprites.map((sprite, i) => scene.add.image(0, 0, 'ground-shadow')
    .setDisplaySize(i === 3 ? 225 : 145, i === 3 ? 44 : 29).setDepth(0.8));
  const flags = { mastery: '', trait: trait?.name ?? '', hits: 0, hit: 0 };

  function hit(sprite, amount, color, defeated) {
    const x = sprite.x + Phaser.Math.Between(-25, 25);
    const y = sprite.y - sprite.displayHeight * 0.27;
    burst(scene, sprite.x, sprite.y, [color, 0xffe3b3], amount > 40 ? 25 : 14);
    const label = caption(scene, x, y, '−' + amount, 48,
      '#' + color.toString(16).padStart(6, '0'), 1210);
    scene.tweens.add({ targets: label, y: y - 85, alpha: { from: 1, to: 0 }, scale: { from: 1.12, to: 0.9 },
      ease: 'Cubic.easeOut', duration: 830, onComplete: () => label.destroy() });
    sprite.setTintFill(0xffeee0);
    scene.time.delayedCall(95, () => sprite.clearTint());
    if (defeated) {
      fallen.add(sprite);
      scene.tweens.killTweensOf(sprite);
      scene.tweens.add({ targets: sprite, y: sprite.y + 32, rotation: sprite === sprites[3] ? 0.24 : -0.25,
        alpha: 0.22, duration: scene.reducedMotion ? 70 : 375, ease: 'Cubic.easeOut' });
    } else if (!scene.reducedMotion) {
      scene.tweens.add({ targets: sprite, rotation: sprite === sprites[3] ? 0.10 : -0.10,
        yoyo: true, duration: 82, ease: 'Sine.easeOut' });
    }
    flags.hits = ++hits;
    flags.hit = lastHit = amount;
  }

  function change(name, old, value) {
    if (!booted) {
      if (name === 'Enemigo' && trait) return value + trait.bonus;
      if (name === 'PV3') maxKael = value;
      return value;
    }
    if ((name === 'Enemigo' || /^PV[1-3]$/.test(name)) && typeof old === 'number' && value < old && old > 0) {
      const isEnemy = name === 'Enemigo';
      const selected = Math.max(0, (values.Anterior || values.Turno || 1) - 1);
      if (isEnemy && trait?.name === 'Centinela' && values.Accion === 1 && values.Bloqueo) {
        value = Math.min(old - 1, value + 4);
      }
      if (!isEnemy && trait?.name === 'Acechador' && values.Bloqueo) value -= 4;
      const depth = rank(values, selected);
      if (isEnemy && /^Batalla/.test(scene.name) && ![0, undefined].includes(values.Daño)
          && values.Accion === 6 && values.Bloqueo && depth && old - value === values.Daño) {
        const mastery = masteries[selected];
        value -= mastery.bonus * depth;
        if (selected === 1) values.Vigor = Math.min(10, (values.Vigor || 0) + depth);
        if (selected === 2) {
          values.PV3 = Math.min(maxKael, values.PV3 + depth * 3);
        }
        flags.mastery = mastery.name;
        chime(scene, [[293.66, 440, 587.33], [392, 493.88, 587.33], [349.23, 523.25, 698.46]][selected]);
        const notice = caption(scene, 780, 264, mastery.name, 34, '#ffe09a', 1210);
        scene.tweens.add({ targets: notice, y: 221, alpha: 0, duration: 1100, onComplete: () => notice.destroy() });
      }
      const sprite = isEnemy ? sprites[3] : sprites[Number(name.slice(2)) - 1];
      hit(sprite, Math.min(old, old - value), isEnemy ? 0xffc571 : 0xff8e9e, value <= 0);
      return value;
    }
    return value;
  }

  function update(dt) {
    booted = true;
    time += dt;
    sprites.forEach((sprite, i) => {
      shadows[i].setPosition(sprite.x, groundDepth(sprite) - 2).setAlpha(sprite.alpha * 0.9);
      if (!fallen.has(sprite) && !scene.reducedMotion) {
        const breath = Math.sin(time / (440 + i * 45));
        sprite.setScale(1 - breath * 0.009, 1 + breath * 0.019);
      }
    });
    const turn = values.Turno;
    if (turn !== lastTurn) {
      lastTurn = turn;
      flash = 1;
    }
    flash = Math.max(0, flash - dt / 400);
    const hero = sprites[turn - 1];
    active.clear();
    if (hero && !fallen.has(hero)) {
      const y = hero.y + hero.displayHeight / 2 - 4;
      active.lineStyle(2, palette[turn - 1], 0.35 + 0.5 * flash);
      active.strokeEllipse(hero.x, y, 108 + 10 * flash, 20);
    }
  }

  function send(message) {
    if (message !== 'atacar' && message !== 'respuesta') return;
    const sprite = message === 'atacar' ? sprites[Math.max(0, (values.Turno || 1) - 1)] : sprites[3];
    if (!sprite || fallen.has(sprite) || scene.reducedMotion) return;
    const force = message === 'respuesta' ? -0.1 : values.Accion === 6 ? 0.18 : 0.095;
    scene.tweens.add({ targets: sprite, rotation: force, yoyo: true, duration: 132, ease: 'Sine.easeInOut' });
    if (values.Accion === 6 && message === 'atacar') {
      scene.cameras.main.shake(210, 0.0028);
    }
  }

  return { update, change, send, inspect: () => ({ ...flags, hits, hit: lastHit }) };
}

export function improveScene(scene, values, data) {
  if (scene.name === 'Cargar') {
    for (const [key, value] of Object.entries(scene.saved ?? {})) {
      if (extraKey(key)) values[key] = value;
    }
  }
  let feature;
  if (scene.name === 'Talentos') feature = masteryTree(scene, values);
  if (scene.name === 'Arsenal') feature = forgeCatalogue(scene, values);
  if (scene.exploring) feature = trail(scene, values, Number(scene.name.slice(-1)));
  if (scene.name.startsWith('Batalla') || scene.name === 'Tutorial') feature = battle(scene, values, data);
  return {
    update: () => feature?.update(),
    ...feature,
    persist(records) {
      for (const [key, value] of Object.entries(values)) {
        if (extraKey(key)) records[key] = value;
      }
    },
  };
}

function chime(scene, notes) {
  const ctx = scene.sound.context;
  if (!ctx || ctx.state !== 'running' || scene.sound.mute) return;
  const volume = scene.sound.volume;
  notes.forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.06;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = i === 0 ? 'triangle' : 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.035 * volume, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.36);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  });
}
