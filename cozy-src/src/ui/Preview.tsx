import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Appearance } from '../config/character';
import { FURNITURE } from '../config/furniture';
import { PreviewCharacter } from '../game/Character';
import { MODEL_URLS, prepareClone, tintItem } from '../game/models';

function Turntable({ children, speed = 0.5 }: { children: React.ReactNode; speed?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += Math.min(dt, 0.1) * speed; });
  return <group ref={g}>{children}</group>;
}

function PreviewLights() {
  return (
    <>
      <hemisphereLight args={['#fff6ea', '#c99a78', 1.3]} />
      <directionalLight position={[2, 4, 3]} intensity={1.8} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5} color="#ffe9d6" />
    </>
  );
}

/** 3D turntable of the character (Character Creator / Wardrobe). */
export function CharacterPreview({ appearance, className = '' }: { appearance: Appearance; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-secondary ${className}`} data-testid="character-preview">
      <Canvas dpr={[1, 2]} camera={{ position: [0, 1.05, 3.1], fov: 30 }} gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, 0.78, 0)} aria-label="ตัวอย่างตัวละคร 3D">
        <PreviewLights />
        <Suspense fallback={null}>
          <Turntable speed={0.45}><PreviewCharacter appearance={appearance} /></Turntable>
        </Suspense>
      </Canvas>
    </div>
  );
}

function ItemModel({ itemId, color }: { itemId: string; color: string | null }) {
  const furn = useGLTF(MODEL_URLS.furniture);
  const def = FURNITURE[itemId];
  const obj = useMemo(() => {
    const src = furn.scene.getObjectByName(def.model);
    if (!src) return null;
    const o = prepareClone(src);
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    // fit into a ~1.4 m box, centred
    const box = new THREE.Box3().setFromObject(o);
    const size = box.getSize(new THREE.Vector3());
    const k = 1.4 / Math.max(size.x, size.y, size.z, 0.2);
    o.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k);
    o.position.set(-c.x, -box.min.y * k, -c.z);
    return o;
  }, [furn.scene, def]);
  const defaults = useRef(new Map<string, THREE.Color>());
  useEffect(() => { if (obj) tintItem(obj, def.colorable, color, defaults.current); }, [obj, def, color]);
  if (!obj) return null;
  return <primitive object={obj} />;
}

/** 3D turntable of a furniture item (Shop / Inventory). */
export function ItemPreview({ itemId, color = null, className = '' }: { itemId: string; color?: string | null; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-secondary ${className}`} data-testid="item-preview">
      <Canvas dpr={[1, 2]} camera={{ position: [1.9, 1.55, 2.4], fov: 32 }} gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, 0.55, 0)} aria-label="ตัวอย่างสินค้า 3D">
        <PreviewLights />
        <Suspense fallback={null}>
          <Turntable><ItemModel key={itemId} itemId={itemId} color={color} /></Turntable>
        </Suspense>
      </Canvas>
    </div>
  );
}
