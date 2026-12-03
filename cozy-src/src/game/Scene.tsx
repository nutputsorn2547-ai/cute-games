import { OrbitControls, OrthographicCamera } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { houseByLevel } from '../config/houses';
import { useGame } from '../state/store';
import { Character } from './Character';
import { daylightAt } from './daylight';
import { preloadModels } from './models';
import { Room } from './Room';
import { buildWorld } from './world';

preloadModels();

const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Orthographic "dollhouse" camera that keeps the whole room in frame on any screen. */
function CameraRig() {
  const { size, camera } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const portrait = size.height > size.width * 1.1;
  // a slightly more frontal angle makes the room narrower on screen, which suits phones
  const azimuth = portrait ? 0.62 : Math.PI / 4;
  // on phones the timer card sits on top, so frame the room a little lower
  const TARGET = useMemo(() => new THREE.Vector3(0, portrait ? 1.6 : 0.7, 0), [portrait]);
  const fit = useMemo(() => {
    return portrait
      ? Math.min(size.width / 7.7, size.height / 10)
      : Math.min(size.width / 9.4, size.height / 7.8);
  }, [size.width, size.height, portrait]);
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
      enablePan={false}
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
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const lamp = useRef<THREE.PointLight>(null);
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
    if (lamp.current) lamp.current.intensity = 2.2 * Math.max(d.lamp, focus ? 0.55 : 0);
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
        <orthographicCamera attach="shadow-camera" args={[-5.5, 5.5, 5.5, -5.5, 0.5, 30]} />
      </directionalLight>
      <directionalLight position={[6, 5, 7]} intensity={0.45} color="#ffe9d6" />
      <pointLight ref={lamp} position={[-2.6, 1.25, 0.5]} intensity={0} distance={4.5} decay={1.6} color="#ffcf8a" />
    </>
  );
}

function World() {
  const level = useGame(s => s.save.house.level);
  const layout = useGame(s => s.save.house.layout);
  const house = houseByLevel(level);
  const world = useMemo(() => buildWorld(house, layout), [house, layout]);
  return (
    <>
      <Room house={house} />
      <Character world={world} />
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
      <Lights />
      <Suspense fallback={null}>
        <World />
      </Suspense>
    </Canvas>
  );
}
