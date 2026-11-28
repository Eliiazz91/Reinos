import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { canCrossPortal, evaluate, readSave, ScriptMachine, walk } from '../dist/runtime.mjs';

const source = JSON.parse(fs.readFileSync(new URL('../dist/game-data.json', import.meta.url)));
const audit = JSON.parse(fs.readFileSync(new URL('../auditoria.json', import.meta.url)));

test('el conversor mantiene el inventario y todas las referencias se resuelven', () => {
  assert.equal(Object.keys(source.scenes).length, 39);
  assert.equal(Object.values(audit.scenes).reduce((count, scene) => count + scene[2], 0), 14801);
  assert.deepEqual(audit.issues, []);
  assert.deepEqual(audit.readWithoutWrite, []);
  for (const [name, actors] of Object.entries(source.scenes)) {
    assert.ok(actors.length > 0, name);
    for (const actor of actors) {
      for (const file of [...actor.looks, ...actor.sounds]) {
        assert.ok(file in source.assets, file);
        assert.ok(fs.existsSync(new URL('../dist/assets/' + file, import.meta.url)), file);
      }
    }
  }
});

test('el movimiento detiene a Darius en la huella del cofre y del portal', () => {
  assert.deepEqual(walk(-440, -38, 30, 5), [-420, -33]);
  assert.deepEqual(walk(488, -60, 0, 6), [488, -57]);
  assert.deepEqual(walk(488, -60, 0, -5), [488, -65]);
  assert.deepEqual(walk(-630, -38, 1000, 0), [-420, -38]);
  assert.deepEqual(walk(-680, 53, -30, 8), [-670, 50]);
});

test('comparaciones, lectura de sensores y tiradas inclusivas', () => {
  const get = value => evaluate(value, { XP: 1 }, () => 23, () => 0.9999);
  assert.equal(get(['RAND', 1, 100]), 100);
  assert.equal(get(['PLUS', ['v', 'XP'], ['s', 'FINGER_X']]), 24);
  assert.equal(get(['EQUAL', ['v', 'ausente'], 0]), 1);
  assert.equal(get(['LOGICAL_AND', 0, ['NO SE EJECUTA']]), 0);
});

test('los bloques de guardado se agrupan y se confirman antes de cambiar de escena', () => {
  const observed = [];
  const actor = { data: { scripts: [['start', null, [
    ['set', 'Oro', 19], ['save', 'Oro'], ['set', 'XP', 4], ['save', 'XP'], ['scene', 'Eldoria'],
  ]]] } };
  const machine = new ScriptMachine({
    saved: { Capitulo: 1 },
    change: (k, before, after) => after,
    persist: items => observed.push(items),
    go: name => observed.push(name),
  }, {});
  machine.start([actor]);
  assert.deepEqual(observed, [{ Capitulo: 1, Oro: 19, XP: 4 }, 'Eldoria']);
});

test('una partida ausente, corrupta o de formato distinto se rechaza', () => {
  for (const value of [null, '{', '{"version":2,"values":{}}', '{"version":1,"values":[]}']) {
    assert.equal(readSave({ getItem: () => value }), null);
  }
  assert.deepEqual(readSave({ getItem: () => '{"version":1,"values":{"Oro":34}}' }), { Oro: 34 });
});

test('el umbral se activa al llegar con los pies por cualquier lado y se rechaza desde el inicio', () => {
  assert.equal(canCrossPortal(-560, -70), false);
  assert.equal(canCrossPortal(490, -85), true);
  assert.equal(canCrossPortal(490, 50), true);
  assert.equal(canCrossPortal(368, -35), true);
  assert.equal(canCrossPortal(650, -35), false);
});
