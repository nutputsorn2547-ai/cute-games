import { useGLTF } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FURNITURE } from '../config/furniture';
import type { HouseDef } from '../config/houses';
import { modeOf, type Placement } from '../core/placement';
import { useGame } from '../state/store';
import { daylightAt } from './daylight';
import { MODEL_URLS, materialsNamed, prepareClone, tintItem, type ModelKey } from './models';
import { yawOfQ } from './world';

function useItemModel(source: THREE.Object3D, itemId: string, ghost = false) {
  const def = FURNITURE[itemId];
  return useMemo(() => {
    const src = def ? source.getObjectByName(def.model) : null;
    if (!src) return null;
    const o = prepareClone(src, { cast: !ghost && !def.placements.includes('flat'), receive: !ghost });
    o.position.set(0, 0, 0);
    if (ghost) {
      o.traverse(m => {
        const mesh = m as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = new THREE.MeshBasicMaterial({ color: '#7cc48b', transparent: true, opacity: 0.55, depthWrite: false });
        mesh.renderOrder = 10;
      });
    }
    return o;
  }, [source, def, ghost]);
}

function Furniture({ item, source, color, hidden, editing, selected, onPick }: {
  item: Placement; source: THREE.Object3D; color: string | null; hidden: boolean; editing: boolean; selected: boolean;
  onPick: (e: ThreeEvent<PointerEvent>, uid: string) => void;
}) {
  const def = FURNITURE[item.itemId];
  const obj = useItemModel(source, item.itemId);
  const defaults = useRef(new Map<string, THREE.Color>());
  useEffect(() => { if (obj) tintItem(obj, def?.colorable, color, defaults.current); }, [obj, def, color]);
  useEffect(() => {
    if (!obj) return;
    // a soft highlight on the selected item while editing
    obj.traverse(m => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const sm = mat as THREE.MeshStandardMaterial;
        if (!sm.isMeshStandardMaterial || sm.name === 'Screen' || sm.name === 'Bulb' || sm.name === 'Glass' || sm.name === 'Mirror') continue;
        sm.emissive.set(selected ? '#ffd36b' : '#000000');
        sm.emissiveIntensity = selected ? 0.35 : 0;
      }
    });
  }, [obj, selected]);
  if (!obj || !def) return null;
  return (
    <group
      position={item.pos} rotation={[0, yawOfQ(item.q), 0]} name={`furniture:${item.uid}`} visible={!hidden}
      onPointerDown={editing && !hidden ? e => onPick(e, item.uid) : undefined}
    >
      <primitive object={obj} />
    </group>
  );
}

