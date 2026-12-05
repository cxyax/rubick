type Span = { min: number; max: number };
type Axis = { position: number; velocity: number; target: number };
export const EDGE_TRAVEL = 14;
const REBOUND = 0.28;
const FREQUENCY = 19;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function dragPosition(value: number, range: Span, elastic: boolean) {
  const edge = clamp(value, range.min, range.max);
  return elastic ? edge + EDGE_TRAVEL * Math.tanh((value - edge) / 45) : edge;
}

export function releaseAxis(position: number, velocity: number, range: Span): Axis {
  const speed = clamp(velocity, -1800, 1800);
  return { position, velocity: speed, target: clamp(position + speed * 0.105, range.min, range.max) };
}

export function stepAxis(axis: Axis, range: Span, seconds: number): Axis {
  const { position, velocity, target } = axis;
  const offset = position - target;
  const slope = velocity + FREQUENCY * offset;
  const decay = Math.exp(-FREQUENCY * seconds);
  // Exact solution of one spring step with damping ratio ζ = 1.
  const next = target + (offset + slope * seconds) * decay;
  const speed = (velocity - FREQUENCY * slope * seconds) * decay;
  // Collision response is separate from the critically damped spring; it does not
  // oscillate on its own. Only a hit changes the direction of the velocity.
  if (position >= range.min && next < range.min) {
    return { position: range.min, target: range.min, velocity: Math.max(0, -speed * REBOUND) };
  }
  if (position <= range.max && next > range.max) {
    return { position: range.max, target: range.max, velocity: Math.min(0, -speed * REBOUND) };
  }
  const bounded = clamp(next, range.min - EDGE_TRAVEL, range.max + EDGE_TRAVEL);
  return { position: bounded, target, velocity: bounded === next ? speed : -speed * REBOUND };
}
