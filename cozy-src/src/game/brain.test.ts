import { describe, expect, it } from 'vitest';
import { houseByLevel } from '../config/houses';
import { CharacterBrain, type BrainInputs } from './brain';
import { buildWorld } from './world';

const house = houseByLevel(1);
const world = buildWorld(house, house.defaultLayout);
const base: BrainInputs = { phase: 'idle', paused: false, activity: 'typing', celebrateAt: 0, command: null, now: 0 };

function run(b: CharacterBrain, inputs: Partial<BrainInputs>, seconds: number) {
  let out = b.update(0, { ...base, ...inputs });
  for (let t = 0; t < seconds; t += 1 / 30) out = b.update(1 / 30, { ...base, ...inputs, now: t * 1000 });
  return out;
}

describe('character brain', () => {
  it('world has a seat and a bed reachable on the grid', () => {
    expect(world.seat).not.toBeNull();
    expect(world.bed).not.toBeNull();
    const p = world.grid.findPath([1.5, 1.5], world.seat!.approach);
    expect(p).not.toBeNull();
  });

  it('walks to the desk and types while focusing', () => {
    const b = new CharacterBrain(world, () => 0.3);
    const out = run(b, { phase: 'focus' }, 15);
    expect(out.mode).toBe('seated');
    expect(out.anim).toBe('typing');
    expect(Math.hypot(out.x - world.seat!.pos[0], out.z - world.seat!.pos[2])).toBeLessThan(0.05);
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
