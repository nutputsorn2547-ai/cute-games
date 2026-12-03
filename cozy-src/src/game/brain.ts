/**
 * Character behaviour. Turns game state (timer phase, commands, celebrations)
 * into a queue of small tasks (walk, sit, lie, act, stay) and plays them.
 * No React or three.js in here: it outputs a transform + animation name each frame.
 */
import type { FocusActivity } from '../config/pomodoro';
import type { Vec2 } from '../core/grid';
import type { AnimName } from './animation/poses';
import { angleDelta, yawTo, type World, type WorldSpot } from './world';

export type Prop = 'mug' | 'book' | null;

type Task =
  | { k: 'walk'; to: Vec2; path?: Vec2[] }
  | { k: 'sit'; spot: WorldSpot }
  | { k: 'lie'; spot: WorldSpot }
  | { k: 'stand' }
  | { k: 'act'; anim: AnimName; dur: number; prop?: Prop; faceCamera?: boolean }
  | { k: 'stay'; anim: () => AnimName; prop?: () => Prop };

export interface BrainInputs {
  phase: 'idle' | 'focus' | 'break';
  paused: boolean;
  activity: FocusActivity;
  celebrateAt: number;
  command: { cmd: string; at: number } | null;
  now: number;
}

export interface BrainOutput {
  x: number; y: number; z: number;
  yaw: number;
  /** 0 standing .. 1 lying on the back */
  lie: number;
  anim: AnimName;
  prop: Prop;
  mode: 'free' | 'seated' | 'lying';
  moving: boolean;
}

