import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BOTTOM_STYLES, type Appearance } from '../config/character';
import { isPaused } from '../core/pomodoro';
import { useGame } from '../state/store';
import { blendPose, restPose, samplePose, type AnimName, type Pose } from './animation/poses';
import { CharacterBrain, type Prop } from './brain';
import { MODEL_URLS, prepareClone, setMaterialColor } from './models';
import type { World } from './world';

const JOINTS = ['Hips', 'Chest', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR', 'EyeL', 'EyeR', 'Mouth', 'HandR'] as const;
type Joints = Record<(typeof JOINTS)[number], THREE.Object3D>;

/** Show one variant per slot (Hair_*, Top_*, ...) and recolor by material name. */
export function applyAppearance(root: THREE.Object3D, a: Appearance) {
  const pick: Record<string, string> = {
    Hair_: `Hair_${a.hairStyle}`,
    Top_: `Top_${a.top.style}`,
    Bottom_: `Bottom_${a.bottom.style}`,
    Shoes_: `Shoes_${a.shoes.style}`,
  };
  root.traverse(o => {
    for (const [prefix, want] of Object.entries(pick)) {
      if (o.name.startsWith(prefix)) o.visible = o.name === want || o.name.startsWith(`${want}_`);
    }
  });
  const covers = BOTTOM_STYLES.find(b => b.id === a.bottom.style)?.coversLegs ?? true;
  setMaterialColor(root, 'Skin', a.skin);
  setMaterialColor(root, 'Hair', a.hairColor);
  setMaterialColor(root, 'Brow', a.browColor);
  setMaterialColor(root, 'EyeIris', a.eyeColor);
  setMaterialColor(root, 'Top', a.top.color);
  // collar / buttons / pocket: a light tint of the top colour
  setMaterialColor(root, 'TopTrim', `#${new THREE.Color(a.top.color).lerp(new THREE.Color('#ffffff'), 0.55).getHexString()}`);
  setMaterialColor(root, 'Bottom', a.bottom.color);
  setMaterialColor(root, 'LegCover', covers ? a.bottom.color : a.skin);
  setMaterialColor(root, 'Shoes', a.shoes.color);
  // body shape: slim is a little narrower
  const chest = root.getObjectByName('Chest');
  if (chest) chest.scale.set(a.body === 'slim' ? 0.9 : 1, 1, a.body === 'slim' ? 0.92 : 1);
}

function setRot(o: THREE.Object3D, v: [number, number, number]) { o.rotation.set(v[0], v[1], v[2]); }

const STATUS: Partial<Record<AnimName, string>> = { sleep: '💤', drinking: '☕', stretching: '🙆', yawn: '🥱', celebrate: '🎉' };

export function Character({ world }: { world: World }) {
  const gltf = useGLTF(MODEL_URLS.character);
  const furn = useGLTF(MODEL_URLS.furniture);
  const appearance = useGame(s => s.save.character);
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
  const rest = useMemo(() => ({ hipsY: joints.Hips.position.y }), [joints]);
  const props = useMemo(() => {
    const make = (name: string) => {
      const src = furn.scene.getObjectByName(name);
      return src ? prepareClone(src) : new THREE.Group();
    };
    const mug = make('mug');
    mug.position.set(-0.02, -0.06, 0.06);
    const book = make('book');
    book.rotation.set(-1.1, 0, 0);
    book.position.set(0.12, -0.02, 0.05);
    mug.visible = book.visible = false;
    joints.HandR.add(mug, book);
    return { mug, book };
  }, [furn.scene, joints]);

  useEffect(() => applyAppearance(model, appearance), [model, appearance]);

  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Group>(null);
  const brain = useMemo(() => new CharacterBrain(world), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => brain.setWorld(world), [brain, world]);
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __brain: CharacterBrain; __joints: Joints }).__brain = brain; (window as unknown as { __joints: Joints }).__joints = joints; }, [brain, joints]);

  const pose = useRef<Pose>(restPose());
  const target = useRef<Pose>(restPose());
  const animT = useRef(0);
  const lastAnim = useRef<AnimName>('idle');
  const blink = useRef({ next: 2, t: -1 });
  const [status, setStatus] = useState<{ anim: AnimName; prop: Prop }>({ anim: 'idle', prop: null });

  useFrame((_, dt) => {
    const g = useGame.getState();
    const timer = g.save.timer;
    const inputs = {
      phase: timer.phase, paused: isPaused(timer), activity: timer.activity,
      celebrateAt: g.celebrateAt, command: g.command, now: Date.now(),
    };
    // sub-step so slow devices (or a long frame) keep real-time pace without skipping path corners
    let left = Math.min(dt, 1.5);
    let out = brain.update(Math.min(left, 0.1), inputs);
    for (left -= 0.1; left > 0; left -= 0.1) out = brain.update(Math.min(left, 0.1), inputs);
    const r = root.current, bd = body.current;
    if (!r || !bd) return;
    r.position.set(out.x, out.y, out.z);
    bd.rotation.order = 'YXZ';
    bd.rotation.set(-Math.PI / 2 * out.lie, out.yaw, 0);
    if (bubble.current) {
      // above the head whether standing (up) or lying (head points along -Z of the yawed frame)
      const along = 1.25 * out.lie;
      bubble.current.position.set(-Math.sin(out.yaw) * along, 1.75 * (1 - out.lie) + 0.55 * out.lie, -Math.cos(out.yaw) * along);
    }

    if (out.anim !== lastAnim.current) { lastAnim.current = out.anim; animT.current = 0; setStatus({ anim: out.anim, prop: out.prop }); }
    animT.current += dt;
    samplePose(out.anim, animT.current, target.current);
    // blinking (skipped while eyes are meant to be closed)
    const b = blink.current;
    b.next -= dt;
    if (b.next <= 0) { b.t = 0; b.next = 2 + Math.random() * 4; }
    if (b.t >= 0) { b.t += dt; if (b.t > 0.14) b.t = -1; else target.current.eyes = Math.min(target.current.eyes, 0.08); }
    blendPose(pose.current, target.current, dt, out.anim === 'walk' ? 14 : 9);
    const p = pose.current;
    joints.Hips.position.y = rest.hipsY + p.lift;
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
    props.mug.visible = out.prop === 'mug';
    props.book.visible = out.prop === 'book';
  });

  const icon = STATUS[status.anim];
  return (
    <group ref={root}>
      <group ref={body}>
        <primitive object={model} />
      </group>
      <group ref={bubble}>
        {icon && (
          <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className={`bubble ${status.anim === 'sleep' ? 'bubble-zzz' : ''}`}>{icon}</div>
          </Html>
        )}
      </group>
    </group>
  );
}
