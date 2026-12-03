/** Real local time -> room lighting (sun through the window, sky colour, lamp). */
import * as THREE from 'three';

export interface Daylight {
  sun: number;
  sunColor: THREE.Color;
  sky: THREE.Color;
  ambient: number;
  lamp: number;
  night: number;
}

const KEYS: [number, { sun: number; sunColor: string; sky: string; ambient: number; lamp: number }][] = [
  [0, { sun: 0.25, sunColor: '#8fa6ff', sky: '#26315c', ambient: 0.55, lamp: 1 }],
  [5.5, { sun: 0.3, sunColor: '#9fb0ff', sky: '#3a4478', ambient: 0.6, lamp: 1 }],
  [7, { sun: 1.6, sunColor: '#ffd2a8', sky: '#ffd7b8', ambient: 0.95, lamp: 0.3 }],
  [9, { sun: 2.6, sunColor: '#fff1dc', sky: '#bfe6ff', ambient: 1.1, lamp: 0 }],
  [16, { sun: 2.5, sunColor: '#fff0d8', sky: '#c4e7ff', ambient: 1.1, lamp: 0 }],
  [18, { sun: 1.7, sunColor: '#ffb27a', sky: '#ffb995', ambient: 0.9, lamp: 0.6 }],
  [19.5, { sun: 0.35, sunColor: '#a99cff', sky: '#4a3f7a', ambient: 0.65, lamp: 1 }],
  [24, { sun: 0.25, sunColor: '#8fa6ff', sky: '#26315c', ambient: 0.55, lamp: 1 }],
];

const ca = new THREE.Color(), cb = new THREE.Color();

export function daylightAt(d: Date): Daylight {
  const h = d.getHours() + d.getMinutes() / 60;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const [h0, a] = KEYS[i];
  const [h1, b] = KEYS[i + 1];
  const t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    sun: lerp(a.sun, b.sun),
    sunColor: ca.set(a.sunColor).lerp(cb.set(b.sunColor), t).clone(),
    sky: ca.set(a.sky).lerp(cb.set(b.sky), t).clone(),
    ambient: lerp(a.ambient, b.ambient),
    lamp: lerp(a.lamp, b.lamp),
    night: 1 - Math.min(1, lerp(a.sun, b.sun) / 1.6),
  };
}
