/** Live positions of every character in the scene (for avoidance). Not persisted. */
export const livePositions = new Map<string, { x: number; z: number; floor: number }>();
export const othersOf = (id: string) => {
  const out: { x: number; z: number; floor: number }[] = [];
  for (const [k, v] of livePositions) if (k !== id) out.push(v);
  return out;
};