/** Green / red preview of where the dragged item would go. */
function Ghost({ source }: { source: THREE.Object3D }) {
  const ghost = useGame(s => s.edit?.ghost);
  const obj = useItemModel(source, ghost?.cand.itemId ?? '', true);
  useEffect(() => {
    if (!obj || !ghost) return;
    obj.traverse(m => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh) (mesh.material as THREE.MeshBasicMaterial).color.set(ghost.verdict.ok ? '#5fd17a' : '#ff6b7a');
    });
  }, [obj, ghost]);
  if (!ghost || !obj) return null;
  const v = ghost.verdict;
  const def = FURNITURE[ghost.cand.itemId];
  const [w, d] = v.q % 2 === 0 ? def.footprint : [def.footprint[1], def.footprint[0]];
  return (
    <group>
      <group position={v.pos} rotation={[0, yawOfQ(v.q), 0]}><primitive object={obj} /></group>
      {v.mode !== 'wall' && (
        <mesh position={[v.pos[0], v.pos[1] + 0.02, v.pos[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={v.ok ? '#5fd17a' : '#ff6b7a'} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/** Pointer drag on the floor / wall planes while editing (mouse and touch). */
function useDrag(house: HouseDef) {
  const { camera, gl, controls } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const drag = useRef<{ uid: string; offset: [number, number]; plane: THREE.Plane; moved: boolean; start: [number, number] } | null>(null);

  function hit(clientX: number, clientY: number, plane: THREE.Plane): THREE.Vector3 | null {
    const r = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }

  function candidateAt(uid: string, clientX: number, clientY: number) {
    const g = useGame.getState();
    const e = g.edit;
    const p = e?.draft.find(x => x.uid === uid);
    const d = drag.current;
    if (!e || !p || !d) return null;
    const def = FURNITURE[p.itemId];
    const f = house.floors[p.floor];
    const q = e.ghost?.cand.uid === uid ? e.ghost.cand.q : p.q;
    if (def.placements.includes('wall')) {
      // pick whichever wall the pointer is over
      const back = hit(clientX, clientY, new THREE.Plane(new THREE.Vector3(0, 0, 1), -f.bounds.minZ));
      const left = hit(clientX, clientY, new THREE.Plane(new THREE.Vector3(1, 0, 0), -f.bounds.minX));
      const onBack = back && back.x >= f.bounds.minX && back.x <= f.bounds.maxX;
      if (onBack && back) return { uid, itemId: p.itemId, floor: p.floor, x: back.x, y: back.y, z: f.bounds.minZ, q: 0 };
      if (left) return { uid, itemId: p.itemId, floor: p.floor, x: f.bounds.minX, y: left.y, z: left.z, q: 1 };
      return null;
    }
    const pt = hit(clientX, clientY, d.plane);
    if (!pt) return null;
    return { uid, itemId: p.itemId, floor: p.floor, x: pt.x + d.offset[0], y: pt.y, z: pt.z + d.offset[1], q };
  }

  useEffect(() => {
    const el = gl.domElement;
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (Math.hypot(ev.clientX - d.start[0], ev.clientY - d.start[1]) > 4) d.moved = true;
      if (!d.moved) return;
      const c = candidateAt(d.uid, ev.clientX, ev.clientY);
      if (c) useGame.getState().editGhost(c);
    };
    const up = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (controls) (controls as unknown as { enabled: boolean }).enabled = true;
      if (d.moved) useGame.getState().editCommitGhost();
    };
    el.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  return (e: ThreeEvent<PointerEvent>, uid: string) => {
    e.stopPropagation();
    const g = useGame.getState();
    const p = g.edit?.draft.find(x => x.uid === uid);
    if (!p) return;
    g.editSelect(uid);
    // drag on the plane at the item's height, keeping the grab offset so it doesn't jump
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -p.pos[1]);
    const pt = hit(e.nativeEvent.clientX, e.nativeEvent.clientY, plane);
    drag.current = { uid, plane, moved: false, start: [e.nativeEvent.clientX, e.nativeEvent.clientY], offset: pt ? [p.pos[0] - pt.x, p.pos[2] - pt.z] : [0, 0] };
    if (controls) (controls as unknown as { enabled: boolean }).enabled = false;
  };
}

export function Room({ house }: { house: HouseDef }) {
  const room = useGLTF(MODEL_URLS[house.model as ModelKey] ?? MODEL_URLS.room_l1);
  const furn = useGLTF(MODEL_URLS.furniture);
  const saved = useGame(s => s.save.house.layout);
  const items = useGame(s => s.save.items);
  const edit = useGame(s => s.edit);
  const viewFloor = useGame(s => s.viewFloor);
  const layout = edit ? edit.draft : saved;
  const colors = useMemo(() => {
    const c: Record<string, string | null> = {};
    for (const i of items) c[i.uid] = i.color;
    return edit ? { ...c, ...edit.colors } : c;
  }, [items, edit]);
  const shell = useMemo(() => {
    const o = prepareClone(room.scene);
    o.traverse(m => {
      // glass never shadows; walls must not shadow the room from the outside sun, only receive
      if (m.name.includes('WindowGlass')) m.traverse(x => { (x as THREE.Mesh).castShadow = false; (x as THREE.Mesh).receiveShadow = false; });
      if (m.name.includes('_Walls')) m.traverse(x => { (x as THREE.Mesh).castShadow = false; });
    });
    return o;
  }, [room.scene]);
  // cut-away: hide floors above the one being looked at
  useEffect(() => {
    shell.children.forEach(c => {
      const m = /^F(\d+)_/.exec(c.name);
      c.visible = !m || Number(m[1]) <= viewFloor;
    });
  }, [shell, viewFloor]);
  const onPick = useDrag(house);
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
      {layout.map(item => (FURNITURE[item.itemId] ? (
        <Furniture
          key={item.uid} item={item} source={furn.scene} color={colors[item.uid] ?? null}
          hidden={item.floor > viewFloor} editing={!!edit} selected={edit?.selected === item.uid} onPick={onPick}
        />
      ) : null))}
      {edit && <Ghost source={furn.scene} />}
      {edit && <EditFloorCatcher house={house} />}
    </group>
  );
}

/** Tapping empty floor while editing clears the selection. */
function EditFloorCatcher({ house }: { house: HouseDef }) {
  const viewFloor = useGame(s => s.viewFloor);
  const f = house.floors[viewFloor];
  const b = f.bounds;
  return (
    <mesh
      position={[(b.minX + b.maxX) / 2, f.elevation + 0.003, (b.minZ + b.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}
      onPointerDown={e => { e.stopPropagation(); useGame.getState().editSelect(null); }}
    >
      <planeGeometry args={[b.maxX - b.minX, b.maxZ - b.minZ]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** Where lamps are, so the scene can light them (first lamp on each floor). */
export function lampSpots(layout: Placement[]) {
  return layout.filter(p => (p.itemId === 'lamp_desk' || p.itemId === 'floor_lamp') && modeOf(p) !== 'wall')
    .map(p => ({ floor: p.floor, pos: [p.pos[0], p.pos[1] + (p.itemId === 'floor_lamp' ? 1.35 : 0.45), p.pos[2]] as [number, number, number] }));
}
