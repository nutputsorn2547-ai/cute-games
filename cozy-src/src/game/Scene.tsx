import { OrbitControls, OrthographicCamera } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { houseByLevel } from '../config/houses';
import { rpc } from '../net/client';
import { useOnline } from '../net/online';
import { petPositions, useGame } from '../state/store';
import { HouseCharacter } from './Character';
import { daylightAt } from './daylight';
import { Pets } from './Pets';
import { preloadModels, type ModelKey } from './models';
import { lampSpots, Room } from './Room';
import { buildWorld } from './world';

preloadModels(houseByLevel(useGame.getState().save.house.level).model as ModelKey);

const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Orthographic "dollhouse" camera that keeps the whole room in frame on any screen. */
/** Test probe (only with ?e2e in the URL): world -> screen point, so browser tests can drag real items. */
function E2EProbe() {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    if (!location.search.includes('e2e')) return;
    const w = window as unknown as {
      __cozyProject?: (x: number, y: number, z: number) => [number, number]; __cozyGame?: typeof useGame.getState;
      __cozyCount?: (name: string) => number; __cozyNet?: { rpc: typeof rpc; state: typeof useOnline.getState };
      __cozyPets?: () => Record<string, { x: number; z: number; floor: number }>;
    };
    w.__cozyPets = () => Object.fromEntries(petPositions);
    w.__cozyGame = useGame.getState;
    w.__cozyCount = name => scene.getObjectsByProperty('name', name).length;
    w.__cozyNet = { rpc, state: useOnline.getState };
    w.__cozyProject = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    };
    return () => { delete w.__cozyProject; delete w.__cozyGame; delete w.__cozyCount; delete w.__cozyNet; delete w.__cozyPets; };
  }, [camera, gl, scene]);
  return null;
}

function CameraRig() {
  const { size, camera } = useThree();
  const level = useGame(s => s.save.house.level);
  const viewFloor = useGame(s => s.viewFloor);
  const editing = useGame(s => !!s.edit);
  const house = houseByLevel(level);
  const fl = house.floors[Math.min(viewFloor, house.floors.length - 1)];
  const b = fl.bounds;
  // bigger houses need a wider shot (the L1 numbers were tuned for a 6 m room)
  const scale = Math.max((b.maxX - b.minX) / 6, (b.maxZ - b.minZ) / 6);
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const portrait = size.height > size.width * 1.1;
  // a slightly more frontal angle makes the room narrower on screen, which suits phones
  const azimuth = portrait ? 0.62 : Math.PI / 4;
  // on phones the timer card sits on top, so frame the room a little lower
  // while editing on a phone the toolbar sits at the bottom, so lift the room above it
  const lift = portrait ? (editing ? -0.9 : 1.6) : 0.7;
  const TARGET = useMemo(() => new THREE.Vector3(cx, fl.elevation + lift * Math.min(scale, 1.2), cz), [lift, cx, cz, fl.elevation, scale]);
  const fit = useMemo(() => {
    return (portrait
      ? Math.min(size.width / 7.7, size.height / 10)
      : Math.min(size.width / 9.4, size.height / 7.8)) / scale;
  }, [size.width, size.height, portrait, scale]);
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    const polar = 0.98, r = 22;
    cam.position.set(
      TARGET.x + r * Math.sin(polar) * Math.sin(azimuth),
      TARGET.y + r * Math.cos(polar),
      TARGET.z + r * Math.sin(polar) * Math.cos(azimuth),
    );
    cam.zoom = fit;
    cam.lookAt(TARGET);
    cam.updateProjectionMatrix();
    controls.current?.update();
  }, [fit, camera, azimuth, TARGET]);
  return (
    <OrbitControls
      ref={controls}
      target={TARGET}
      makeDefault
      enablePan={false}
      enableRotate={!editing}
      enableDamping
      dampingFactor={0.12}
      minAzimuthAngle={Math.PI / 4 - 0.7}
      maxAzimuthAngle={Math.PI / 4 + 0.7}
      minPolarAngle={0.75}
      maxPolarAngle={1.2}
      minZoom={fit * 0.8}
      maxZoom={fit * 2.6}
      rotateSpeed={0.6}
    />
  );
}

