export type LiquidPhysics = {
  /** How quickly the blob's mass follows the pointer, in cycles per second. */
  dragFrequency?: number;
  /** Multiplier for how far the surface can stretch. */
  elasticity?: number;
  /** Multiplier for the outward strain required to tear. */
  surfaceTension?: number;
};

/** Advance an underdamped spring analytically so long frames don't destabilize it. */
export function stepSpring(
  position: number, velocity: number, target: number, frequency: number, damping: number, dt: number,
): [position: number, velocity: number] {
  const omega = 2 * Math.PI * frequency;
  const decay = omega * damping;
  const oscillation = omega * Math.sqrt(1 - damping * damping);
  const offset = position - target;
  const envelope = Math.exp(-decay * dt);
  const cosine = Math.cos(oscillation * dt);
  const sine = Math.sin(oscillation * dt);
  const tangent = (velocity + offset * decay) / oscillation;
  const nextOffset = (offset * cosine + tangent * sine) * envelope;
  return [
    target + nextOffset,
    (tangent * cosine - offset * sine) * oscillation * envelope - decay * nextOffset,
  ];
}
