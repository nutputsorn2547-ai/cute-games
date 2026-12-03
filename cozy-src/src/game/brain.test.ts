import { describe, expect, it } from 'vitest';
import { houseByLevel } from '../config/houses';
import { relocate } from '../core/house';
import { findFreeSpot } from '../core/placement';
import { newSave } from '../core/save/schema';
import { CharacterBrain, type BrainInputs } from './brain';
import { buildWorld } from './world';

const house = houseByLevel(1);
const save = newSave(0, 'p1');
const world = buildWorld(house, save.house.layout);
const ws = () => ({ seat: world.workSeat, bed: world.beds[0] });
const base: BrainInputs = { phase: 'idle', paused: false, activity: 'typing', celebrateAt: 0, command: null, now: 0 };

function run(b: CharacterBrain, inputs: Partial<BrainInputs>, seconds: number) {
  let out = b.update(0, { ...base, ...inputs });
  for (let t = 0; t < seconds; t += 1 / 30) out = b.update(1 / 30, { ...base, ...inputs, now: t * 1000 });
  return out;
}

describe('character brain', () => {
  it('world has a seat and a bed reachable on the grid', () => {
    expect(ws().seat).not.toBeNull();
    expect(ws().bed).toBeTruthy();
    const p = world.floors[0].grid.findPath([1.5, 1.5], ws().seat!.approach);
    expect(p).not.toBeNull();
  });

  it('walks to the desk and types while focusing', () => {
    const b = new CharacterBrain(world, () => 0.3);
    const out = run(b, { phase: 'focus' }, 15);
    expect(out.mode).toBe('seated');
    expect(out.anim).toBe('typing');
    expect(Math.hypot(out.x - ws().seat!.pos[0], out.z - ws().seat!.pos[2])).toBeLessThan(0.05);
  });

  it('reads with a book, sits still when paused', () => {
    const b = new CharacterBrain(world, () => 0.3);
    expect(run(b, { phase: 'focus', activity: 'reading' }, 15)).toMatchObject({ anim: 'reading', prop: 'book' });
    expect(run(b, { phase: 'focus', activity: 'reading', paused: true }, 1)).toMatchObject({ anim: 'sit', mode: 'seated' });
  });

  it('leaves the desk on break', () => {
    const b = new CharacterBrain(world, () => 0.3);
    run(b, { phase: 'focus' }, 15);
    const out = run(b, { phase: 'break' }, 3);
    expect(out.mode).toBe('free');
  });

  it('goes to bed and sleeps on command', () => {
    const b = new CharacterBrain(world, () => 0.3);
    const out = run(b, { command: { cmd: 'sleep', at: 5 } }, 20);
    expect(out).toMatchObject({ mode: 'lying', anim: 'sleep' });
    expect(out.lie).toBeCloseTo(1);
  });

  it('celebrates when a focus completes', () => {
    const b = new CharacterBrain(world, () => 0.3);
    run(b, { phase: 'focus' }, 15);
    const out = run(b, { phase: 'break', celebrateAt: 1 }, 1.5);
    expect(out.anim).toBe('celebrate');
  });
});

describe('shared home presence', () => {
  it('offline members walk to their own bed and sleep; back online they get up slowly', () => {
    const bedUid = world.beds[0].uid;
    const b = new CharacterBrain(world, () => 0.3);
    const off = run(b, { presence: 'offline', bedUid }, 20);
    expect(off).toMatchObject({ mode: 'lying', anim: 'sleep' });
    const waking = run(b, { presence: 'online', bedUid }, 0.6);
    expect(waking.lie).toBeGreaterThan(0.3); // still getting up, no snapping
    const up = run(b, { presence: 'online', bedUid }, 4);
    expect(up.mode).toBe('free');
  });

  it('a member without a bed uses a rest spot instead of sharing a bed', () => {
    const b = new CharacterBrain(world, () => 0.3);
    const out = run(b, { presence: 'offline', bedUid: null, restIndex: 0 }, 20);
    expect(out.mode).toBe('lying');
    const bed = world.beds[0];
    expect(Math.hypot(out.x - bed.pos[0], out.z - bed.pos[2])).toBeGreaterThan(0.5);
  });

  it('waits instead of walking through someone', () => {
    const b = new CharacterBrain(world, () => 0.3, { floor: 0, x: 0.75, z: 1.75 });
    const seat = ws().seat!;
    // someone stands right next to us towards the desk
    const others = [{ x: 0.35, z: 1.6, floor: 0 }];
    const out = run(b, { phase: 'focus', others }, 1);
    expect(Math.hypot(out.x - 0.75, out.z - 1.75)).toBeLessThan(0.3);
    expect(seat).toBeTruthy();
  });

  it('climbs the stairs to reach a bed upstairs in the two-storey house', () => {
    const h3 = houseByLevel(3);
    const r = relocate(houseByLevel(1), houseByLevel(2), save.items, save.house.layout, 'p1', 0);
    const r3 = relocate(houseByLevel(2), h3, r.items, r.layout, 'p1', 1);
    const spot = findFreeSpot(h3, r3.layout, 'up-bed', 'bed', 1, [2.5, -3])!;
    const layout = [...r3.layout.filter(p => p.itemId !== 'bed'), { uid: 'up-bed', itemId: 'bed', floor: 1, pos: spot.pos, q: spot.q, parent: null }];
    const w3 = buildWorld(h3, layout);
    const b = new CharacterBrain(w3, () => 0.3, { floor: 0, x: 1, z: 1.5 });
    const out = run(b, { presence: 'offline', bedUid: 'up-bed' }, 40);
    expect(out.floor).toBe(1);
    expect(out.mode).toBe('lying');
    expect(out.y).toBeGreaterThan(2.9);
  });
});
