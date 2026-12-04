/**
 * Procedural animation library. The character is a rigid-part rig (no skinning),
 * so every animation is a function time -> joint rotations. The controller blends
 * between poses with critically damped smoothing, which keeps every transition
 * soft. New animations = add a name + a function here; GLB clips can be layered
 * on later for hand-made motion.
 *
 * Conventions (three.js, character faces +Z):
 *  arm/leg rotX < 0 swings forward; armL rotZ < 0 / armR rotZ > 0 raises sideways;
 *  chest/head rotX > 0 leans/looks down-forward.
 */
export type AnimName =
  | 'idle' | 'walk' | 'sit' | 'typing' | 'reading' | 'drinking' | 'stretching' | 'yawn' | 'sleep' | 'celebrate' | 'lookAround'
  // social emotes (Phase 3)
  | 'wave' | 'wai' | 'clap' | 'heart' | 'smile'
  // daily life (Phase 4)
  | 'phone' | 'phoneStand' | 'watch' | 'gaming' | 'paint' | 'chess' | 'knit' | 'garden' | 'cook' | 'eat' | 'petting' | 'hungry';

export type V3 = [number, number, number];

export interface Pose {
  /** extra lift of the whole body (jumping) */
  lift: number;
  chest: V3;
  head: V3;
  armL: V3;
  armR: V3;
  legL: V3;
  legR: V3;
  /** 1 open, 0 closed, ~0.3 happy squint */
  eyes: number;
  /** mouth vertical scale (1 = small smile, >2 open) */
  mouth: number;
}

const z3 = (): V3 => [0, 0, 0];
export const restPose = (): Pose => ({
  lift: 0, chest: z3(), head: z3(), armL: [0, 0, -0.08], armR: [0, 0, 0.08], legL: z3(), legR: z3(), eyes: 1, mouth: 1,
});

const S = Math.sin;
const SIT_LEGS: V3 = [-1.45, 0, 0];

