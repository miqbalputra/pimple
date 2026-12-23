export interface VerletPoint {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  pinned: boolean;
}

export interface VerletConstraint {
  a: number;
  b: number;
  restLength: number;
  stiffness: number;
}

/**
 * Verlet integration rope for elastic sebum strand simulation.
 * The strand grows from the pimple opening, curls, and is affected by gravity.
 */
export class SebumRope {
  points: VerletPoint[] = [];
  constraints: VerletConstraint[] = [];
  segmentLength: number;
  gravity: number;
  damping: number;
  maxSegments: number;
  broken = false;
  breakIndex = -1;

  constructor(
    originX: number,
    originY: number,
    segmentLength: number,
    maxSegments: number,
    gravity = 0.35,
  ) {
    this.segmentLength = segmentLength;
    this.maxSegments = maxSegments;
    this.gravity = gravity;
    this.damping = 0.96;
    this.points.push({ x: originX, y: originY, oldX: originX, oldY: originY, pinned: true });
  }

  get length(): number {
    if (this.broken && this.breakIndex >= 0) {
      return this.breakIndex * this.segmentLength;
    }
    return (this.points.length - 1) * this.segmentLength;
  }

  get activePoints(): VerletPoint[] {
    if (this.broken && this.breakIndex >= 0) {
      return this.points.slice(0, this.breakIndex + 1);
    }
    return this.points;
  }

  /** Extend the rope by one segment in the given direction. */
  grow(dirX: number, dirY: number, jitter = 0.3): boolean {
    if (this.points.length >= this.maxSegments + 1) return false;
    const last = this.points[this.points.length - 1];
    const angle = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * jitter;
    const nx = last.x + Math.cos(angle) * this.segmentLength;
    const ny = last.y + Math.sin(angle) * this.segmentLength;
    const idx = this.points.length;
    this.points.push({ x: nx, y: ny, oldX: nx, oldY: ny, pinned: false });
    this.constraints.push({
      a: idx - 1,
      b: idx,
      restLength: this.segmentLength,
      stiffness: 0.9,
    });
    return true;
  }

  /** Break the rope at a random point (incomplete extraction). */
  break(): number {
    if (this.broken || this.points.length < 3) return -1;
    const idx = 1 + Math.floor(Math.random() * (this.points.length - 2));
    this.broken = true;
    this.breakIndex = idx;
    return idx;
  }

  /** Simulate one physics step. */
  update(width: number, height: number): void {
    const pts = this.points;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.pinned) continue;
      const vx = (p.x - p.oldX) * this.damping;
      const vy = (p.y - p.oldY) * this.damping;
      p.oldX = p.x;
      p.oldY = p.y;
      p.x += vx;
      p.y += vy + this.gravity;
    }

    // Constraint solving (3 iterations for stability)
    for (let iter = 0; iter < 3; iter++) {
      for (const c of this.constraints) {
        if (this.broken && c.a >= this.breakIndex) continue;
        const p1 = pts[c.a];
        const p2 = pts[c.b];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        const diff = (dist - c.restLength) / dist;
        const ox = dx * diff * 0.5 * c.stiffness;
        const oy = dy * diff * 0.5 * c.stiffness;
        if (!p1.pinned) {
          p1.x += ox;
          p1.y += oy;
        }
        if (!p2.pinned) {
          p2.x -= ox;
          p2.y -= oy;
        }
      }
    }

    // Keep points in bounds
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      p.x = Math.max(4, Math.min(width - 4, p.x));
      p.y = Math.max(4, Math.min(height - 4, p.y));
    }
  }

  /** Get the tip position of the active rope. */
  get tip(): { x: number; y: number } {
    const pts = this.activePoints;
    const p = pts[pts.length - 1];
    return { x: p.x, y: p.y };
  }

  /** Apply a directional pull force (e.g. from player dragging). */
  pull(x: number, y: number, strength: number): void {
    const pts = this.activePoints;
    const tip = pts[pts.length - 1];
    if (!tip || tip.pinned) return;
    tip.x += (x - tip.x) * strength;
    tip.y += (y - tip.y) * strength;
  }
}
