/**
 * Pets (Phase 4): dog, cat, turtle, snake and bird wander around the house, rest in
 * their home (pet bed / tank / cage) at night or when hungry, and react when tapped.
 * Movement is a tiny state machine on the floor grid; every moving part (legs, tail,
 * wings, snake segments) is animated procedurally from pets.glb.
 */
import { Html, useGLTF } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { PETS } from '../config/life';
import type { Vec2 } from '../core/grid';
import * as L from '../core/life';
import { petPositions, useGame } from '../state/store';
import { MODEL_URLS, prepareClone } from './models';
import { angleDelta, type World } from './world';

/** where a resting pet sits inside each home, above the home's origin */
const HOME_Y: Record<string, number> = { pet_bed: 0.07, pet_tank: 0.52, bird_cage: 1.125 };
const JOY_MS = 2600;

type Mode = 'idle' | 'walk' | 'home' | 'rest';

interface PetState {
  floor: number;
  pos: Vec2;
  y: number;
  yaw: number;
  mode: Mode;
  path: Vec2[];
  wait: number;
  t: number;
  hop: number;
}

const isNight = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 7;

function PetModel({ pet, world, index, viewFloor }: { pet: L.Pet; world: World; index: number; viewFloor: number }) {
  const gltf = useGLTF(MODEL_URLS.pets);
  const model = useMemo(() => {
    const src = gltf.scene.getObjectByName(`pet_${pet.species}`);
    const m = src ? prepareClone(src) : new THREE.Group();
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    return m;
  }, [gltf.scene, pet.species]);
  const parts = useMemo(() => {
    const g = (n: string) => model.getObjectByName(n) ?? null;
    const base = (o: THREE.Object3D | null) => (o ? o.rotation.clone() : null);
    const list = ['Head', 'Tail', 'LegFL', 'LegFR', 'LegBL', 'LegBR', 'WingL', 'WingR', 'Seg1', 'Seg2', 'Seg3', 'Seg4', 'Seg5'];
    return Object.fromEntries(list.map(n => { const o = g(n); return [n, { o, r: base(o) }]; })) as Record<string, { o: THREE.Object3D | null; r: THREE.Euler | null }>;
  }, [model]);

  const home = useMemo(() => {
    const p = world.layout.find(x => x.uid === pet.homeUid);
    if (!p) return null;
    return { floor: p.floor, pos: [p.pos[0], p.pos[2]] as Vec2, y: p.pos[1] + (HOME_Y[p.itemId] ?? 0.05), item: p.itemId };
  }, [world, pet.homeUid]);

  const st = useRef<PetState | null>(null);
  if (!st.current) {
    // start next to the home (or somewhere free on the ground floor)
    const floor = home?.floor ?? 0;
    const g = world.floors[floor].grid;
    const from = home ? g.toCell(home.pos[0], home.pos[1]) : g.freeCells()[index * 7] ?? [0, 0];
    const free = g.nearestFree(from[0], from[1]);
    const p = free ? g.cellCenter(free[0], free[1]) : ([0, 0] as Vec2);
    st.current = { floor, pos: [p[0] + index * 0.2, p[1]], y: world.floors[floor].elevation, yaw: Math.PI / 4, mode: 'idle', path: [], wait: 1 + index, t: 0, hop: 0 };
  }
  const root = useRef<THREE.Group>(null);
  const [joyShown, setJoyShown] = useState(false);
  const speed = PETS[pet.species].speed;

  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (useGame.getState().edit) return;
    useGame.getState().playPet(pet.id);
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = st.current!;
    const g = useGame.getState();
    s.t += dt;
    const life = g.save.life;
    const hungry = L.petsHungry(life);
    const joy = g.petJoy && g.petJoy.id === pet.id && Date.now() - g.petJoy.at < JOY_MS;
    if (!!joy !== joyShown) setJoyShown(!!joy);
    const wantsHome = !!home && (isNight() || hungry);
    const grid = world.floors[s.floor]?.grid;
    if (!grid) { s.floor = 0; return; }

    if (joy) {
      // stop and look happy
      s.path = [];
      if (s.mode === 'walk') s.mode = 'idle';
    } else if (wantsHome && s.mode !== 'rest') {
      if (s.mode !== 'home') {
        if (home && home.floor === s.floor) {
          const p = grid.findPath(s.pos, home.pos);
          s.path = p ?? [];
          s.mode = 'home';
        }
      } else if (!s.path.length) {
        s.mode = 'rest';
      }
    } else if (!wantsHome && s.mode === 'rest') {
      // wake up: hop out in front of the home
      const [c, r] = grid.toCell(s.pos[0], s.pos[1]);
      const nf = grid.nearestFree(c, r);
      if (nf) s.pos = grid.cellCenter(nf[0], nf[1]);
      s.y = world.floors[s.floor].elevation;
      s.mode = 'idle'; s.wait = 1;
    } else if (s.mode === 'idle') {
      s.wait -= dt;
      if (s.wait <= 0) {
        // pick a nearby free spot (pets do not use stairs)
        const free = grid.freeCells();
        for (let tries = 0; tries < 8 && free.length; tries++) {
          const cell = free[Math.floor(Math.random() * free.length)];
          const p = grid.cellCenter(cell[0], cell[1]);
          const d = Math.hypot(p[0] - s.pos[0], p[1] - s.pos[1]);
          if (d < 0.5 || d > (pet.species === 'turtle' ? 1.2 : 3)) continue;
          const path = grid.findPath(s.pos, p);
          if (path) { s.path = path; s.mode = 'walk'; break; }
        }
        s.wait = 2 + Math.random() * 5;
      }
    }

    // move along the path
    let moving = false;
    if ((s.mode === 'walk' || s.mode === 'home') && s.path.length) {
      const [tx, tz] = s.path[0];
      const dx = tx - s.pos[0], dz = tz - s.pos[1];
      const d = Math.hypot(dx, dz);
      const v = speed * (s.mode === 'home' ? 1.2 : 1) * dt;
      if (d <= v) { s.pos = [tx, tz]; s.path.shift(); } else { s.pos = [s.pos[0] + (dx / d) * v, s.pos[1] + (dz / d) * v]; }
      if (d > 0.01) s.yaw += angleDelta(s.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-6 * dt));
      moving = true;
      if (!s.path.length && s.mode === 'walk') s.mode = 'idle';
    }
    const elev = world.floors[s.floor].elevation;
    let yTarget = elev;
    let pos = s.pos;
    if (s.mode === 'rest' && home) {
      // settle into the home (inside the tank / onto the perch)
      pos = [home.pos[0] + (index % 2 ? 0.12 : -0.12) * (home.item === 'pet_tank' ? 1 : 0), home.pos[1]];
      yTarget = home.y;
      s.pos = [s.pos[0] + (pos[0] - s.pos[0]) * Math.min(1, dt * 3), s.pos[1] + (pos[1] - s.pos[1]) * Math.min(1, dt * 3)];
      s.yaw += angleDelta(s.yaw, Math.PI / 4) * (1 - Math.exp(-3 * dt));
    }
    s.y += (yTarget - s.y) * Math.min(1, dt * (s.mode === 'rest' ? 3 : 8));
    // bird: little flights while wandering
    const flying = pet.species === 'bird' && moving;
    const jump = joy ? Math.abs(Math.sin(s.t * 9)) * 0.12 : 0;
    const birdLift = flying ? 0.35 + Math.sin(s.t * 3) * 0.05 : 0;
    s.hop = moving && (pet.species === 'dog' || pet.species === 'cat') ? Math.abs(Math.sin(s.t * 12)) * 0.015 : 0;

    const r = root.current;
    if (r) {
      r.position.set(s.pos[0], s.y + jump + birdLift + s.hop, s.pos[1]);
      r.rotation.y = s.yaw;
      r.visible = s.floor <= viewFloor || s.y < (world.floors[viewFloor]?.elevation ?? 0) + 2.4;
    }
    petPositions.set(pet.id, { x: s.pos[0], z: s.pos[1], floor: s.floor });

    // procedural animation
    const t = s.t;
    const sleeping = s.mode === 'rest';
    const legSwing = moving ? Math.sin(t * (pet.species === 'turtle' ? 5 : 13)) * (pet.species === 'turtle' ? 0.35 : 0.6) : 0;
    const set = (n: string, x = 0, y = 0, z = 0) => {
      const p = parts[n];
      if (p?.o && p.r) p.o.rotation.set(p.r.x + x, p.r.y + y, p.r.z + z);
    };
    set('LegFL', legSwing); set('LegBR', legSwing);
    set('LegFR', -legSwing); set('LegBL', -legSwing);
    const wag = joy ? Math.sin(t * 22) * 0.7 : sleeping ? 0 : Math.sin(t * (pet.species === 'dog' ? 9 : 2.5)) * (pet.species === 'dog' ? 0.45 : 0.25);
    set('Tail', 0, 0, wag);
    set('Head', sleeping ? 0.35 : Math.sin(t * 1.3) * 0.08, sleeping ? 0 : Math.sin(t * 0.7) * 0.25, 0);
    const flap = flying || joy ? Math.sin(t * 30) * 0.9 : 0;
    set('WingL', 0, flap, 0); set('WingR', 0, -flap, 0);
    for (let k = 1; k <= 5; k++) set(`Seg${k}`, 0, 0, moving || joy ? Math.sin(t * 4 - k * 0.9) * 0.35 : Math.sin(t * 0.8 - k) * 0.08);
    model.scale.setScalar(sleeping ? 1 : 1 + Math.sin(t * 2) * 0.01);
  });

  const icon = joyShown ? '💖' : null;
  return (
    <group ref={root} name={`pet:${pet.id}`} onClick={tap} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
      <primitive object={model} />
      {/* bigger invisible hit box so small pets are easy to tap */}
      <mesh position={[0, 0.15, 0]} visible={false}>
        <boxGeometry args={[0.5, 0.35, 0.6]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>
      {icon && (
        <Html center position={[0, 0.55, 0]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="bubble" data-testid={`pet-joy-${pet.id}`}>{icon}</div>
        </Html>
      )}
    </group>
  );
}

/** All pets of the house (single-player life feature). */
export function Pets({ world, viewFloor }: { world: World; viewFloor: number }) {
  const pets = useGame(s => s.save.life.pets);
  const lifeSim = useGame(s => s.save.settings.lifeSim);
  if (!lifeSim) return null;
  return (
    <>
      {pets.map((p, i) => <PetModel key={`${p.id}-${p.homeUid ?? ''}`} pet={p} world={world} index={i} viewFloor={viewFloor} />)}
    </>
  );
}