const ANIMS: Record<AnimName, (t: number, p: Pose) => void> = {
  idle(t, p) {
    p.chest[0] = 0.02 * S(t * 2.1);
    p.head[2] = 0.05 * S(t * 0.7);
    p.head[0] = 0.03 * S(t * 0.9);
    p.armL[2] = -0.1 - 0.03 * S(t * 2.1);
    p.armR[2] = 0.1 + 0.03 * S(t * 2.1);
  },
  lookAround(t, p) {
    ANIMS.idle(t, p);
    p.head[1] = 0.6 * S(t * 0.9);
    p.head[0] = -0.08;
    p.chest[1] = 0.12 * S(t * 0.9);
  },
  walk(t, p) {
    const w = t * 9;
    p.legL[0] = 0.6 * S(w);
    p.legR[0] = -0.6 * S(w);
    p.armL[0] = -0.55 * S(w);
    p.armR[0] = 0.55 * S(w);
    p.armL[2] = -0.15;
    p.armR[2] = 0.15;
    p.lift = 0.035 * Math.abs(S(w));
    p.chest[1] = 0.08 * S(w);
    p.chest[0] = 0.05;
    p.head[2] = 0.04 * S(w);
  },
  sit(t, p) {
    p.legL = [...SIT_LEGS];
    p.legR = [...SIT_LEGS];
    p.armL = [-0.55, 0, 0.12];
    p.armR = [-0.55, 0, -0.12];
    p.chest[0] = 0.04 + 0.02 * S(t * 2);
    p.head[2] = 0.06 * S(t * 0.6);
  },
  typing(t, p) {
    ANIMS.sit(t, p);
    p.chest[0] = 0.14;
    p.head[0] = 0.1 + 0.03 * S(t * 1.3);
    p.armL = [-1.2 + 0.07 * S(t * 17), 0, 0.3];
    p.armR = [-1.2 + 0.07 * S(t * 17 + 2.1), 0, -0.3];
    // occasional pause to think
    if (S(t * 0.35) > 0.93) { p.armL[0] = -0.9; p.head[2] = 0.15; p.head[0] = -0.05; }
  },
  reading(t, p) {
    ANIMS.sit(t, p);
    p.chest[0] = 0.1;
    p.head[0] = 0.32 + 0.02 * S(t * 0.8);
    p.armL = [-1.05, 0, 0.42];
    p.armR = [-1.05, 0, -0.42];
    const turn = (t % 7) / 7;
    if (turn > 0.9) p.armR[2] = -0.42 + 0.5 * S((turn - 0.9) * 10 * Math.PI);
  },
  drinking(t, p) {
    ANIMS.idle(t, p);
    const c = (t % 4) / 4; // sip cycle
    const sip = c < 0.45 ? Math.min(1, c / 0.15) : c < 0.6 ? 1 - (c - 0.45) / 0.15 : 0;
    p.armR = [-0.6 - 1.75 * sip, 0, -0.15 - 0.35 * sip];
    p.head[0] = -0.22 * sip;
    p.eyes = 1 - 0.7 * sip;
  },
  stretching(t, p) {
    const k = 0.5 + 0.5 * S(t * 1.6);
    // chibi head is huge: raise arms diagonally so they stay visible beside it
    p.armL = [-0.35, 0, -1.45 - 0.45 * k];
    p.armR = [-0.35, 0, 1.45 + 0.45 * k];
    p.chest = [-0.12 * k, 0, 0.18 * S(t * 0.8)];
    p.head = [-0.15 * k, 0, 0.1 * S(t * 0.8)];
    p.lift = 0.03 * k;
    p.eyes = 1 - 0.75 * k;
  },
  yawn(t, p) {
    ANIMS.idle(t, p);
    const c = Math.min(1, (t % 5) / 1.2);
    const k = (t % 5) < 2.6 ? S(Math.min(1, c) * Math.PI * 0.5) : Math.max(0, 1 - ((t % 5) - 2.6) / 0.8);
    p.armR = [-2.0 * k - 0.1, 0, -0.55 * k];
    p.armL = [0, 0, -0.5 * k - 0.1];
    p.head[0] = -0.3 * k;
    p.chest[0] = -0.08 * k;
    p.eyes = 1 - 0.85 * k;
    p.mouth = 1 + 2.4 * k;
  },
  sleep(t, p) {
    p.chest[0] = 0.025 * S(t * 1.2);
    p.head = [0, 0, 0.18];
    p.armL = [0, 0, -0.25];
    p.armR = [-0.3, 0, 0.35];
    p.eyes = 0;
    p.mouth = 1 + 0.4 * (0.5 + 0.5 * S(t * 1.2));
  },
  celebrate(t, p) {
    const w = t * 7.5;
    p.lift = 0.16 * Math.abs(S(w));
    p.armL = [-0.3, 0, -1.65 - 0.35 * S(w * 2)];
    p.armR = [-0.3, 0, 1.65 + 0.35 * S(w * 2)];
    p.legL[0] = -0.25 * Math.abs(S(w));
    p.legR[0] = -0.25 * Math.abs(S(w));
    p.head[2] = 0.15 * S(w * 0.5);
    p.chest[1] = 0.15 * S(w * 0.5);
    p.eyes = 0.3;
    p.mouth = 2.0;
  },
  wave(t, p) {
    ANIMS.idle(t, p);
    p.armR = [-0.25, 0, 2.3 + 0.35 * S(t * 9)];
    p.head[2] = -0.12;
    p.eyes = 0.35;
    p.mouth = 1.8;
  },
  /** Thai "sawasdee": palms together at the chest, a small bow */
  wai(t, p) {
    const k = Math.min(1, t / 0.6) * (t < 2.4 ? 1 : Math.max(0, 1 - (t - 2.4) / 0.5));
    p.armL = [-1.35 * k, 0, 0.55 * k - 0.08];
    p.armR = [-1.35 * k, 0, -0.55 * k + 0.08];
    p.chest[0] = 0.22 * k;
    p.head[0] = 0.25 * k;
    p.eyes = 1 - 0.65 * k;
  },
  clap(t, p) {
    ANIMS.idle(t, p);
    const c = Math.abs(S(t * 8));
    p.armL = [-1.2, 0, 0.15 + 0.45 * c];
    p.armR = [-1.2, 0, -0.15 - 0.45 * c];
    p.lift = 0.02 * c;
    p.eyes = 0.35;
    p.mouth = 1.8;
  },
  /** arms make a heart over the head */
  heart(t, p) {
    p.armL = [-0.15, 0, -2.55];
    p.armR = [-0.15, 0, 2.55];
    p.chest[2] = 0.08 * S(t * 2.4);
    p.head[2] = 0.12 * S(t * 2.4);
    p.eyes = 0.3;
    p.mouth = 1.6;
  },
  smile(t, p) {
    ANIMS.idle(t, p);
    p.head[2] = 0.18 * S(t * 2.2);
    p.chest[2] = 0.05 * S(t * 2.2);
    p.eyes = 0.25;
    p.mouth = 2.2;
  },
  // ------------------------------------------------------------ daily life (Phase 4)
  /** seated, phone in both hands, thumbs scrolling, a giggle now and then */
  phone(t, p) {
    ANIMS.sit(t, p);
    p.armL = [-1.25, 0, 0.42];
    p.armR = [-1.3 + 0.04 * S(t * 6), 0, -0.4];
    p.head[0] = 0.34;
    p.chest[0] = 0.12;
    const giggle = S(t * 0.5) > 0.9;
    p.mouth = giggle ? 2 : 1.1;
    p.eyes = giggle ? 0.35 : 1;
  },
  phoneStand(t, p) {
    ANIMS.idle(t, p);
    p.armL = [-1.25, 0, 0.42];
    p.armR = [-1.3 + 0.04 * S(t * 6), 0, -0.4];
    p.head[0] = 0.32;
  },
  /** leaning back on the sofa watching, laughing at the funny bits */
  watch(t, p) {
    ANIMS.sit(t, p);
    p.chest[0] = -0.12;
    p.head[0] = -0.06 + 0.02 * S(t * 0.7);
    p.armL = [-0.4, 0, 0.25];
    p.armR = [-0.4, 0, -0.25];
    const laugh = S(t * 0.42) > 0.88;
    if (laugh) { p.chest[0] = -0.05 + 0.05 * S(t * 18); p.mouth = 2.3; p.eyes = 0.3; }
  },
  gaming(t, p) {
    ANIMS.typing(t * 1.6, p);
    p.chest[2] = 0.08 * S(t * 1.3);
    p.head[2] = 0.1 * S(t * 1.3);
    p.mouth = S(t * 0.6) > 0.8 ? 2 : 1.2;
  },
  /** standing at the easel: brush strokes with the right hand, palette in the left */
  paint(t, p) {
    ANIMS.idle(t, p);
    p.armL = [-0.9, 0, 0.5];
    const stroke = S(t * 2.6);
    p.armR = [-1.6 + 0.25 * stroke, 0, -0.25 + 0.2 * S(t * 1.3)];
    p.head[0] = 0.05;
    p.head[1] = 0.12 * S(t * 0.4);
  },
  /** chin on hand, thinking, then a move */
  chess(t, p) {
    ANIMS.sit(t, p);
    p.chest[0] = 0.2;
    p.head[0] = 0.25;
    const c = t % 8;
    if (c < 6) { p.armL = [-1.9, 0, 0.55]; p.armR = [-0.9, 0, -0.2]; p.head[2] = 0.08; }
    else { const k = S(((c - 6) / 2) * Math.PI); p.armR = [-0.9 - 0.7 * k, 0, -0.2]; p.armL = [-0.6, 0, 0.2]; }
  },
  knit(t, p) {
    ANIMS.sit(t, p);
    p.armL = [-1.15 + 0.08 * S(t * 7), 0, 0.42];
    p.armR = [-1.15 + 0.08 * S(t * 7 + Math.PI), 0, -0.42];
    p.head[0] = 0.3;
    p.chest[0] = 0.1;
  },
  /** leaning over the potting table, digging and patting the soil */
  garden(t, p) {
    ANIMS.idle(t, p);
    p.chest[0] = 0.3;
    p.head[0] = 0.25;
    const dig = S(t * 3);
    p.armR = [-1.0 + 0.3 * dig, 0, -0.2];
    p.armL = [-0.9 - 0.15 * dig, 0, 0.25];
  },
  /** stirring the pan */
  cook(t, p) {
    ANIMS.idle(t, p);
    p.chest[0] = 0.12;
    p.head[0] = 0.18;
    p.armR = [-1.2 + 0.12 * S(t * 5), 0.15 * S(t * 5 + 1.5), -0.25];
    p.armL = [-0.95, 0, 0.3];
  },
  /** seated meal: spoon to mouth, chewing */
  eat(t, p) {
    ANIMS.sit(t, p);
    const c = (t % 2.4) / 2.4;
    const bite = c < 0.35 ? Math.min(1, c / 0.15) : c < 0.5 ? 1 - (c - 0.35) / 0.15 : 0;
    p.armL = [-1.0, 0, 0.35];
    p.armR = [-0.9 - 1.0 * bite, 0, -0.2 - 0.3 * bite];
    p.head[0] = 0.12 - 0.12 * bite;
    p.mouth = bite > 0.6 ? 2 : 1 + 0.5 * Math.abs(S(t * 9));
    p.eyes = c > 0.5 && c < 0.8 ? 0.35 : 1;
  },
  /** crouching down to pet an animal */
  petting(t, p) {
    p.lift = -0.14;
    p.legL = [-0.9, 0, 0];
    p.legR = [-0.9, 0, 0];
    p.chest[0] = 0.35;
    p.head[0] = 0.2;
    p.armR = [-1.0 + 0.25 * S(t * 4), 0, -0.1];
    p.armL = [-0.4, 0, 0.15];
    p.eyes = 0.35;
    p.mouth = 1.8;
  },
  /** hand on the tummy, a sad little sway */
  hungry(t, p) {
    ANIMS.idle(t, p);
    p.armL = [-0.75, 0, 0.6];
    p.armR = [-0.7, 0, -0.55];
    p.head[0] = 0.22;
    p.head[2] = 0.1 * S(t * 1.5);
    p.eyes = 0.6;
    p.mouth = 0.7;
  },
};

export const ANIM_NAMES = Object.keys(ANIMS) as AnimName[];

export function samplePose(name: AnimName, t: number, out: Pose = restPose()): Pose {
  const r = restPose();
  Object.assign(out, r);
  out.chest = r.chest; out.head = r.head; out.armL = r.armL; out.armR = r.armR; out.legL = r.legL; out.legR = r.legR;
  ANIMS[name](t, out);
  return out;
}

/** Exponential smoothing of `cur` toward `target` (frame-rate independent). */
export function blendPose(cur: Pose, target: Pose, dt: number, speed = 10): void {
  const k = 1 - Math.exp(-speed * dt);
  const v = (a: V3, b: V3) => { a[0] += (b[0] - a[0]) * k; a[1] += (b[1] - a[1]) * k; a[2] += (b[2] - a[2]) * k; };
  cur.lift += (target.lift - cur.lift) * k;
  v(cur.chest, target.chest); v(cur.head, target.head);
  v(cur.armL, target.armL); v(cur.armR, target.armR);
  v(cur.legL, target.legL); v(cur.legR, target.legR);
  cur.eyes += (target.eyes - cur.eyes) * Math.min(1, k * 1.5);
  cur.mouth += (target.mouth - cur.mouth) * k;
}
