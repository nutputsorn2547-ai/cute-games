/**
 * Character behaviour. Turns game state (timer phase, commands, celebrations,
 * presence) into a queue of small tasks (walk, climb, sit, lie, act, stay) and
 * plays them. No React or three.js in here: it outputs a transform + animation
 * name each frame. One brain per character in the house (player + members).
 *
 * Presence rules (shared homes):
 *  - offline: walk to the member's own bed (or a free rest spot), lie down, sleep
 *  - back online: get up slowly (yawn + stretch), then carry on; never teleports
 *  - characters wait for each other instead of walking through one another
 */
import type { FocusActivity } from '../config/pomodoro';
import type { LeisureId, PropName } from '../config/furniture';
import type { Vec2 } from '../core/grid';
import type { AnimName } from './animation/poses';
import { angleDelta, yawTo, type World, type WorldSpot } from './world';

export type Prop = PropName | null;

type Task =
  | { k: 'walk'; to: Vec2; floor: number; path?: Vec2[]; waited?: number }
  | { k: 'climb'; pts: [number, number, number][]; toFloor: number }
  | { k: 'sit'; spot: WorldSpot }
  | { k: 'lie'; spot: WorldSpot }
  | { k: 'stand'; slow?: boolean }
  | { k: 'act'; anim: AnimName; dur: number; prop?: Prop; faceCamera?: boolean; faceYaw?: number }
  | { k: 'stay'; anim: () => AnimName; prop?: () => Prop; faceYaw?: number }
  /** step onto an exact standing spot and turn (after a walk ends on the nearest free cell) */
  | { k: 'face'; to?: Vec2; yaw: number };

export interface BrainInputs {
  phase: 'idle' | 'focus' | 'break';
  paused: boolean;
  activity: FocusActivity;
  celebrateAt: number;
  command: { cmd: string; at: number; target?: { x: number; z: number; floor: number }; meal?: 'cook' | 'takeaway' | 'home' | 'skip' } | null;
  now: number;
  /** offline members go to bed */
  presence?: 'online' | 'offline';
  /** this character's bed (null = use a rest spot) */
  bedUid?: string | null;
  /** index used to pick a distinct rest spot */
  restIndex?: number;
  /** positions of the other characters (avoidance) */
  others?: { x: number; z: number; floor: number }[];
  /** stand still and do nothing on its own (a remote player whose stream has not arrived yet) */
  hold?: boolean;
  /** Phase 4: what to do on a break (already checked against the furniture) */
  leisure?: LeisureId | null;
  /** Phase 4: hungry characters walk slower and yawn more */
  mood?: 'hungry' | 'ok';
}

/** emote commands (Phase 3): animation + how long it plays */
export const EMOTE_ANIMS: Record<string, { anim: AnimName; dur: number }> = {
  wave: { anim: 'wave', dur: 2.6 },
  hello: { anim: 'wai', dur: 3 },
  heart: { anim: 'heart', dur: 2.8 },
  clap: { anim: 'clap', dur: 2.6 },
  cheer: { anim: 'celebrate', dur: 3 },
  smile: { anim: 'smile', dur: 2.6 },
};

export interface BrainOutput {
  x: number; y: number; z: number;
  yaw: number;
  floor: number;
  /** 0 standing .. 1 lying on the back */
  lie: number;
  anim: AnimName;
  prop: Prop;
  mode: 'free' | 'seated' | 'lying';
  moving: boolean;
}

