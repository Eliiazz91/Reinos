import { groundDepth } from './runtime.mjs';

const GOLD = '#e5c38b';
const IVORY = '#f7e6c7';
const FONT = 'Cinzel, Georgia, serif';
const regions = ['Bosque de las Sombras', 'Minas Olvidadas', 'Pantano Maldito', 'Fortaleza Helada', 'Reino de las Cenizas', 'Ciudadela Oscura'];
const bosses = ['Rey Goblin', 'Golem de cristal', 'Chamán del pantano', 'Guardián glacial', 'Verdugo de ceniza', 'Emperador del Vacío'];
const pages = {
  Eldoria: ['Eldoria', 'Aldea real'],
  Mapa: ['Mapa de los Tres Reinos', 'Rutas de campaña'],
  Equipo: ['Herrería de Eldoria', 'Mejoras para el grupo'],
  Bolsa: ['Inventario del equipo', 'Recursos compartidos'],
  Arsenal: ['Arsenal de los tres héroes', 'El botín superior se equipa automáticamente'],
  Talentos: ['Árbol de talentos', '1 punto por rango · Academia y rama previa'],
  Edificios: ['Construcción de Eldoria', 'Instalaciones y elaboración'],
  Mazmorra: ['Mazmorra de los Ecos', 'Diez salas · Guardián final en la sala 10'],
  Diario: ['Diario de campaña', 'Misión principal'],
  MazmorraResultado: ['Mazmorra de los Ecos', 'Recompensa de la sala'],
  VictoriaRoguelike: ['Mazmorra de los Ecos', 'Victoria'],
  Tutorial: ['Patio de entrenamiento', 'Combate por turnos'],
};
const resource = {
  Oro: ['Oro', 'coin', '#e3bd74'], Nivel: ['Nivel', 'blade', '#c2d1d7'],
  XP: ['Experiencia', 'gem', '#c9abf7'], Puntos: ['Talentos', 'rune', '#9cdbc1'],
  Pociones: ['Pociones', 'vial', '#f3a7b1'], Sellos: ['Sellos', 'crest', '#eccb86'],
  Material: ['Materiales', 'ore', '#c5ccd0'], Reliquias: ['Reliquias', 'rune', '#dcbdf4'],
  'Herrería': ['Herrería', 'blade', '#efb689'], 'Habitación': ['Sala', 'crest', '#c9abf7'],
};
const heroColors = ['#e5b869', '#90dca6', '#beb1f9'];

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

function clippedRect(ctx, x, y, w, h, bevel) {
  polygon(ctx, [[x + bevel, y], [x + w - bevel, y], [x + w, y + bevel], [x + w, y + h - bevel],
    [x + w - bevel, y + h], [x + bevel, y + h], [x, y + h - bevel], [x, y + bevel]]);
}