function Lights() {
  const layout = useGame(s => s.save.house.layout);
  const viewFloor = useGame(s => s.viewFloor);
  const level = useGame(s => s.save.house.level);
  const lamps = useMemo(() => lampSpots(layout).filter(l => l.floor <= viewFloor).slice(0, 2), [layout, viewFloor]);
  const lampRefs = useRef<(THREE.PointLight | null)[]>([]);
  const half = level >= 3 ? 7.5 : level === 2 ? 6.5 : 5.5;
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const { scene, gl } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;
    return () => { env.dispose(); pm.dispose(); scene.environment = null; };
  }, [scene, gl]);
  const acc = useRef(10);
  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current < 1) return; // lighting follows the clock, once a second is plenty
    acc.current = 0;
    const d = daylightAt(new Date());
    const focus = useGame.getState().save.timer.phase === 'focus';
    if (sun.current) { sun.current.intensity = d.sun * 1.25; sun.current.color.copy(d.sunColor); }
    if (hemi.current) hemi.current.intensity = d.ambient * 0.7;
    for (const l of lampRefs.current) if (l) l.intensity = 2.2 * Math.max(d.lamp, focus ? 0.55 : 0);
  });
  const shadowSize = isMobile ? 1024 : 2048;
  return (
    <>
      <hemisphereLight ref={hemi} args={['#fff6ea', '#c99a78', 0.8]} />
      <directionalLight
        ref={sun}
        position={[-7, 8, 3.5]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={4}
      >
        <orthographicCamera key={half} attach="shadow-camera" args={[-half, half, half, -half, 0.5, 40]} />
      </directionalLight>
      <directionalLight position={[6, 5, 7]} intensity={0.45} color="#ffe9d6" />
      {lamps.map((l, i) => (
        <pointLight key={i} ref={el => { lampRefs.current[i] = el; }} position={l.pos} intensity={0} distance={4.5} decay={1.6} color="#ffcf8a" />
      ))}
    </>
  );
}

function World() {
  const level = useGame(s => s.save.house.level);
  const saved = useGame(s => s.save.house.layout);
  const draft = useGame(s => s.edit?.draft);
  const members = useGame(s => s.save.house.members);
  const playerId = useGame(s => s.save.player.id);
  const me = useGame(s => s.save.character);
  const viewFloor = useGame(s => s.viewFloor);
  const online = useOnline(s => s.mode === 'online');
  const wake = useOnline(s => s.wakeInBed);
  const house = houseByLevel(level);
  // characters react to furniture being moved live while editing
  const layout = draft ?? saved;
  const world = useMemo(() => buildWorld(house, layout), [house, layout]);
  const sync = useMemo(() => (id: string, st: { floor: number; pos: [number, number, number]; activity: string }) => {
    useGame.setState(g => ({ save: { ...g.save, house: { ...g.save.house, members: g.save.house.members.map(m => (m.userId === id ? { ...m, ...st, lastActiveAt: m.presence === 'online' ? Date.now() : m.lastActiveAt } : m)) } } }));
  }, []);
  return (
    <>
      <Room house={house} />
      {!online && <Pets world={world} viewFloor={viewFloor} />}
      {members.map((m, i) => (
        <HouseCharacter
          key={`${m.userId}-${level}-${online ? 'on' : 'off'}`}
          id={m.userId}
          world={world}
          appearance={m.userId === playerId ? me : m.appearance ?? me}
          player={m.userId === playerId}
          presence={m.userId === playerId ? 'online' : m.presence}
          bedUid={m.bedUid}
          restIndex={i}
          start={m.pos ? { floor: m.floor, x: m.pos[0], z: m.pos[2] } : null}
          viewFloor={viewFloor}
          label={m.userId === playerId ? undefined : `${m.name}${m.presence === 'offline' ? ' · ออฟไลน์' : ''}`}
          onSync={online ? undefined : sync}
          remote={online && m.userId !== playerId}
          stream={online && m.userId === playerId}
          startAsleep={online && (m.userId === playerId ? wake : m.presence === 'offline')}
        />
      ))}
    </>
  );
}

export default function Scene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, isMobile ? 1.75 : 2]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.0;
      }}
      aria-label="ห้องของตัวละคร (3D)"
    >
      <OrthographicCamera makeDefault position={[12, 10.5, 12]} near={0.1} far={200} zoom={60} />
      <CameraRig />
      <E2EProbe />
      <Lights />
      <Suspense fallback={null}>
        <World />
      </Suspense>
    </Canvas>
  );
}
