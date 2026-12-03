import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FURNITURE } from '../config/furniture';
import type { HouseDef, PlacedFurniture } from '../config/houses';
import { useGame } from '../state/store';
import { daylightAt } from './daylight';
import { MODEL_URLS, materialsNamed, prepareClone } from './models';
import { yawOfQ } from './world';

function Furniture({ item, source }: { item: PlacedFurniture; source: THREE.Object3D }) {
  const def = FURNITURE[item.defId];
  const obj = useMemo(() => {
    const src = source.getObjectByName(def.model);
    if (!src) return null;
    const o = prepareClone(src, { cast: def.category !== 'floor', receive: true });
    o.position.set(0, 0, 0);
    return o;
  }, [source, def.model, def.category]);
  if (!obj) return null;
  return (
    <group position={item.pos} rotation={[0, yawOfQ(item.q), 0]} name={`furniture:${item.uid}`}>
      <primitive object={obj} />
    </group>
  );
}

export function Room({ house }: { house: HouseDef }) {
  const room = useGLTF(MODEL_URLS[house.model as keyof typeof MODEL_URLS] ?? MODEL_URLS.room_l1);
  const furn = useGLTF(MODEL_URLS.furniture);
  const layout = useGame(s => s.save.house.layout);
  const shell = useMemo(() => {
    const o = prepareClone(room.scene);
    const glass = o.getObjectByName('WindowGlass');
    glass?.traverse(m => { (m as THREE.Mesh).castShadow = false; (m as THREE.Mesh).receiveShadow = false; });
    // the walls must not shadow the room from the outside sun, only receive
    const walls = o.getObjectByName('Walls');
    walls?.traverse(m => { (m as THREE.Mesh).castShadow = false; });
    return o;
  }, [room.scene]);
  const group = useRef<THREE.Group>(null);
  const live = useRef({ glass: [] as THREE.MeshStandardMaterial[], screens: [] as THREE.MeshStandardMaterial[], bulbs: [] as THREE.MeshStandardMaterial[], hands: { h: [] as THREE.Object3D[], m: [] as THREE.Object3D[] }, t: 0 });

  useFrame((_, dt) => {
    const L = live.current;
    const g = group.current;
    if (!g) return;
    L.t += dt;
    // refresh handles lazily (furniture can be re-created)
    if (L.t < 0.05 || Math.floor(L.t) !== Math.floor(L.t - dt)) {
      L.glass = materialsNamed(shell, 'Glass');
      L.screens = materialsNamed(g, 'Screen');
      L.bulbs = materialsNamed(g, 'Bulb');
      L.hands.h = []; L.hands.m = [];
      g.traverse(o => { if (o.name === 'ClockHour') L.hands.h.push(o); if (o.name === 'ClockMinute') L.hands.m.push(o); });
    }
    const now = new Date();
    const day = daylightAt(now);
    for (const m of L.glass) { m.emissive.copy(day.sky); m.color.copy(day.sky); }
    const timer = useGame.getState().save.timer;
    const working = timer.phase === 'focus' && timer.pausedAt == null && timer.activity === 'typing';
    for (const m of L.screens) m.emissiveIntensity = working ? 0.9 + 0.15 * Math.sin(L.t * 9) * Math.sin(L.t * 2.3) : 0.15;
    for (const m of L.bulbs) m.emissiveIntensity = 0.3 + 2 * Math.max(day.lamp, timer.phase === 'focus' ? 0.7 : 0);
    // real-time wall clock (hands rotate in the clock's local XY plane = around its local Z)
    const minutes = now.getMinutes() + now.getSeconds() / 60;
    const hours = (now.getHours() % 12) + minutes / 60;
    for (const h of L.hands.h) h.rotation.z = -(hours / 12) * Math.PI * 2;
    for (const m of L.hands.m) m.rotation.z = -(minutes / 60) * Math.PI * 2;
  });

  return (
    <group ref={group}>
      <primitive object={shell} />
      {layout.map(item => (FURNITURE[item.defId] ? <Furniture key={item.uid} item={item} source={furn.scene} /> : null))}
    </group>
  );
}