function generateMetal(scene) {
  if (scene.textures.exists('ironwork')) return;
  const texture = scene.textures.createCanvas('ironwork', 256, 128);
  const ctx = texture.context;
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#354247');
  gradient.addColorStop(0.13, '#1d2a30');
  gradient.addColorStop(0.62, '#111b20');
  gradient.addColorStop(1, '#0a1014');
  clippedRect(ctx, 2, 2, 252, 124, 17);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.save();
  ctx.clip();
  let seed = 90210;
  for (let i = 0; i < 3400; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const px = seed % 256;
    const py = (seed >>> 8) % 128;
    ctx.fillStyle = i % 2 ? 'rgba(255,238,213,.035)' : 'rgba(0,0,0,.10)';
    ctx.fillRect(px, py, 2 + (seed >>> 26) % 8, 1);
  }
  ctx.restore();
  for (const [inset, color, width] of [[3, '#817055', 2], [6, '#d7b982', 1.7], [10, '#514636', 1]]) {
    clippedRect(ctx, inset, inset, 256 - 2 * inset, 128 - 2 * inset, 15);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  for (const px of [15, 241]) for (const py of [16, 112]) {
    ctx.fillStyle = '#b59465';
    ctx.beginPath();
    ctx.arc(px, py, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.refresh();

  for (const [name, width, height, stops] of [
    ['ground-shadow', 128, 64, ['rgba(0,0,0,.75)', 'rgba(0,0,0,.32)', 'rgba(0,0,0,0)']],
    ['field-glow', 128, 128, ['rgba(255,255,255,.68)', 'rgba(255,255,255,.16)', 'rgba(255,255,255,0)']],
  ]) {
    const surface = scene.textures.createCanvas(name, width, height);
    const g = surface.context;
    g.translate(width / 2, height / 2);
    g.scale(width / 2, height / 2);
    const radial = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    stops.forEach((stop, i) => radial.addColorStop(i / 2, stop));
    g.fillStyle = radial;
    g.fillRect(-1, -1, 2, 2);
    surface.refresh();
  }
}

function glyph(scene, key, color) {
  const id = 'emblem-' + key + color;
  if (scene.textures.exists(id)) return id;
  const texture = scene.textures.createCanvas(id, 64, 64);
  const ctx = texture.context;
  const glaze = ctx.createRadialGradient(26, 18, 0, 32, 32, 34);
  glaze.addColorStop(0, '#4d4b41');
  glaze.addColorStop(1, '#10171a');
  polygon(ctx, [[32, 1], [55, 12], [63, 32], [55, 52], [32, 63], [9, 52], [1, 32], [9, 12]]);
  ctx.fillStyle = glaze;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.strokeStyle = '#88785c';
  ctx.beginPath();
  ctx.arc(32, 32, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  const draw = points => { polygon(ctx, points); ctx.stroke(); };
  switch (key) {
    case 'coin':
      ctx.beginPath(); ctx.ellipse(32, 32, 12, 14, 0, 0, Math.PI * 2); ctx.stroke();
      draw([[32, 23], [39, 31], [32, 41], [25, 33]]);
      break;
    case 'blade':
      draw([[43, 17], [44, 24], [27, 41], [24, 36]]);
      ctx.beginPath(); ctx.moveTo(20, 34); ctx.lineTo(33, 46); ctx.moveTo(26, 40); ctx.lineTo(20, 47); ctx.stroke();
      break;
    case 'vial':
      draw([[28, 18], [36, 18], [36, 28], [43, 38], [40, 45], [24, 45], [21, 38], [28, 28]]);
      ctx.fillRect(25, 36, 14, 5);
      break;
    case 'ore':
      draw([[17, 41], [22, 28], [35, 23], [47, 32], [45, 43], [31, 46]]);
      ctx.beginPath(); ctx.moveTo(22, 28); ctx.lineTo(33, 35); ctx.lineTo(31, 46); ctx.moveTo(33, 35); ctx.lineTo(47, 32); ctx.stroke();
      break;
    case 'rune':
      draw([[32, 21], [43, 42], [21, 42]]);
      draw([[32, 24], [38, 32], [32, 37], [26, 32]]);
      break;
    case 'crest':
      draw([[20, 22], [44, 22], [43, 36], [32, 46], [21, 36]]);
      ctx.fillRect(30, 25, 4, 15);
      break;
    default:
      draw([[32, 19], [44, 30], [39, 40], [32, 46], [25, 40], [20, 30]]);
      draw([[32, 19], [37, 30], [32, 46], [27, 30]]);
  }
  texture.refresh();
  return id;
}

const fixed = thing => thing.setScrollFactor(0);

function frame(scene, x, y, w, h, depth) {
  if (scene.game.renderer.type !== Phaser.CANVAS && h >= 42 && w >= 42) {
    return fixed(scene.add.nineslice(x, y, 'ironwork', undefined, w, h, 21, 21, 21, 21).setDepth(depth));
  }
  const key = `ironwork-${w}-${h}`;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, w, h);
    const source = scene.textures.get('ironwork').getSourceImage();
    const ox = [0, 21, 235, 256];
    const oy = [0, 21, 107, 128];
    const edge = Math.min(21, Math.floor((h - 1) / 2), Math.floor((w - 1) / 2));
    const dx = [0, edge, w - edge, w];
    const dy = [0, edge, h - edge, h];
    for (let column = 0; column < 3; column++) {
      for (let row = 0; row < 3; row++) {
        texture.context.drawImage(source, ox[column], oy[row], ox[column + 1] - ox[column],
          oy[row + 1] - oy[row], dx[column], dy[row], dx[column + 1] - dx[column], dy[row + 1] - dy[row]);
      }
    }
    texture.refresh();
  }
  return fixed(scene.add.image(x, y, key).setDepth(depth));
}

function letter(scene, x, y, words, size, color = IVORY, depth = 1141) {
  return fixed(scene.add.text(x, y, words, { fontFamily: FONT, fontSize: size, fontStyle: '600', color,
    shadow: { offsetY: 2, color: '#030607', blur: 2, fill: true } }).setOrigin(0.5).setDepth(depth));
}

function banner(scene, title, sub, w = 1520) {
  fixed(scene.add.rectangle(780, 51, 1560, 104, 0x101a20, 0.93).setDepth(887));
  frame(scene, w / 2 + 20, 53, w, 84, 890);
  fixed(scene.add.image(60, 53, glyph(scene, 'crest', GOLD)).setDisplaySize(56, 56).setDepth(1130));
  letter(scene, 100, 31, sub, 17, '#c9ab7d').setOrigin(0, 0.5);
  const name = letter(scene, 99, 63, title, 36).setOrigin(0, 0.5);
  if (name.width > w - 140) name.setFontSize(31);
}

function valueAt(scene, key, x, y, size, color) {
  let label = scene.labels.get(key);
  if (!label) {
    label = letter(scene, x, y, '', size, color, 1200);
    scene.labels.set(key, label);
  }
  label.setPosition(x, y).setStyle({ fontFamily: FONT, fontSize: size, color, strokeThickness: 0 }).setDepth(1200);
  label.setData('baseSize', size);
  return label;
}

function resourceRow(scene, keys, top, gap, size, height) {
  const start = 780 - gap * (keys.length - 1) / 2;
  for (const [index, key] of keys.entries()) {
    const x = start + index * gap;
    const [title, icon, color] = resource[key];
    frame(scene, x, top + height / 2, size, height, 895);
    const iconSize = height > 65 ? 59 : 42;
    fixed(scene.add.image(x - size / 2 + 46, top + height / 2, glyph(scene, icon, color))
      .setDisplaySize(iconSize, iconSize).setDepth(1120));
    letter(scene, x + 15, top + height * 0.27, title, height > 65 ? 16 : 13, color);
    valueAt(scene, key, x + 15, top + height * 0.67, height > 65 ? 35 : 25, IVORY);
  }
}

function strokeControls(scene) {
  for (const actor of scene.actors.values()) {
    if (!actor.button || !actor.sprite || /^(Cofre|Portal)$|[▲▼◀▶]/.test(actor.data.name)
        || /^(Cofre del|Portal del)/.test(actor.data.name)) continue;
    const { sprite } = actor;
    const bounds = sprite.getBounds();
    if (bounds.width < 90 || bounds.height < 42) continue;
    const margin = bounds.height > 110 ? 2 : 4;
    const trim = fixed(scene.add.graphics().setDepth(Math.max(1110, sprite.depth + 1)));
    const x = bounds.x + margin;
    const y = bounds.y + margin;
    const w = bounds.width - margin * 2;
    const h = bounds.height - margin * 2;
    trim.lineStyle(1, 0xeac88b, 0.55).strokeRoundedRect(x, y, w, h, 9);
    for (const side of [x + 10, x + w - 10]) {
      trim.fillStyle(0xf7d197, 0.87).fillPoints([
        {x: side, y: y + 5}, {x: side + 3, y: y + 9}, {x: side, y: y + 13}, {x: side - 3, y: y + 9},
      ], true);
    }
    sprite.on('pointerover', () => trim.setAlpha(1));
    sprite.on('pointerout', () => trim.setAlpha(0.66));
    trim.setAlpha(0.66);
  }
}

function combat(scene, title) {
  const tutorial = scene.name === 'Tutorial';
  banner(scene, title, tutorial ? 'Entrenamiento del grupo' : 'Encuentro · Combate por turnos');
  frame(scene, 780, 154, 1520, 80, 890);
  for (const [i, name] of ['Darius', 'Lyra', 'Kael'].entries()) {
    const x = 150 + i * 300;
    const hero = scene.actors.get(name).sprite;
    const portrait = fixed(scene.add.image(x - 92, 151, hero.texture.key).setOrigin(0.5, 0.24).setDepth(1120));
    portrait.setScale(0.31);
    const clip = scene.make.graphics({ add: false });
    clip.fillCircle(x - 92, 154, 30);
    portrait.setMask(clip.createGeometryMask());
    const border = fixed(scene.add.graphics().setDepth(1121));
    border.lineStyle(2, Phaser.Display.Color.HexStringToColor(heroColors[i]).color).strokeCircle(x - 92, 154, 30);
    letter(scene, x + 22, 133, name, 20, heroColors[i]);
    letter(scene, x - 38, 166, 'PV', 14, '#d9b78d');
    letter(scene, x + 43, 166, 'PM', 14, '#a7d4eb');
    valueAt(scene, 'PV' + (i + 1), x - 1, 166, 25, IVORY);
    valueAt(scene, 'MP' + (i + 1), x + 75, 166, 24, '#b9e0f0');
  }
  letter(scene, 1080, 132, 'Vitalidad rival', 17, '#f6b3b5');
  valueAt(scene, 'Enemigo', 1080, 165, 29, '#ffc8c4');
  letter(scene, 1375, 132, tutorial ? 'Ejercicio' : 'Turno     ·     Ronda', 17, GOLD);
  if (tutorial) valueAt(scene, 'Practica', 1375, 165, 25, IVORY);
  else {
    valueAt(scene, 'Turno', 1328, 165, 25, IVORY);
    valueAt(scene, 'Ronda', 1435, 165, 25, IVORY);
  }
  for (const [i, name] of ['Barra PV1', 'Barra PV2', 'Barra PV3', 'Barra Enemigo'].entries()) {
    scene.actors.get(name)?.sprite.setPosition([172, 472, 772, 1080][i], 184).setScale(0.77).setDepth(1122);
  }
  frame(scene, 780, 684, 1520, 55, 890);
  const potion = scene.actors.get('POCIÓN').sprite;
  fixed(scene.add.image(potion.x - 42, 685, glyph(scene, 'vial', '#f3a7b1')).setDisplaySize(35, 35).setDepth(1120));
  valueAt(scene, 'Pociones', potion.x, 685, 29, '#ffe0e4');
  valueAt(scene, 'Mensaje', tutorial ? 625 : 500, 684, 23, IVORY).setData('maxWidth', tutorial ? 1190 : 915);
  if (!tutorial) {
    letter(scene, 1127, 684, 'Impacto', 16, GOLD);
    valueAt(scene, 'Daño', 1198, 684, 24, '#ffdab0');
  }
}

export function loadArt(scene) {
  generateMetal(scene);
}

export function skinScene(scene, values) {
  const name = scene.name;
  for (const actor of scene.actors.values()) {
    if (actor.button && !/^(Cofre del|Portal del)/.test(actor.data.name)) fixed(actor.sprite.setDepth(Math.max(actor.sprite.depth, 1100)));
  }
  for (const label of scene.labels.values()) fixed(label);
  if (name === 'Inicio') {
    banner(scene, 'Crónicas de los Tres Reinos', 'El despertar de los héroes');
    frame(scene, 444, 388, 825, 532, 891);
    letter(scene, 79, 208, 'La corona del vacío', 58).setOrigin(0, 0.5);
    letter(scene, 81, 281, 'Tres héroes · Seis sellos', 27, GOLD).setOrigin(0, 0.5);
    letter(scene, 81, 333, 'Rescata Eldoria y enfrenta al Emperador.', 26).setOrigin(0, 0.5);
    for (const n of ['NUEVA PARTIDA', 'CONTINUAR']) scene.actors.get(n).sprite.setDepth(1120);
  } else if (scene.exploring) {
    const realm = regions[Number(name.slice(-1)) - 1];
    banner(scene, realm, 'Exploración');
    frame(scene, 780, 635, 1554, 167, 890);
    const command = scene.actors.get('ENTRAR AL PORTAL').sprite;
    frame(scene, command.x, command.y, command.width, command.height, 1135);
    const portal = letter(scene, command.x, command.y - 8, 'Cruzar umbral', 27);
    const detail = letter(scene, command.x, command.y + 18, 'Acércate al portal', 17, '#d3bb91');
    valueAt(scene, 'Mensaje', 940, 668, 23, IVORY).setData('maxWidth', 1120);
    valueAt(scene, 'Botín texto', 940, 699, 20, '#eed296').setData('maxWidth', 1120);
    for (const label of scene.labels.values()) scene.fitText(label);
    strokeControls(scene);
    return {
      setPortalReady(ready) {
        portal.setColor(ready ? '#ffdc91' : IVORY);
        detail.setText(ready ? 'Umbral al alcance · E' : 'Acércate al portal');
      },
    };
  } else if (name.startsWith('Batalla') || name === 'Tutorial') {
    const title = name === 'Tutorial' ? 'Patio de entrenamiento' : name === 'BatallaRoguelike'
      ? 'Mazmorra de los Ecos' : bosses[Number(name.slice(-1)) - 1];
    combat(scene, title);
  } else {
    const header = pages[name];
    if (header) banner(scene, header[0], header[1]);
    if (name === 'Eldoria') {
      resourceRow(scene, ['Oro', 'Nivel', 'XP', 'Puntos', 'Pociones', 'Sellos'], 110, 255, 244, 101);
      frame(scene, 780, 248, 1519, 65, 890);
      letter(scene, 130, 248, 'Misión', 18, GOLD);
      valueAt(scene, 'ObjetivoActual', 844, 248, 24, IVORY).setData('maxWidth', 1170);
      frame(scene, 780, 677, 1520, 67, 890);
      valueAt(scene, 'Mensaje', 780, 677, 24, IVORY).setData('maxWidth', 1430);
    }
    if (['Equipo', 'Talentos', 'Edificios'].includes(name)) {
      frame(scene, 780, 142, 1520, 67, 890);
      resourceRow(scene, ['Oro', name === 'Equipo' ? 'Herrería' : 'Puntos', 'Material'], 112, 510, 488, 60);
    }
    if (name === 'Equipo') {
      for (let index = 1; index <= 3; index++) {
        for (const [part, y] of [['Arma', 264], ['Armadura', 328]]) {
          const x = 475 + (index - 1) * 510;
          frame(scene, x, y, 54, 38, 1090);
          valueAt(scene, part + ' ' + index, x, y, 23, GOLD);
        }
      }
    }
    if (name === 'Bolsa') resourceRow(scene, ['Oro', 'Pociones', 'Material', 'Reliquias'], 117, 380, 362, 128);
  }
  for (const label of scene.labels.values()) scene.fitText(label);
  strokeControls(scene);
  return null;
}

export function atmosphere(scene, values) {
  if (!scene.exploring && !scene.name.startsWith('Batalla') && scene.name !== 'Tutorial') return;
  const reduced = scene.reducedMotion;
  const exploration = scene.exploring;
  const camera = scene.cameras.main;
  const background = scene.actors.get('Fondo').sprite;
  let time = 0;
  const tint = [0xf6d4a0, 0x9f89db, 0x81ad9a, 0xa5d2ee, 0xff9266, 0xaf8ee0][(Number(scene.name.slice(-1)) || 1) - 1];
  const veil = scene.add.image(780, 323, 'field-glow').setTint(tint).setDisplaySize(1400, 526)
    .setDepth(2).setAlpha(0.24).setBlendMode(Phaser.BlendModes.SCREEN);
  const mist = scene.add.image(810, 476, 'field-glow').setTint(tint).setDisplaySize(1260, 110)
    .setDepth(590).setAlpha(0.17).setBlendMode(Phaser.BlendModes.SCREEN);
  const near = scene.add.image(1310, 534, 'field-glow').setTint(tint).setDisplaySize(810, 65)
    .setDepth(808).setAlpha(0.13).setBlendMode(Phaser.BlendModes.SCREEN);
  if (exploration) background.setScale(1.024, 1);
  if (!reduced) {
    scene.add.particles(780, 400, 'field-glow', {
      x: { min: -760, max: 760 }, y: { min: -195, max: 135 }, speedY: { min: -30, max: -14 },
      speedX: { min: -13, max: 18 }, frequency: 210, maxAliveParticles: 14, lifespan: {min: 1500, max: 3400},
      alpha: { start: 0.45, end: 0 }, scale: { start: 0.075, end: 0.018 }, tint, blendMode: 'ADD',
    }).setDepth(812);
  }
  return delta => {
    if (reduced) return;
    time += delta;
    if (exploration) {
      const target = (values.X || 0) * 0.032;
      camera.scrollX = Phaser.Math.Linear(camera.scrollX, target, 1 - Math.exp(-delta / 230));
      background.x = 780 + camera.scrollX * 0.58;
      veil.x = 780 + camera.scrollX * 0.26;
    }
    mist.x = 810 + Math.sin(time / 5200) * 146 - camera.scrollX * 0.3;
    near.x = 1310 + Math.cos(time / 6100) * 110 - camera.scrollX * 0.75;
  };
}
