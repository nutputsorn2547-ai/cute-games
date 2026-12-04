import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BOTTOM_STYLES, type Appearance } from '../config/character';
import { PROPS, type PropName } from '../config/furniture';
import * as L from '../core/life';
import { isPaused } from '../core/pomodoro';
import { publishSelf, receiver, useOnline } from '../net/online';
import type { Frame } from '../net/stream';
import { netBridge, useGame } from '../state/store';
import { blendPose, restPose, samplePose, type AnimName, type Pose } from './animation/poses';
import { CharacterBrain, type BrainInputs, type BrainOutput, type Prop } from './brain';
import { MODEL_URLS, prepareClone, setMaterialColor } from './models';
import { livePositions, othersOf } from './presence';
import type { World } from './world';

const JOINTS = ['Hips', 'Chest', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR', 'EyeL', 'EyeR', 'Mouth', 'HandR'] as const;
type Joints = Record<(typeof JOINTS)[number], THREE.Object3D>;

const light = (hex: string, k: number) => `#${new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;

/** Show one variant per slot (Hair_*, Eye_*, Acc_*, ...) and recolor by material name. */
export function applyAppearance(root: THREE.Object3D, a: Appearance) {
  const pick: Record<string, string> = {
    Hair_: `Hair_${a.hairStyle}`,
    Top_: `Top_${a.top.style}`,
    Bottom_: `Bottom_${a.bottom.style}`,
    Shoes_: `Shoes_${a.shoes.style}`,
    Eye_: `Eye_${a.eyeStyle}`,
    Brow_: `Brow_${a.browStyle}`,
    Mouth_: `Mouth_${a.mouthStyle}`,
    Acc_: `Acc_${a.accessory.style}`,
  };
  root.traverse(o => {
    for (const [prefix, want] of Object.entries(pick)) {
      if (o.name.startsWith(prefix)) o.visible = o.name === want || o.name.startsWith(`${want}_`);
    }
    if (o.name.startsWith('Lash_')) o.visible = a.gender === 'female';
  });
  const covers = BOTTOM_STYLES.find(b => b.id === a.bottom.style)?.coversLegs ?? true;
  setMaterialColor(root, 'Skin', a.skin);
  setMaterialColor(root, 'Hair', a.hairColor);
  setMaterialColor(root, 'Brow', a.browColor);
  setMaterialColor(root, 'EyeIris', a.eyeColor);
  setMaterialColor(root, 'Top', a.top.color);
  // collar / buttons / pocket: a light tint of the top colour
  setMaterialColor(root, 'TopTrim', light(a.top.color, 0.55));
  setMaterialColor(root, 'Bottom', a.bottom.color);
  setMaterialColor(root, 'LegCover', covers ? a.bottom.color : a.skin);
  setMaterialColor(root, 'Shoes', a.shoes.color);
  setMaterialColor(root, 'Acc', a.accessory.color);
  setMaterialColor(root, 'AccTrim', light(a.accessory.color, 0.7));
  // body shape: slim is a little narrower, the "male" style a touch broader
  const chest = root.getObjectByName('Chest');
  const w = (a.body === 'slim' ? 0.9 : 1) * (a.gender === 'male' ? 1.05 : 1);
  if (chest) chest.scale.set(w, 1, a.body === 'slim' ? 0.92 : 1);
}

function setRot(o: THREE.Object3D, v: [number, number, number]) { o.rotation.set(v[0], v[1], v[2]); }

/** Loads one character instance with its joints and hand props. */
function useRig(appearance: Appearance) {
  const gltf = useGLTF(MODEL_URLS.character);
  const furn = useGLTF(MODEL_URLS.furniture);
  const model = useMemo(() => prepareClone(gltf.scene), [gltf.scene]);
  const joints = useMemo(() => {
    const j = {} as Joints;
    for (const n of JOINTS) {
      const o = model.getObjectByName(n);
      if (!o) throw new Error(`ตัวละครขาดชิ้นส่วน ${n}`);
      j[n] = o;
    }
    return j;
  }, [model]);
  const hipsY = useMemo(() => joints.Hips.position.y, [joints]);
  const props = useMemo(() => {
    const make = (name: string) => {
      const src = furn.scene.getObjectByName(name);
      return src ? prepareClone(src) : new THREE.Group();
    };
    // how each prop sits in the right hand (hand space: -Y down the arm, +Z forward)
    const grip: Record<PropName, { p: [number, number, number]; r: [number, number, number] }> = {
      mug: { p: [-0.02, -0.06, 0.06], r: [0, 0, 0] },
      book: { p: [0.12, -0.02, 0.05], r: [-1.1, 0, 0] },
      phone: { p: [0, -0.07, 0.05], r: [-1.2, 0, 0] },
      brush: { p: [0, -0.07, 0.03], r: [1.9, 0, 0] },
      needles: { p: [0.05, -0.07, 0.07], r: [-0.4, 0, 0] },
      spatula: { p: [0, -0.06, 0.03], r: [2.1, 0, 0] },
      bowl: { p: [0, -0.08, 0.08], r: [0, 0, 0] },
      pad: { p: [0, -0.07, 0.04], r: [-1.3, 0, 0] },
      trowel: { p: [0, -0.06, 0.03], r: [2.2, 0, 0] },
      chess: { p: [0, -0.07, 0.03], r: [0, 0, 0] },
    };
    const out = {} as Record<PropName, THREE.Object3D>;
    for (const k of Object.keys(PROPS) as PropName[]) {
      const o = make(PROPS[k]);
      o.position.set(...grip[k].p);
      o.rotation.set(...grip[k].r);
      o.visible = false;
      joints.HandR.add(o);
      out[k] = o;
    }
    return out;
  }, [furn.scene, joints]);
  useEffect(() => applyAppearance(model, appearance), [model, appearance]);

  const pose = useRef<Pose>(restPose());
  const target = useRef<Pose>(restPose());
  const animT = useRef(0);
  const lastAnim = useRef<AnimName>('idle');
  const blink = useRef({ next: 2, t: -1 });

  /** advance the procedural animation one frame */
  function animate(anim: AnimName, prop: Prop, dt: number) {
    if (anim !== lastAnim.current) { lastAnim.current = anim; animT.current = 0; }
    animT.current += dt;
    samplePose(anim, animT.current, target.current);
    const b = blink.current;
    b.next -= dt;
    if (b.next <= 0) { b.t = 0; b.next = 2 + Math.random() * 4; }
    if (b.t >= 0) { b.t += dt; if (b.t > 0.14) b.t = -1; else target.current.eyes = Math.min(target.current.eyes, 0.08); }
    blendPose(pose.current, target.current, dt, anim === 'walk' ? 14 : 9);
    const p = pose.current;
    joints.Hips.position.y = hipsY + p.lift;
    setRot(joints.Chest, p.chest);
    setRot(joints.Head, p.head);
    setRot(joints.ArmL, p.armL);
    setRot(joints.ArmR, p.armR);
    setRot(joints.LegL, p.legL);
    setRot(joints.LegR, p.legR);
    const eye = Math.max(0.06, p.eyes);
    joints.EyeL.scale.set(1, eye, 1);
    joints.EyeR.scale.set(1, eye, 1);
    joints.Mouth.scale.set(1, p.mouth, 1);
    for (const k in props) props[k as PropName].visible = prop === k;
  }
  return { model, animate };
}

function pickStart(world: World, others: { x: number; z: number; floor: number }[]) {
  const g = world.floors[0].grid;
  const cells = g.freeCells().map(([c, r]) => g.cellCenter(c, r));
  if (!cells.length) return undefined;
  const score = (p: [number, number]) => Math.min(3, ...others.filter(o => o.floor === 0).map(o => Math.hypot(o.x - p[0], o.z - p[1])));
  const best = cells.filter(p => score(p) > 1.2);
  const p = (best.length ? best : cells)[Math.floor(Math.random() * (best.length || cells.length))];
  return { floor: 0, x: p[0], z: p[1] };
}

const E2E = typeof location !== 'undefined' && location.search.includes('e2e');
if (E2E) (window as unknown as { __cozyChars: Record<string, unknown> }).__cozyChars = {};

const STATUS: Partial<Record<AnimName, string>> = {
  sleep: '💤', drinking: '☕', stretching: '🙆', yawn: '🥱', celebrate: '🎉',
  wave: '👋', wai: '🙏', clap: '👏', heart: '💖', smile: '😊',
  phone: '📱', phoneStand: '📱', watch: '🎬', gaming: '🎮', paint: '🎨', chess: '♟️', knit: '🧶',
  garden: '🪴', cook: '🍳', eat: '🍚', petting: '💕', hungry: '😵',
};

/** Soft quilt laid over a sleeping character (child of the body, so it follows the lying pose). */
function Blanket({ on, color }: { on: () => boolean; color: string }) {
  const g = useRef<THREE.Group>(null);
  const k = useRef(0);
  useFrame((_, dt) => {
    k.current += ((on() ? 1 : 0) - k.current) * (1 - Math.exp(-3 * dt));
    const v = k.current;
    if (!g.current) return;
    g.current.visible = v > 0.02;
    // unfolds from the feet up to the chest
    g.current.scale.set(1, Math.max(0.01, v), 1);
  });
  return (
    <group ref={g} visible={false}>
      <mesh position={[0, 0.36, 0.2]} castShadow>
        <boxGeometry args={[0.86, 0.74, 0.16]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      {/* folded top edge */}
      <mesh position={[0, 0.74, 0.23]} castShadow>
        <boxGeometry args={[0.9, 0.12, 0.2]} />
        <meshStandardMaterial color="#fffaf2" roughness={0.9} />
      </mesh>
    </group>
  );
}

export interface CharacterProps {
  id: string;
  world: World;
  appearance: Appearance;
  /** the local player follows the timer + commands; members follow presence */
  player: boolean;
  presence: 'online' | 'offline';
  bedUid: string | null;
  restIndex: number;
  start: { floor: number; x: number; z: number } | null;
  viewFloor: number;
  label?: string;
  onSync?: (id: string, s: { floor: number; pos: [number, number, number]; activity: string }) => void;
  /** online: another real player, driven by their broadcast state (and by the brain while offline) */
  remote?: boolean;
  /** begin asleep in the own bed (offline housemate / the player coming back online) */
  startAsleep?: boolean;
  /** online: the local player's state is broadcast to housemates */
  stream?: boolean;
}

/** A character living in the house, driven by its own brain. */
export function HouseCharacter(props: CharacterProps) {
  const { id, world, appearance, player } = props;
  const { model, animate } = useRig(appearance);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Group>(null);
  // a new arrival never appears on top of someone: start on a free cell away from the others
  const brain = useMemo(() => {
    const b = new CharacterBrain(world, Math.random, props.start ?? pickStart(world, othersOf(id)));
    if (props.startAsleep) b.startAsleep(props.bedUid, props.restIndex);
    return b;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => brain.setWorld(world), [brain, world]);
  useEffect(() => {
    if (import.meta.env.DEV && player) (window as unknown as { __brain: CharacterBrain }).__brain = brain;
    return () => { livePositions.delete(id); };
  }, [brain, id, player]);
  const live = useRef(props);
  live.current = props;
  const [status, setStatus] = useState<AnimName>('idle');
  const [hidden, setHidden] = useState(false);
  const lastSync = useRef(0);
  const streamed = useRef<Frame | null>(null);
  const said = useOnline(s => s.said[id]);
  const [, bump] = useState(0);
  // speech bubble disappears after a while
  useEffect(() => { if (!said) return; const t = setTimeout(() => bump(x => x + 1), 6000); return () => clearTimeout(t); }, [said]);
  const lying = useRef(false);
  const spots = useMemo(() => L.leisureSpots(world.layout), [world]);
  const mood = useRef<{ at: number; v: 'hungry' | 'ok' }>({ at: 0, v: 'ok' });

  useFrame((_, dt) => {
    const g = useGame.getState();
    const P = live.current;
    const timer = g.save.timer;
    let leisure: BrainInputs['leisure'] = null;
    if (player) {
      const life = g.save.life;
      if (life.leisure && L.leisureAvailable(life.leisure, spots)) leisure = life.leisure;
      // nutrition is judged from saved meals: check it now and then, not every frame
      const nowMs = Date.now();
      if (nowMs - mood.current.at > 3000) {
        mood.current = { at: nowMs, v: !netBridge() && g.save.settings.lifeSim && L.nutrition(life).effects.includes('hungry') ? 'hungry' : 'ok' };
      }
    }
    const inputs: BrainInputs = player
      ? { phase: timer.phase, paused: isPaused(timer), activity: timer.activity, celebrateAt: g.celebrateAt, command: g.command, now: Date.now(), bedUid: P.bedUid, restIndex: P.restIndex, others: othersOf(id), leisure, mood: mood.current.v }
      : { phase: 'idle', paused: false, activity: 'reading', celebrateAt: 0, command: null, now: Date.now(), presence: P.presence, bedUid: P.bedUid, restIndex: P.restIndex, others: othersOf(id) };
    let out: BrainOutput;
    const f = P.remote && P.presence === 'online' ? receiver.sample(id, Date.now()) : null;
    if (f) {
      // another player's own state, interpolated
      streamed.current = f;
      out = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, floor: f.floor, lie: f.lie, anim: f.anim, prop: f.prop, mode: f.lie > 0.5 ? 'lying' : f.anim === 'sit' || f.anim === 'typing' || f.anim === 'reading' ? 'seated' : 'free', moving: f.anim === 'walk' };
    } else {
      if (streamed.current) {
        // stream ended (went offline / connection lost): continue from where they were last seen
        const l = streamed.current;
        streamed.current = null;
        brain.placeAt(l.x, l.z, l.floor);
      }
      // online but nothing received yet: stand still (never invent movement for a real player)
      if (P.remote && P.presence === 'online') inputs.hold = true;
      // sub-step so slow devices (or a long frame) keep real-time pace without skipping path corners
      let left = Math.min(dt, 1.5);
      out = brain.update(Math.min(left, 0.1), inputs);
      for (left -= 0.1; left > 0; left -= 0.1) out = brain.update(Math.min(left, 0.1), inputs);
    }
    if (P.stream) publishSelf({ x: out.x, y: out.y, z: out.z, yaw: out.yaw, lie: out.lie, floor: out.floor, anim: out.anim, prop: out.prop });
    lying.current = out.mode === 'lying' && out.anim === 'sleep';
    if (E2E) (window as unknown as { __cozyChars: Record<string, unknown> }).__cozyChars[id] = { x: out.x, y: out.y, z: out.z, lie: out.lie, anim: out.anim, floor: out.floor, streamed: !!f };
    livePositions.set(id, { x: out.x, z: out.z, floor: out.floor });
    const r = root.current, bd = body.current;
    if (!r || !bd) return;
    // upper floors are cut away while looking at a lower floor
    const hide = out.y > (world.floors[P.viewFloor]?.elevation ?? 0) + 2.4;
    if (hide !== hidden) setHidden(hide);
    r.visible = !hide;
    r.position.set(out.x, out.y, out.z);
    bd.rotation.order = 'YXZ';
    bd.rotation.set(-Math.PI / 2 * out.lie, out.yaw, 0);
    if (bubble.current) {
      // above the head whether standing (up) or lying (head points along -Z of the yawed frame)
      const along = 1.25 * out.lie;
      bubble.current.position.set(-Math.sin(out.yaw) * along, 1.75 * (1 - out.lie) + 0.55 * out.lie, -Math.cos(out.yaw) * along);
    }
    if (out.anim !== status) setStatus(out.anim);
    animate(out.anim, out.prop, dt);
    const now = performance.now();
    if (P.onSync && now - lastSync.current > 15000) {
      lastSync.current = now;
      P.onSync(id, { floor: out.floor, pos: [out.x, out.y, out.z], activity: out.mode === 'lying' ? 'sleep' : out.mode === 'seated' ? 'sit' : out.moving ? 'walk' : out.anim });
    }
  });

  const icon = STATUS[status];
  const bubbleText = said && Date.now() - said.at < 6000 ? said.body : null;
  return (
    <group ref={root} name={`character:${id}`}>
      <group ref={body}>
        <primitive object={model} />
        <Blanket on={() => lying.current} color={appearance.top.color} />
      </group>
      <group ref={bubble}>
        {!hidden && (icon || props.label || bubbleText) && (
          <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="flex flex-col items-center gap-0.5">
              {bubbleText && <div className="max-w-44 rounded-2xl bg-card px-2.5 py-1 text-center text-xs text-text shadow" data-testid={`say-${id}`}>{bubbleText}</div>}
              {icon && <div className={`bubble ${status === 'sleep' ? 'bubble-zzz' : ''}`} data-testid={`emote-${id}`} data-anim={status}>{icon}</div>}
              {props.label && <div className="whitespace-nowrap rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-medium text-text shadow">{props.label}</div>}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}

/** Turntable preview used by the Character Creator and the Wardrobe. */
export function PreviewCharacter({ appearance, anim = 'idle' }: { appearance: Appearance; anim?: AnimName }) {
  const { model, animate } = useRig(appearance);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    animate(anim, null, Math.min(dt, 0.1));
  });
  return <group ref={g}><primitive object={model} /></group>;
}