const WALK_SPEED = 1.25;
const TURN_SPEED = 9;
const CAMERA_YAW = Math.PI / 4;
const CELEBRATE_MS = 3600;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export class CharacterBrain {
  pos: Vec2;
  y = 0;
  yaw = CAMERA_YAW;
  lie = 0;
  mode: 'free' | 'seated' | 'lying' = 'free';
  private spot: WorldSpot | null = null;
  private queue: Task[] = [];
  private task: Task | null = null;
  private taskT = 0;
  private goalKey = '';
  private consumedCmdAt = 0;
  private from = { x: 0, y: 0, z: 0, yaw: 0, lie: 0 };
  private anim: AnimName = 'idle';
  private prop: Prop = null;
  private rnd: () => number;
  private moving = false;

  constructor(private world: World, rnd: () => number = Math.random) {
    this.rnd = rnd;
    const free = world.grid.freeCells();
    const start = free.length ? world.grid.cellCenter(...free[Math.floor(free.length / 2)]) : ([0, 0] as Vec2);
    this.pos = [start[0], start[1]];
  }

  /** Furniture moved: keep going but re-plan with the new grid. */
  setWorld(w: World) {
    this.world = w;
    this.goalKey = '';
    if (this.mode !== 'free') {
      this.mode = 'free'; this.y = 0; this.lie = 0; this.spot = null;
    }
    const [c, r] = w.grid.toCell(this.pos[0], this.pos[1]);
    const nf = w.grid.nearestFree(c, r);
    if (nf && w.grid.isBlocked(c, r)) this.pos = w.grid.cellCenter(nf[0], nf[1]);
  }

  private goal(i: BrainInputs): { key: string; tasks: () => Task[] } {
    const w = this.world;
    if (i.celebrateAt > 0 && i.now - i.celebrateAt < CELEBRATE_MS) {
      return { key: `cel-${i.celebrateAt}`, tasks: () => [{ k: 'act', anim: 'celebrate', dur: CELEBRATE_MS / 1000, faceCamera: true }] };
    }
    if (i.phase === 'focus' && w.seat) {
      const seat = w.seat;
      // read live inputs every frame (pause/resume must not re-plan the walk)
      const stay: Task = {
        k: 'stay',
        anim: () => (this.live.paused ? 'sit' : this.live.activity),
        prop: () => (!this.live.paused && this.live.activity === 'reading' ? 'book' : null),
      };
      return {
        key: 'desk',
        tasks: () => (this.mode === 'seated' && this.spot?.uid === seat.uid
          ? [stay]
          : [{ k: 'walk', to: seat.approach }, { k: 'sit', spot: seat }, stay]),
      };
    }
    const c = i.command;
    if (c && c.at > this.consumedCmdAt) {
      const key = `cmd-${c.at}`;
      switch (c.cmd) {
        case 'sleep':
          if (w.bed) {
            const bed = w.bed;
            return {
              key, tasks: (): Task[] => [
                ...(this.mode === 'lying' ? [] : [{ k: 'walk', to: bed.approach } as Task, { k: 'lie', spot: bed } as Task]),
                { k: 'stay', anim: () => 'sleep' },
              ],
            };
          }
          break;
        case 'stretch': return { key, tasks: () => [{ k: 'act', anim: 'stretching', dur: 6, faceCamera: true }] };
        case 'drink': return { key, tasks: () => [{ k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }] };
        case 'celebrate': return { key, tasks: () => [{ k: 'act', anim: 'celebrate', dur: 4, faceCamera: true }] };
        case 'read':
          if (w.seat) {
            const seat = w.seat;
            return {
              key, tasks: () => [
                ...(this.mode === 'seated' ? [] : [{ k: 'walk', to: seat.approach } as Task, { k: 'sit', spot: seat } as Task]),
                { k: 'act', anim: 'reading', dur: 25, prop: 'book' },
              ],
            };
          }
          break;
        default:
          break;
      }
      this.consumedCmdAt = c.at;
    }
    return { key: `auto-${i.phase}`, tasks: () => [] };
  }

  private live: BrainInputs = { phase: 'idle', paused: false, activity: 'typing', celebrateAt: 0, command: null, now: 0 };

  private autonomous(phase: BrainInputs['phase']): Task[] {
    const g = this.world.grid;
    const free = g.freeCells();
    const tasks: Task[] = [];
    if (free.length && this.rnd() < 0.75) {
      for (let tries = 0; tries < 8; tries++) {
        const cell = free[Math.floor(this.rnd() * free.length)];
        const p = g.cellCenter(cell[0], cell[1]);
        if (Math.hypot(p[0] - this.pos[0], p[1] - this.pos[1]) > 1) { tasks.push({ k: 'walk', to: p }); break; }
      }
    }
    const pool: [number, Task][] = phase === 'break'
      ? [[3, { k: 'act', anim: 'stretching', dur: 5, faceCamera: true }], [3, { k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }],
        [1, { k: 'act', anim: 'yawn', dur: 5, faceCamera: true }], [2, { k: 'act', anim: 'lookAround', dur: 5 }], [1, { k: 'act', anim: 'idle', dur: 4, faceCamera: true }]]
      : [[3, { k: 'act', anim: 'idle', dur: 4 + this.rnd() * 3, faceCamera: true }], [2, { k: 'act', anim: 'lookAround', dur: 5 }],
        [1, { k: 'act', anim: 'stretching', dur: 5, faceCamera: true }], [1, { k: 'act', anim: 'yawn', dur: 5, faceCamera: true }],
        [1, { k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }]];
    const total = pool.reduce((a, [w]) => a + w, 0);
    let r = this.rnd() * total;
    for (const [w, t] of pool) { r -= w; if (r <= 0) { tasks.push(t); break; } }
    return tasks;
  }

  private exitTasks(): Task[] {
    return this.mode === 'free' ? [] : [{ k: 'stand' }];
  }

  private begin(t: Task | undefined) {
    this.task = t ?? null;
    this.taskT = 0;
    this.from = { x: this.pos[0], y: this.y, z: this.pos[1], yaw: this.yaw, lie: this.lie };
    if (t?.k === 'walk') {
      const path = this.world.grid.findPath(this.pos, t.to);
      if (!path) this.task = null; else t.path = path;
    }
  }

  private next() {
    this.begin(this.queue.shift());
    if (!this.task && this.queue.length) this.next();
  }

  update(dt: number, inputs: BrainInputs): BrainOutput {
    this.live = inputs;
    dt = Math.min(dt, 0.1);
    const goal = this.goal(inputs);
    if (goal.key !== this.goalKey) {
      const wantsSameSeat = goal.key === 'desk' && this.mode === 'seated';
      const keepBed = this.mode === 'lying' && goal.key.startsWith('cmd-') && inputs.command?.cmd === 'sleep';
      this.goalKey = goal.key;
      this.queue = [...(wantsSameSeat || keepBed ? [] : this.exitTasks()), ...goal.tasks()];
      this.next();
    }
    if (!this.task) {
      if (goal.key.startsWith('cmd-') && inputs.command) {
        this.consumedCmdAt = inputs.command.at;
        this.goalKey = '';
      } else {
        this.queue = this.mode === 'free' ? this.autonomous(inputs.phase) : this.exitTasks();
        this.next();
      }
    }
    this.step(dt);
    return {
      x: this.pos[0], y: this.y, z: this.pos[1], yaw: this.yaw, lie: this.lie,
      anim: this.anim, prop: this.prop, mode: this.mode, moving: this.moving,
    };
  }

  private turnToward(target: number, dt: number, speed = TURN_SPEED) {
    const d = angleDelta(this.yaw, target);
    this.yaw += d * (1 - Math.exp(-speed * dt));
  }

  private step(dt: number) {
    const t = this.task;
    this.moving = false;
    this.taskT += dt;
    if (!t) { this.anim = this.mode === 'lying' ? 'sleep' : this.mode === 'seated' ? 'sit' : 'idle'; this.prop = null; return; }
    switch (t.k) {
      case 'walk': {
        const path = t.path ?? [];
        if (!path.length) { this.next(); return; }
        const [tx, tz] = path[0];
        const dx = tx - this.pos[0], dz = tz - this.pos[1];
        const d = Math.hypot(dx, dz);
        const stepLen = WALK_SPEED * dt;
        if (d <= stepLen) { this.pos = [tx, tz]; path.shift(); }
        else { this.pos = [this.pos[0] + (dx / d) * stepLen, this.pos[1] + (dz / d) * stepLen]; }
        if (d > 0.01) this.turnToward(Math.atan2(dx, dz), dt);
        this.anim = 'walk'; this.prop = null; this.moving = true;
        if (!path.length) this.next();
        return;
      }
      case 'sit':
      case 'lie': {
        const dur = t.k === 'sit' ? 0.7 : 1.0;
        const k = ease(Math.min(1, this.taskT / dur));
        const s = t.spot;
        this.pos = [this.from.x + (s.pos[0] - this.from.x) * k, this.from.z + (s.pos[2] - this.from.z) * k];
        this.y = this.from.y + (s.pos[1] - this.from.y) * k;
        this.yaw = this.from.yaw + angleDelta(this.from.yaw, s.yaw) * k;
        if (t.k === 'lie') this.lie = k;
        this.anim = t.k === 'sit' ? 'sit' : 'sleep';
        this.prop = null;
        if (this.taskT >= dur) { this.mode = t.k === 'sit' ? 'seated' : 'lying'; this.spot = s; this.next(); }
        return;
      }
      case 'stand': {
        const s = this.spot;
        const dur = this.mode === 'lying' ? 0.9 : 0.6;
        const k = ease(Math.min(1, this.taskT / dur));
        const target = s ? s.approach : this.pos;
        this.pos = [this.from.x + (target[0] - this.from.x) * k, this.from.z + (target[1] - this.from.z) * k];
        this.y = this.from.y * (1 - k);
        this.lie = this.from.lie * (1 - k);
        if (s) this.yaw = this.from.yaw + angleDelta(this.from.yaw, yawTo([s.pos[0], s.pos[2]], target)) * k;
        this.anim = 'idle'; this.prop = null;
        if (this.taskT >= dur) { this.mode = 'free'; this.spot = null; this.y = 0; this.lie = 0; this.next(); }
        return;
      }
      case 'act': {
        this.anim = t.anim;
        this.prop = t.prop ?? (t.anim === 'reading' ? 'book' : t.anim === 'drinking' ? 'mug' : null);
        if (t.faceCamera && this.mode === 'free') this.turnToward(CAMERA_YAW, dt, 4);
        if (this.taskT >= t.dur) this.next();
        return;
      }
      case 'stay': {
        this.anim = t.anim();
        this.prop = t.prop ? t.prop() : null;
        return;
      }
    }
  }
}