const WALK_SPEED = 1.25;
const CLIMB_SPEED = 0.9;
const TURN_SPEED = 9;
const CAMERA_YAW = Math.PI / 4;
const CELEBRATE_MS = 3600;
const PERSONAL_SPACE = 0.55;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export class CharacterBrain {
  pos: Vec2;
  floor = 0;
  /** height above the current floor (seated / lying) */
  y = 0;
  /** elevation of the floor the character stands on (changes while climbing) */
  elev = 0;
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
  private wasOffline = false;

  constructor(private world: World, rnd: () => number = Math.random, start?: { floor: number; x: number; z: number }) {
    this.rnd = rnd;
    if (start && world.floors[start.floor]) {
      this.floor = start.floor;
      this.pos = [start.x, start.z];
    } else {
      const g = world.floors[0].grid;
      const free = g.freeCells();
      const p = free.length ? g.cellCenter(...free[Math.floor(free.length / 2)]) : ([0, 0] as Vec2);
      this.pos = [p[0], p[1]];
    }
    this.elev = world.floors[this.floor].elevation;
    this.unstick();
  }

  private get grid() { return this.world.floors[this.floor].grid; }

  /** if standing inside furniture (after a move / load), step to the nearest free cell */
  private unstick() {
    const g = this.grid;
    const [c, r] = g.toCell(this.pos[0], this.pos[1]);
    if (g.isBlocked(c, r)) {
      const nf = g.nearestFree(c, r);
      if (nf) this.pos = g.cellCenter(nf[0], nf[1]);
    }
  }

  /** Jump to where a remote player was last seen (stream ended), standing. */
  placeAt(x: number, z: number, floor: number) {
    if (!this.world.floors[floor]) floor = 0;
    this.floor = floor;
    this.elev = this.world.floors[floor].elevation;
    this.pos = [x, z];
    this.mode = 'free'; this.y = 0; this.lie = 0; this.spot = null;
    this.task = null; this.queue = []; this.goalKey = '';
    this.unstick();
  }

  /** Begin the session asleep in this bed (a player coming back online wakes up from here). */
  startAsleep(bedUid: string | null, restIndex = 0) {
    // no own bed: the rest corner (same place an offline member without a bed sleeps)
    const b = this.world.beds.find(x => x.uid === bedUid) ?? this.restSpot({ phase: 'idle', paused: false, activity: 'typing', celebrateAt: 0, command: null, now: 0, restIndex, others: [] });
    if (!b) return;
    this.floor = b.floor;
    this.elev = this.world.floors[b.floor].elevation;
    this.pos = [b.pos[0], b.pos[2]];
    this.y = b.pos[1] - this.elev;
    this.yaw = b.yaw;
    this.lie = 1;
    this.mode = 'lying';
    this.spot = b;
    this.anim = 'sleep';
    this.wasOffline = true;
    this.goalKey = '';
  }

  /** Furniture moved: keep going but re-plan with the new grid. */
  setWorld(w: World) {
    this.world = w;
    this.goalKey = '';
    if (!w.floors[this.floor]) this.floor = 0;
    this.elev = w.floors[this.floor].elevation;
    if (this.mode !== 'free') {
      // still sitting/lying on furniture that exists at the same spot? stay
      const same = [...w.seats, ...w.beds].find(s => this.spot && s.uid === this.spot.uid && s.pos.every((v, i) => Math.abs(v - this.spot!.pos[i]) < 1e-6));
      if (!same) { this.mode = 'free'; this.y = 0; this.lie = 0; this.spot = null; }
    }
    if (this.mode === 'free') this.unstick();
  }

  private bed(i: BrainInputs): WorldSpot | null {
    if (i.bedUid === undefined) return this.world.beds[0] ?? null;
    return this.world.beds.find(b => b.uid === i.bedUid) ?? null;
  }

  /** A rest spot no one else is near (fallback when there is no bed for this character). */
  private restSpot(i: BrainInputs): WorldSpot | null {
    const list = this.world.restSpots;
    if (!list.length) return null;
    const others = i.others ?? [];
    const start = i.restIndex ?? 0;
    for (let k = 0; k < list.length; k++) {
      const r = list[(start + k) % list.length];
      if (others.some(o => o.floor === r.floor && Math.hypot(o.x - r.pos[0], o.z - r.pos[1]) < 0.8)) continue;
      const el = this.world.floors[r.floor].elevation;
      return { uid: `rest-${r.floor}-${r.pos.join(',')}`, floor: r.floor, pos: [r.pos[0], el + 0.08, r.pos[1] + 0.55], yaw: 0, approach: r.pos };
    }
    return null;
  }

  private sleepTasks(target: WorldSpot | null): Task[] {
    if (!target) return [{ k: 'act', anim: 'yawn', dur: 4, faceCamera: true }];
    const already = this.mode === 'lying' && this.spot?.uid === target.uid;
    return [
      ...(already ? [] : [{ k: 'walk', to: target.approach, floor: target.floor } as Task, { k: 'lie', spot: target } as Task]),
      { k: 'stay', anim: () => 'sleep' },
    ];
  }

  private goal(i: BrainInputs): { key: string; tasks: () => Task[]; keep?: boolean } {
    const w = this.world;
    // offline members sleep in their own bed (or a free rest spot) and cannot be controlled
    if (i.presence === 'offline') {
      this.wasOffline = true;
      const target = this.bed(i) ?? this.restSpot(i);
      return { key: `offline-${target?.uid ?? 'none'}`, tasks: () => this.sleepTasks(target) };
    }
    if (i.hold) return { key: 'hold', tasks: () => [{ k: 'stay', anim: () => 'idle' }] };
    if (this.wasOffline) {
      return {
        key: 'wake',
        tasks: () => [
          ...(this.mode === 'free' ? [] : [{ k: 'stand', slow: true } as Task]),
          { k: 'act', anim: 'yawn', dur: 3, faceCamera: true },
          { k: 'act', anim: 'stretching', dur: 3.5, faceCamera: true },
        ],
      };
    }
    if (i.celebrateAt > 0 && i.now - i.celebrateAt < CELEBRATE_MS) {
      return { key: `cel-${i.celebrateAt}`, tasks: () => [{ k: 'act', anim: 'celebrate', dur: CELEBRATE_MS / 1000, faceCamera: true }] };
    }
    if (i.phase === 'focus' && w.workSeat) {
      const seat = w.workSeat;
      // read live inputs every frame (pause/resume must not re-plan the walk)
      const stay: Task = {
        k: 'stay',
        anim: () => (this.live.paused ? 'sit' : this.live.activity),
        prop: () => (!this.live.paused && this.live.activity === 'reading' ? 'book' : null),
      };
      return {
        key: `desk-${seat.uid}`,
        tasks: () => (this.mode === 'seated' && this.spot?.uid === seat.uid
          ? [stay]
          : [{ k: 'walk', to: seat.approach, floor: seat.floor }, { k: 'sit', spot: seat }, stay]),
      };
    }
    const c = i.command;
    if (c && c.at > this.consumedCmdAt) {
      const key = `cmd-${c.at}`;
      switch (c.cmd) {
        case 'sleep': {
          const target = this.bed(i) ?? this.restSpot(i);
          if (target) return { key, tasks: () => this.sleepTasks(target) };
          break;
        }
        case 'sitWith': {
          // the free seat closest to the friend (Sit Together)
          const t = c.target;
          const taken = (s: WorldSpot) => (i.others ?? []).some(o => o.floor === s.floor && Math.hypot(o.x - s.pos[0], o.z - s.pos[2]) < 0.35);
          const seat = t ? w.seats.filter(s => !taken(s)).sort((a, b) =>
            (a.floor !== t.floor ? 99 : 0) + Math.hypot(a.pos[0] - t.x, a.pos[2] - t.z) - (b.floor !== t.floor ? 99 : 0) - Math.hypot(b.pos[0] - t.x, b.pos[2] - t.z))[0] : null;
          if (seat) {
            return {
              key, tasks: () => [
                ...(this.mode === 'seated' && this.spot?.uid === seat.uid ? [] : [{ k: 'walk', to: seat.approach, floor: seat.floor } as Task, { k: 'sit', spot: seat } as Task]),
                { k: 'act', anim: 'smile', dur: 3 }, { k: 'act', anim: 'sit', dur: 40 },
              ],
            };
          }
          break;
        }
        case 'meal': {
          const t = this.mealTasks(c.meal ?? 'home', i);
          return { key, tasks: () => t };
        }
        case 'petPlay': {
          const t = c.target;
          if (!t || !w.floors[t.floor]) break;
          const dx = this.pos[0] - t.x, dz = this.pos[1] - t.z;
          const d = Math.hypot(dx, dz) || 1;
          const stand: Vec2 = [t.x + (dx / d) * 0.55, t.z + (dz / d) * 0.55];
          const yaw = Math.atan2(t.x - stand[0], t.z - stand[1]);
          return { key, tasks: () => [{ k: 'walk', to: stand, floor: t.floor }, { k: 'face', yaw }, { k: 'act', anim: 'petting', dur: 4 }, { k: 'act', anim: 'smile', dur: 2, faceCamera: true }] };
        }
        case 'stretch': return { key, tasks: () => [{ k: 'act', anim: 'stretching', dur: 6, faceCamera: true }] };
        case 'drink': return { key, tasks: () => [{ k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }] };
        case 'celebrate': return { key, tasks: () => [{ k: 'act', anim: 'celebrate', dur: 4, faceCamera: true }] };
        case 'read': {
          const seat = w.workSeat ?? w.seats[0];
          if (seat) {
            return {
              key, tasks: () => [
                ...(this.mode === 'seated' && this.spot?.uid === seat.uid ? [] : [{ k: 'walk', to: seat.approach, floor: seat.floor } as Task, { k: 'sit', spot: seat } as Task]),
                { k: 'act', anim: 'reading', dur: 25, prop: 'book' },
              ],
            };
          }
          break;
        }
        default: {
          const em = EMOTE_ANIMS[c.cmd];
          if (em) {
            // seated: emote from the seat; standing: face the camera
            if (this.mode === 'lying') break;
            return { key, tasks: () => [{ k: 'act', anim: this.mode === 'seated' && em.anim === 'celebrate' ? 'clap' : em.anim, dur: em.dur, faceCamera: this.mode === 'free' }] };
          }
          break;
        }
      }
      this.consumedCmdAt = c.at;
    }
    if (i.phase === 'break' && i.leisure) {
      const g = this.leisureGoal(i.leisure, i);
      if (g) return g;
    }
    return { key: `auto-${i.phase}`, tasks: () => [] };
  }

  /** sit on this seat (unless already there), then stay with an animation */
  private sitAndStay(seat: WorldSpot, anim: AnimName, prop: Prop = null, faceYaw?: number): Task[] {
    return [
      ...(this.mode === 'seated' && this.spot?.uid === seat.uid ? [] : [...this.exitTasks(), { k: 'walk', to: seat.approach, floor: seat.floor } as Task, { k: 'sit', spot: seat } as Task]),
      { k: 'stay', anim: () => anim, prop: () => prop, faceYaw },
    ];
  }

  private standAndStay(spot: WorldSpot, anim: AnimName, prop: Prop = null): Task[] {
    return [...this.exitTasks(), { k: 'walk', to: spot.approach, floor: spot.floor }, { k: 'face', to: [spot.pos[0], spot.pos[2]], yaw: spot.yaw }, { k: 'stay', anim: () => anim, prop: () => prop }];
  }

  /** a comfy seat: not the work chair if there is another; same floor first */
  private comfySeat(): WorldSpot | null {
    const w = this.world;
    const list = w.seats.filter(s => s.uid !== w.workSeat?.uid && s.itemId !== 'chess_table' && s.itemId !== 'knit_corner');
    const pool = list.length ? list : w.seats;
    return [...pool].sort((a, b) => (a.floor === this.floor ? 0 : 1) - (b.floor === this.floor ? 0 : 1))[0] ?? null;
  }

  private leisureGoal(id: LeisureId, i: BrainInputs): { key: string; tasks: () => Task[]; keep?: boolean } | null {
    const w = this.world;
    const byItem = (list: WorldSpot[], item: string) => list.find(s => s.itemId === item) ?? null;
    switch (id) {
      case 'phone': {
        if (this.mode === 'seated' && this.spot) {
          const sp = this.spot;
          return { key: `lei-phone-${sp.uid}`, keep: true, tasks: () => [{ k: 'stay', anim: () => 'phone', prop: () => 'phone' }] };
        }
        const seat = this.comfySeat();
        if (seat) return { key: `lei-phone-${seat.uid}`, keep: true, tasks: () => this.sitAndStay(seat, 'phone', 'phone') };
        return { key: 'lei-phone', tasks: () => [{ k: 'stay', anim: () => 'phoneStand', prop: () => 'phone' }] };
      }
      case 'tv': {
        const tv = w.tvs.find(t => t.floor === this.floor) ?? w.tvs[0];
        if (!tv) return null;
        // the seat that looks at the screen best
        let best: WorldSpot | null = null; let bestScore = 0.55;
        for (const s of w.seats) {
          if (s.floor !== tv.floor || s.uid === w.workSeat?.uid) continue;
          const dx = tv.pos[0] - s.pos[0], dz = tv.pos[1] - s.pos[2];
          const d = Math.hypot(dx, dz);
          if (d < 0.8 || d > 5) continue;
          const score = (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / d;
          if (score > bestScore) { bestScore = score; best = s; }
        }
        if (best) {
          const seat = best;
          return { key: `lei-tv-${seat.uid}`, keep: true, tasks: () => this.sitAndStay(seat, 'watch') };
        }
        const fx = Math.sin(tv.yaw), fz = Math.cos(tv.yaw);
        const stand: Vec2 = [tv.pos[0] + fx * 1.5, tv.pos[1] + fz * 1.5];
        const yaw = tv.yaw + Math.PI;
        return { key: `lei-tv-stand-${tv.uid}`, tasks: () => [...this.exitTasks(), { k: 'walk', to: stand, floor: tv.floor }, { k: 'face', yaw }, { k: 'stay', anim: () => 'watch' }] };
      }
      case 'pcMovie': case 'pcGame': {
        const seat = w.workSeat;
        if (!seat) return null;
        return { key: `lei-${id}-${seat.uid}`, keep: true, tasks: () => this.sitAndStay(seat, id === 'pcMovie' ? 'watch' : 'gaming') };
      }
      case 'draw': case 'garden': {
        const st = byItem(w.stands, id === 'draw' ? 'easel' : 'garden_table');
        if (!st) return null;
        return { key: `lei-${id}-${st.uid}`, tasks: () => this.standAndStay(st, id === 'draw' ? 'paint' : 'garden', id === 'draw' ? 'brush' : 'trowel') };
      }
      case 'chess': case 'knit': {
        const seat = byItem(w.seats, id === 'chess' ? 'chess_table' : 'knit_corner');
        if (!seat) return null;
        return { key: `lei-${id}-${seat.uid}`, keep: true, tasks: () => this.sitAndStay(seat, id, id === 'chess' ? 'chess' : 'needles') };
      }
      case 'read': {
        const seat = this.mode === 'seated' && this.spot ? this.spot : this.comfySeat();
        if (!seat) return null;
        return { key: `lei-read-${seat.uid}`, keep: true, tasks: () => this.sitAndStay(seat, 'reading', 'book') };
      }
      case 'nap': {
        const bed = this.bed(i) ?? this.restSpot(i);
        if (!bed) return null;
        return { key: `lei-nap-${bed.uid}`, keep: true, tasks: () => [...(this.mode === 'lying' && this.spot?.uid === bed.uid ? [] : this.exitTasks()), ...this.sleepTasks(bed)] };
      }
    }
    return null;
  }

  /** A meal: cook at the stove (or order on the phone), sit down and eat. */
  private mealTasks(source: 'cook' | 'takeaway' | 'home' | 'skip', i: BrainInputs): Task[] {
    const w = this.world;
    if (source === 'skip') return [{ k: 'act', anim: 'hungry', dur: 5, faceCamera: true }];
    const pre: Task[] = [];
    if (source === 'cook' && w.cookSpot) {
      const c = w.cookSpot;
      pre.push({ k: 'walk', to: c.approach, floor: c.floor }, { k: 'face', to: [c.pos[0], c.pos[2]], yaw: c.yaw }, { k: 'act', anim: 'cook', dur: 7, prop: 'spatula' });
    } else if (source === 'takeaway') {
      pre.push({ k: 'act', anim: 'phoneStand', dur: 3.5, prop: 'phone', faceCamera: true });
    }
    // eat at a table chair if there is one (not the work chair)
    const seat = this.comfySeat();
    const eat: Task[] = seat
      ? [{ k: 'walk', to: seat.approach, floor: seat.floor }, { k: 'sit', spot: seat }, { k: 'act', anim: 'eat', dur: 8, prop: 'bowl' }, { k: 'act', anim: 'smile', dur: 2 }]
      : [{ k: 'act', anim: 'eat', dur: 8, prop: 'bowl', faceCamera: true }];
    void i;
    return [...this.exitTasks(), ...pre, ...eat];
  }

  private live: BrainInputs = { phase: 'idle', paused: false, activity: 'typing', celebrateAt: 0, command: null, now: 0 };

  private autonomous(phase: BrainInputs['phase']): Task[] {
    const tasks: Task[] = [];
    const others = this.live.others ?? [];
    // usually wander on this floor; sometimes visit another floor (two-storey houses)
    let floor = this.floor;
    if (this.world.floors.length > 1 && this.world.stairs && this.rnd() < 0.18) floor = (this.floor + 1) % this.world.floors.length;
    const g = this.world.floors[floor].grid;
    const free = g.freeCells();
    if (free.length && this.rnd() < 0.75) {
      for (let tries = 0; tries < 10; tries++) {
        const cell = free[Math.floor(this.rnd() * free.length)];
        const p = g.cellCenter(cell[0], cell[1]);
        const far = floor !== this.floor || Math.hypot(p[0] - this.pos[0], p[1] - this.pos[1]) > 1;
        const crowded = others.some(o => o.floor === floor && Math.hypot(o.x - p[0], o.z - p[1]) < 0.9);
        if (far && !crowded) { tasks.push({ k: 'walk', to: p, floor }); break; }
      }
    }
    const pool: [number, Task][] = phase === 'break'
      ? [[3, { k: 'act', anim: 'stretching', dur: 5, faceCamera: true }], [3, { k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }],
        [1, { k: 'act', anim: 'yawn', dur: 5, faceCamera: true }], [2, { k: 'act', anim: 'lookAround', dur: 5 }], [1, { k: 'act', anim: 'idle', dur: 4, faceCamera: true }]]
      : [[3, { k: 'act', anim: 'idle', dur: 4 + this.rnd() * 3, faceCamera: true }], [2, { k: 'act', anim: 'lookAround', dur: 5 }],
        [1, { k: 'act', anim: 'stretching', dur: 5, faceCamera: true }], [1, { k: 'act', anim: 'yawn', dur: 5, faceCamera: true }],
        [1, { k: 'act', anim: 'drinking', dur: 8, prop: 'mug', faceCamera: true }]];
    if (this.live.mood === 'hungry') pool.push([4, { k: 'act', anim: 'hungry', dur: 5, faceCamera: true }]);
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
      const st = this.world.stairs;
      if (t.floor !== this.floor) {
        if (!st || !this.world.floors[t.floor]) { this.task = null; return; }
        // go via the stairs: walk to the landing, climb, then continue on the other floor
        const up = t.floor > this.floor;
        const a = up ? st.bottom : st.top;
        const pts = up ? st.path : [...st.path].reverse();
        this.queue.unshift({ k: 'climb', pts, toFloor: up ? st.top.floor : st.bottom.floor }, { ...t });
        this.task = { k: 'walk', to: [a.x, a.z], floor: this.floor };
        t = this.task;
      }
      const path = this.grid.findPath(this.pos, (t as { to: Vec2 }).to);
      if (!path) this.task = null; else (this.task as { path?: Vec2[] }).path = path;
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
    // never re-plan half way up the stairs
    if (goal.key !== this.goalKey && this.task?.k !== 'climb') {
      const wantsSameSeat = goal.key.startsWith('desk-') && this.mode === 'seated' && this.spot?.uid === goal.key.slice(5);
      const keepBed = this.mode === 'lying' && (goal.key.startsWith('offline') || (goal.key.startsWith('cmd-') && inputs.command?.cmd === 'sleep'));
      const waking = goal.key === 'wake';
      const emote = goal.key.startsWith('cmd-') && !!inputs.command && inputs.command.cmd in EMOTE_ANIMS;
      // leisure / meal / pet goals add their own exit steps
      const own = goal.key.startsWith('lei-') || (goal.key.startsWith('cmd-') && !!inputs.command && ['meal'].includes(inputs.command.cmd));
      this.goalKey = goal.key;
      this.queue = [...(wantsSameSeat || keepBed || waking || emote || own || goal.key === 'hold' ? [] : this.exitTasks()), ...goal.tasks()];
      this.next();
    }
    if (!this.task) {
      if (goal.key === 'wake') {
        this.wasOffline = false;
        this.goalKey = '';
      } else if (goal.key.startsWith('cmd-') && inputs.command) {
        this.consumedCmdAt = inputs.command.at;
        this.goalKey = '';
      } else {
        this.queue = this.mode === 'free' ? this.autonomous(inputs.phase) : this.exitTasks();
        this.next();
      }
    }
    this.step(dt);
    return {
      x: this.pos[0], y: this.elev + this.y, z: this.pos[1], yaw: this.yaw, floor: this.floor, lie: this.lie,
      anim: this.anim, prop: this.prop, mode: this.mode, moving: this.moving,
    };
  }

  private turnToward(target: number, dt: number, speed = TURN_SPEED) {
    const d = angleDelta(this.yaw, target);
    this.yaw += d * (1 - Math.exp(-speed * dt));
  }

  /** someone standing right in front of us on this floor? */
  private blockedAhead(dx: number, dz: number, d: number): boolean {
    for (const o of this.live.others ?? []) {
      if (o.floor !== this.floor) continue;
      const ox = o.x - this.pos[0], oz = o.z - this.pos[1];
      const dist = Math.hypot(ox, oz);
      if (dist < PERSONAL_SPACE && (ox * dx + oz * dz) / (d || 1) > 0.05) return true;
    }
    return false;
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
        if (this.blockedAhead(dx, dz, d)) {
          // wait politely; give up after a while (the next plan picks another way)
          t.waited = (t.waited ?? 0) + dt;
          this.anim = 'idle'; this.prop = null;
          if (t.waited > 2.5) this.next();
          return;
        }
        const stepLen = WALK_SPEED * (this.live.mood === 'hungry' ? 0.7 : 1) * dt;
        if (d <= stepLen) { this.pos = [tx, tz]; path.shift(); }
        else { this.pos = [this.pos[0] + (dx / d) * stepLen, this.pos[1] + (dz / d) * stepLen]; }
        if (d > 0.01) this.turnToward(Math.atan2(dx, dz), dt);
        this.anim = 'walk'; this.prop = null; this.moving = true;
        if (!path.length) this.next();
        return;
      }
      case 'climb': {
        if (!t.pts.length) { this.floor = t.toFloor; this.elev = this.world.floors[this.floor].elevation; this.next(); return; }
        const [tx, ty, tz] = t.pts[0];
        const dx = tx - this.pos[0], dy = ty - this.elev, dz = tz - this.pos[1];
        const d = Math.hypot(dx, dy, dz);
        const stepLen = CLIMB_SPEED * dt;
        if (d <= stepLen) { this.pos = [tx, tz]; this.elev = ty; t.pts.shift(); }
        else {
          this.pos = [this.pos[0] + (dx / d) * stepLen, this.pos[1] + (dz / d) * stepLen];
          this.elev += (dy / d) * stepLen;
        }
        if (Math.hypot(dx, dz) > 0.01) this.turnToward(Math.atan2(dx, dz), dt);
        this.anim = 'walk'; this.prop = null; this.moving = true;
        return;
      }
      case 'sit':
      case 'lie': {
        const dur = t.k === 'sit' ? 0.7 : 1.0;
        const k = ease(Math.min(1, this.taskT / dur));
        const s = t.spot;
        const sy = s.pos[1] - this.elev;
        this.pos = [this.from.x + (s.pos[0] - this.from.x) * k, this.from.z + (s.pos[2] - this.from.z) * k];
        this.y = this.from.y + (sy - this.from.y) * k;
        this.yaw = this.from.yaw + angleDelta(this.from.yaw, s.yaw) * k;
        if (t.k === 'lie') this.lie = k;
        this.anim = t.k === 'sit' ? 'sit' : 'sleep';
        this.prop = null;
        if (this.taskT >= dur) { this.mode = t.k === 'sit' ? 'seated' : 'lying'; this.spot = s; this.next(); }
        return;
      }
      case 'stand': {
        const s = this.spot;
        const dur = (this.mode === 'lying' ? 0.9 : 0.6) * (t.slow ? 2.6 : 1);
        const k = ease(Math.min(1, this.taskT / dur));
        const target = s ? s.approach : this.pos;
        this.pos = [this.from.x + (target[0] - this.from.x) * k, this.from.z + (target[1] - this.from.z) * k];
        this.y = this.from.y * (1 - k);
        this.lie = this.from.lie * (1 - k);
        if (s) this.yaw = this.from.yaw + angleDelta(this.from.yaw, yawTo([s.pos[0], s.pos[2]], target)) * k;
        this.anim = t.slow && k < 0.6 ? 'sleep' : 'idle'; this.prop = null;
        if (this.taskT >= dur) { this.mode = 'free'; this.spot = null; this.y = 0; this.lie = 0; this.next(); }
        return;
      }
      case 'face': {
        const dur = 0.45;
        const k = ease(Math.min(1, this.taskT / dur));
        if (t.to) this.pos = [this.from.x + (t.to[0] - this.from.x) * k, this.from.z + (t.to[1] - this.from.z) * k];
        this.yaw = this.from.yaw + angleDelta(this.from.yaw, t.yaw) * k;
        this.anim = 'idle'; this.prop = null;
        if (this.taskT >= dur) this.next();
        return;
      }
      case 'act': {
        this.anim = t.anim;
        this.prop = t.prop ?? (t.anim === 'reading' ? 'book' : t.anim === 'drinking' ? 'mug' : null);
        if (t.faceCamera && this.mode === 'free') this.turnToward(CAMERA_YAW, dt, 4);
        else if (t.faceYaw != null && this.mode === 'free') this.turnToward(t.faceYaw, dt, 4);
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
