import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const base = import.meta.env.BASE_URL;
export const MODEL_URLS = {
  character: `${base}models/character.glb`,
  furniture: `${base}models/furniture.glb`,
  pets: `${base}models/pets.glb`,
  room_l1: `${base}models/room_l1.glb`,
  room_l2: `${base}models/room_l2.glb`,
  house_l3: `${base}models/house_l3.glb`,
} as const;
export type ModelKey = keyof typeof MODEL_URLS;

/** Characters, furniture and the current house; other houses load when moved into. */
export function preloadModels(house: ModelKey = 'room_l1') {
  [MODEL_URLS.character, MODEL_URLS.furniture, MODEL_URLS.pets, MODEL_URLS[house]].forEach(u => useGLTF.preload(u));
}

/** Matte, soft look for every mesh + shadows. Returns a deep clone with its own materials. */
export function prepareClone(src: THREE.Object3D, opts: { cast?: boolean; receive?: boolean } = {}): THREE.Object3D {
  const obj = src.clone(true);
  const cache = new Map<THREE.Material, THREE.Material>();
  obj.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = opts.receive ?? true;
    const fix = (mat: THREE.Material) => {
      let c = cache.get(mat);
      if (!c) {
        c = mat.clone();
        const sm = c as THREE.MeshStandardMaterial;
        if (sm.isMeshStandardMaterial) {
          sm.envMapIntensity = 0.35;
          sm.metalness = Math.min(sm.metalness, 0.1);
        }
        cache.set(mat, c);
      }
      return c;
    };
    m.material = Array.isArray(m.material) ? m.material.map(fix) : fix(m.material);
  });
  return obj;
}

/** All materials with a given name inside an object. */
export function materialsNamed(root: THREE.Object3D, name: string): THREE.MeshStandardMaterial[] {
  const out = new Set<THREE.MeshStandardMaterial>();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (mat.name === name) out.add(mat as THREE.MeshStandardMaterial);
    }
  });
  return [...out];
}

export function setMaterialColor(root: THREE.Object3D, name: string, hex: string) {
  for (const m of materialsNamed(root, name)) m.color.set(hex);
}

/** Tint recolorable materials: the first gets `hex`, the rest a lighter shade of it. */
export function tintItem(root: THREE.Object3D, names: string[] | undefined, hex: string | null, defaults: Map<string, THREE.Color>) {
  if (!names) return;
  names.forEach((n, i) => {
    for (const m of materialsNamed(root, n)) {
      if (!defaults.has(m.uuid)) defaults.set(m.uuid, m.color.clone());
      if (!hex) { m.color.copy(defaults.get(m.uuid)!); continue; }
      const c = new THREE.Color(hex);
      if (i > 0) c.lerp(new THREE.Color('#ffffff'), 0.45);
      m.color.copy(c);
    }
  });
}
