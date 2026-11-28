import { canCrossPortal, footY, groundDepth } from './runtime.mjs';

export const WALKER = 'Darius explorador';
const PORTAL = 'Portal del guardián';
const SOUTH = 82;

export function explorationActors(actors) {
  return actors.filter(actor => actor.name !== 'Darius — capa delantera').map(actor => {
    if (actor.name === WALKER) return { ...actor, scripts: [] };
    return actor;
  });
}

export function setupExplorer(scene, values) {
  const hero = scene.actors.get(WALKER).sprite;
  const portal = scene.actors.get(PORTAL).sprite;
  const chest = scene.actors.get('Cofre del sendero').sprite;
  const reduced = scene.reducedMotion;
  const controls = { x: 145, y: 629, radius: 69 };
  const ring = scene.add.graphics().setDepth(1190).setScrollFactor(0);
  const area = scene.add.zone(controls.x, controls.y, 186, 172).setDepth(1192).setScrollFactor(0).setInteractive();
  const halo = scene.add.graphics().setDepth(850);
  const keyboard = scene.input.keyboard.addKey('E');
  let analog = null;
  let vector = [0, 0];
  let facing = 1;
  let phase = 0;
  let hint = false;
  let crossing = false;
  const shadow = scene.add.image(0, 0, 'ground-shadow').setDisplaySize(92, 29);
  const portalLight = scene.add.image(portal.x, 445, 'field-glow').setTint(0x9fa4ff)
    .setDisplaySize(220, 258).setAlpha(0.44).setDepth(250).setBlendMode(Phaser.BlendModes.SCREEN);

  function paintStick() {
    const { x, y, radius } = controls;
    ring.clear();
    ring.fillStyle(0x070b0c, 0.75).fillCircle(x, y + 3, radius);
    ring.lineStyle(3, 0xc39a61, 1).strokeCircle(x, y, radius);
    ring.lineStyle(1, 0xe6c698, 0.45).strokeCircle(x, y, radius - 8);
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4;
      ring.lineStyle(i % 2 ? 1 : 3, 0xd0ad70, 0.75).lineBetween(
        x + Math.cos(t) * 53, y + Math.sin(t) * 53,
        x + Math.cos(t) * 65, y + Math.sin(t) * 65);
    }
    const px = x + vector[0] * 41;
    const py = y - vector[1] * 41;
    ring.fillStyle(0x3d2b1b, 1).fillCircle(px, py + 3, 26);
    ring.fillStyle(0x78634a, 1).fillCircle(px, py, 25);
    ring.lineStyle(2, 0xe0bd87, 0.85).strokeCircle(px, py, 24);
    ring.lineStyle(1, 0x2d2116, 1).strokeCircle(px, py, 19);
    ring.fillStyle(0xf3d6a0, 0.8).fillPoints([
      { x: px - 7, y: py }, { x: px, y: py - 9 }, { x: px + 7, y: py }, { x: px, y: py + 9 },
    ], true);
  }

  function aim(pointer) {
    const dx = pointer.x - controls.x;
    const dy = controls.y - pointer.y;
    const length = Math.hypot(dx, dy);
    const scale = Phaser.Math.Clamp((length - 9) / 51, 0, 1) / (length || 1);
    vector = [dx * scale, dy * scale];
    paintStick();
  }

  area.on('pointerdown', pointer => {
    if (analog === null && !crossing) {
      analog = pointer.id;
      aim(pointer);
    }
  });
  scene.input.on('pointermove', pointer => {
    if (pointer.id === analog) aim(pointer);
  });
  const reset = () => {
    analog = null;
    vector = [0, 0];
    if (ring.scene) paintStick();
  };

  function place(x, y) {
    const ground = footY(y);
    const stride = scene.walking && !reduced ? Math.sin(phase * 13) : 0;
    const bounce = Math.abs(stride) * 5;
    hero.setPosition(780 + x, ground - SOUTH - bounce);
    hero.setDepth(ground);
    hero.setScale(1 - Math.abs(stride) * 0.023, 1 + Math.abs(stride) * 0.023 + (scene.walking || reduced ? 0 : Math.sin(phase * 3.1) * 0.013));
    hero.setRotation(stride * 0.047);
    shadow.setPosition(hero.x, ground - 1).setDepth(ground - 0.3).setScale(0.72 + bounce * 0.012, 0.36).setAlpha(0.86 - bounce * 0.04);
  }

  function activate() {
    if (crossing || values.Bloqueo) return;
    if (!canCrossPortal(values.X, values.Y)) {
      values.Mensaje = 'Acércate al resplandor del portal y toca Cruzar umbral.';
      return;
    }
    crossing = true;
    values.Bloqueo = 1;
    values.Mensaje = 'El umbral se abre…';
    reset();
    hero.setRotation(0).setScale(1);
    scene.look(scene.actors.get(WALKER), 1);
    const target = 360 + 26;
    const scale = { alpha: 1 };
    scene.tweens.add({
      targets: hero, x: portal.x, y: target, duration: reduced ? 70 : 460, ease: 'Sine.easeInOut',
      onUpdate: () => {
        hero.setDepth(groundDepth(hero));
        shadow.setPosition(hero.x, groundDepth(hero)).setDepth(hero.depth - 0.3);
      },
      onComplete: () => {
        if (!reduced) scene.cameras.main.flash(260, 150, 171, 231, true);
        scene.tweens.add({
          targets: scale, alpha: 0, duration: reduced ? 60 : 320, ease: 'Cubic.easeIn',
          onUpdate: () => {
            hero.setAlpha(scale.alpha).setScale(0.72 + scale.alpha * 0.28);
            shadow.setAlpha(scale.alpha);
          },
          onComplete: () => scene.go('Batalla' + scene.name.slice(-1)),
        });
      },
    });
  }

  keyboard.on('down', activate);
  scene.events.once('shutdown', () => keyboard.off('down', activate));
  values.Mensaje = 'Usa el joystick o WASD. Acércate a un objeto para interactuar.';
  paintStick();
  place(values.X, values.Y);
  const depthObjects = [chest, portal].map(sprite => {
    const base = groundDepth(sprite);
    const contact = scene.add.image(sprite.x, base - 2, 'ground-shadow')
      .setDisplaySize(sprite === portal ? 175 : 146, 36).setDepth(base - 0.4);
    return { sprite, contact, base };
  });

  return {
    activate,
    vector: () => vector,
    controls,
    released(pointer) { if (pointer.id === analog) reset(); },
    reset,
    update(delta, dx) {
      phase += delta / 1000;
      if (crossing) return;
      if (Math.abs(dx) > 0.03) {
        facing = dx > 0 ? 1 : 2;
        scene.look(scene.actors.get(WALKER), facing);
      }
      for (const { sprite, base } of depthObjects) sprite.setDepth(base);
      place(values.X, values.Y);
      const ready = canCrossPortal(values.X, values.Y);
      if (ready !== hint) {
        hint = ready;
        halo.clear();
        if (ready) halo.lineStyle(2, 0xffd497, 0.85).strokeEllipse(portal.x, groundDepth(portal) - 4, 203, 47);
        scene.skin?.setPortalReady(ready);
      }
      if (!reduced) portalLight.setAlpha(0.31 + Math.sin(phase * 1.8) * 0.10);
    },
  };
}
