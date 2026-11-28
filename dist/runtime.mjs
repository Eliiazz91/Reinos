export const WIDTH = 1560;
export const HEIGHT = 720;
export const SAVE_KEY = 'cronicas-tres-reinos-v1';
const numeric = value => Number(value) || 0;

export function evaluate(term, values, sensor, random = Math.random) {
  if (!Array.isArray(term)) return term;
  const [op, a, b] = term;
  if (op === 'v') return values[a] ?? 0;
  if (op === 's') return sensor(a);
  const first = evaluate(a, values, sensor, random);
  if (op === 'LOGICAL_AND' && !first) return 0;
  if (op === 'LOGICAL_OR' && first) return 1;
  const second = evaluate(b, values, sensor, random);
  if (op === 'EQUAL') return +(first === second || (typeof first !== typeof second && String(first) === String(second)));
  const x = numeric(first);
  const y = numeric(second);
  switch (op) {
    case 'PLUS': return x + y;
    case 'MINUS': return x - y;
    case 'MULT': return x * y;
    case 'GREATER_THAN': return +(x > y);
    case 'GREATER_OR_EQUAL': return +(x >= y);
    case 'SMALLER_THAN': return +(x < y);
    case 'SMALLER_OR_EQUAL': return +(x <= y);
    case 'LOGICAL_AND':
    case 'LOGICAL_OR': return +Boolean(second);
    case 'MIN': return Math.min(x, y);
    case 'RAND': return Math.floor(random() * (Math.abs(y - x) + 1)) + Math.min(x, y);
    default: throw new Error('Fórmula desconocida: ' + op);
  }
}

export const DIRECTIONS = { '▲': [0, 1], '▼': [0, -1], '◀': [-1, 0], '▶': [1, 0] };

export const footY = y => HEIGHT / 2 - y + 82;
export const groundDepth = sprite => sprite.y + sprite.displayHeight / 2;

export function canCrossPortal(x, y) {
  return Math.hypot((x - 490) / 136, (footY(y) - 480) / 103) <= 1;
}

// Bounds share the same anchor coordinates as footY. Keep the foot point on
// the edge when moving into a footprint, then resolve the other axis to slide.
const footprints = [
  { left: -420, right: -230, low: -52, high: -18 },
  { left: 390, right: 590, low: -57, high: -7 },
];

export function walk(x, y, dx, dy) {
  let nextX = Math.max(-670, Math.min(670, x + dx));
  let nextY = Math.max(-90, Math.min(50, y + dy));
  for (const { left, right, low, high } of footprints) {
    if (y > low && y < high) {
      if (x <= left && nextX > left) nextX = left;
      if (x >= right && nextX < right) nextX = right;
    }
  }
  for (const { left, right, low, high } of footprints) {
    if (nextX > left && nextX < right) {
      if (y <= low && nextY > low) nextY = low;
      if (y >= high && nextY < high) nextY = high;
    }
  }
  return [nextX, nextY];
}

export function readSave(storage) {
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY));
    return data?.version === 1 && data.values && typeof data.values === 'object' && !Array.isArray(data.values)
      ? data.values : null;
  } catch {
    return null;
  }
}

export class ScriptMachine {
  constructor(view, values) {
    this.view = view;
    this.values = values;
    this.tasks = [];
    this.messages = new Map();
    this.clock = 0;
    this.pendingScene = null;
    this.pendingSave = null;
  }

  schedule(actor, blocks) {
    this.tasks.push({ code: this.run(actor, blocks), time: this.clock });
  }

  start(actors) {
    for (const actor of actors) {
      for (const [event, message, blocks] of actor.data.scripts) {
        if (event === 'start') this.schedule(actor, blocks);
        if (event === 'msg') {
          if (!this.messages.has(message)) this.messages.set(message, []);
          this.messages.get(message).push([actor, blocks]);
        }
      }
    }
    this.tick(0);
  }

  send(message) {
    this.view.onBroadcast?.(message);
    for (const [actor, blocks] of this.messages.get(message) ?? []) this.schedule(actor, blocks);
  }

  tap(actor) {
    for (const [event, , blocks] of actor.data.scripts) {
      if (event === 'tap') this.schedule(actor, blocks);
    }
  }

  tick(delta) {
    this.clock += delta;
    const waiting = [];
    for (const task of this.tasks) {
      if (this.pendingScene) break;
      if (task.time > this.clock) {
        waiting.push(task);
        continue;
      }
      const step = task.code.next();
      if (!step.done) {
        task.time = this.clock + Math.max(1, step.value || 0);
        waiting.push(task);
      }
    }
    this.tasks = waiting;
    if (this.pendingSave) {
      this.view.persist(this.pendingSave);
      this.pendingSave = null;
    }
    if (this.pendingScene) this.view.go(this.pendingScene);
  }

  *run(actor, blocks) {
    const ev = term => evaluate(term, this.values, kind => this.view.sensor(kind), () => this.view.random());
    for (const [op, a, b, c, d, e] of blocks) {
      switch (op) {
        case 'if':
          if (ev(a)) yield* this.run(actor, b);
          break;
        case 'loop':
          if (this.view.ownsMovement(actor)) break;
          while (!this.pendingScene) {
            yield* this.run(actor, a);
            yield 0;
          }
          break;
        case 'set': {
          const old = this.values[a];
          const value = this.view.change(a, old, ev(b));
          this.values[a] = value;
          break;
        }
        case 'at': this.view.place(actor, ev(a), ev(b)); break;
        case 'glide': {
          const duration = Math.max(0, ev(c) * 1000);
          this.view.glide(actor, ev(a), ev(b), duration);
          yield duration;
          break;
        }
        case 'wait': yield ev(a) * 1000; break;
        case 'text': this.view.showText(actor, a, ev(b), ev(c), ev(d), ev(e)); break;
        case 'scene':
          this.pendingScene = a;
          return;
        case 'sound': this.view.play(a); break;
        case 'send': this.send(a); break;
        case 'look': this.view.look(actor, ev(a)); break;
        case 'visible': this.view.visible(actor, a); break;
        case 'save':
          this.pendingSave ??= { ...this.view.saved };
          this.pendingSave[a] = this.values[a] ?? 0;
          break;
        case 'load': this.values[a] = this.view.saved?.[a] ?? this.values[a] ?? 0; break;
        default: throw new Error('Bloque desconocido: ' + op);
      }
      if (this.pendingScene) return;
    }
  }
}
