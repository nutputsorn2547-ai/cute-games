/**
 * Character motion over Realtime Broadcast (never through the database).
 * Outgoing: a few states per second while moving, a keep-alive while idle.
 * Incoming: each remote player is drawn a little in the past and interpolated between
 * received states, so 6 updates/second still look smooth at 60 fps.
 */
import type { AnimName } from '../game/animation/poses';
import type { Prop } from '../game/brain';

export interface Frame { t: number; x: number; y: number; z: number; yaw: number; lie: number; floor: number; anim: AnimName; prop: Prop }

export interface SendPolicy { hz: number; idleSec: number }

/** Decides when the local player's state is worth sending. */
export class Sender {
  private last: Frame | null = null;
  private lastAt = -Infinity;
  constructor(private policy: SendPolicy) {}
  force() { this.lastAt = -Infinity; this.last = null; }
  next(f: Frame, now: number): Frame | null {
    const l = this.last;
    const changed = !l || Math.hypot(f.x - l.x, f.z - l.z) > 0.02 || Math.abs(f.y - l.y) > 0.02 || Math.abs(angle(f.yaw - l.yaw)) > 0.05
      || Math.abs(f.lie - l.lie) > 0.03 || f.anim !== l.anim || f.prop !== l.prop || f.floor !== l.floor;
    const wait = changed ? 1000 / this.policy.hz : this.policy.idleSec * 1000;
    if (now - this.lastAt < wait) return null;
    this.last = f;
    this.lastAt = now;
    return f;
  }
}

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface Track { frames: Frame[]; offsets: number[]; offset: number; lastRecv: number }

/** Interpolation buffers of all remote players. Times are ms (Date.now on both sides; clock skew is learned). */
export class Receiver {
  private tracks = new Map<string, Track>();
  constructor(private delayMs: number, private staleMs = 6500) {}

  push(id: string, f: Frame, recvNow: number) {
    let tr = this.tracks.get(id);
    if (!tr) { tr = { frames: [], offsets: [], offset: Infinity, lastRecv: 0 }; this.tracks.set(id, tr); }
    if (tr.frames.length && f.t <= tr.frames[tr.frames.length - 1].t) return; // late / duplicate packet
    tr.frames.push(f);
    if (tr.frames.length > 40) tr.frames.splice(0, tr.frames.length - 40);
    // offset = latency + clock difference; the smallest recent sample is the best estimate
    tr.offsets.push(recvNow - f.t);
    if (tr.offsets.length > 20) tr.offsets.shift();
    tr.offset = Math.min(...tr.offsets);
    tr.lastRecv = recvNow;
  }

  drop(id: string) { this.tracks.delete(id); }
  has(id: string, now: number) { const t = this.tracks.get(id); return !!t && now - t.lastRecv < this.staleMs; }
  last(id: string): Frame | null { const t = this.tracks.get(id); return t?.frames[t.frames.length - 1] ?? null; }

  /** State to draw at local time `now`, or null when nothing fresh arrived. */
  sample(id: string, now: number): Frame | null {
    const tr = this.tracks.get(id);
    if (!tr || !tr.frames.length || now - tr.lastRecv > this.staleMs) return null;
    const t = now - tr.offset - this.delayMs;
    const fs = tr.frames;
    if (t <= fs[0].t) return fs[0];
    for (let i = fs.length - 1; i > 0; i--) {
      const a = fs[i - 1], b = fs[i];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / Math.max(1, b.t - a.t);
        // floor changes / teleports snap instead of sliding through walls
        if (a.floor !== b.floor || Math.hypot(b.x - a.x, b.z - a.z) > 3) return k < 0.5 ? a : b;
        return {
          t, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: a.yaw + angle(b.yaw - a.yaw) * k,
          lie: lerp(a.lie, b.lie, k), floor: b.floor, anim: k < 0.5 ? a.anim : b.anim, prop: k < 0.5 ? a.prop : b.prop,
        };
      }
    }
    return fs[fs.length - 1]; // ahead of the newest packet: hold the last state (no guessing)
  }
}
