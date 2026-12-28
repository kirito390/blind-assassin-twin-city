/**
 * OBB collision & spatial-hash physics world.
 * Boxes are oriented around Y. Vertical support uses groundHeightAt so stairs,
 * bridges (walkable on deck AND under arches) and multi-story platforms work with pure math.
 */
export interface OBB {
  id: number;
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  y0: number;
  y1: number;
  yaw: number;
  cos: number;
  sin: number;
  climbable: boolean;
  kind: "solid" | "wall" | "platform" | "prop" | "parapet" | "ghostPhase" | "phaseOnly";
  phaseMask: number; // bitmask: bit 0 = world 0 (Earth), bit 1 = world 1 (Zycron); default 3 (both)
  surface: string; // stone / wood / sand / carpet / metal
  blocksSight: boolean;
  tag?: string;
}

export interface ClimbHit {
  box: OBB;
  nx: number; // outward normal of face (pointing toward player)
  nz: number;
  px: number; // point on face
  pz: number;
  dist: number;
  topY: number;
}

export class PhysicsWorld {
  boxes: OBB[] = [];
  private grid = new Map<number, OBB[]>();
  private cell = 16;
  private scratch: OBB[] = [];
  private scratchStamp = new Int32Array(0);
  private stampCounter = 1;
  terrainY: (x: number, z: number) => number = () => 0;

  addBox(opts: {
    x: number; z: number; w: number; d: number; y0: number; y1: number;
    yaw?: number; climbable?: boolean; kind?: OBB["kind"]; surface?: string; blocksSight?: boolean; phaseMask?: number; tag?: string;
  }): OBB {
    const b: OBB = {
      id: this.boxes.length,
      cx: opts.x, cz: opts.z, hw: opts.w * 0.5, hd: opts.d * 0.5,
      y0: opts.y0, y1: opts.y1,
      yaw: opts.yaw || 0, cos: Math.cos(opts.yaw || 0), sin: Math.sin(opts.yaw || 0),
      climbable: opts.climbable ?? true,
      kind: opts.kind || "solid",
      phaseMask: opts.phaseMask ?? 3,
      surface: opts.surface || "stone",
      blocksSight: opts.blocksSight ?? (opts.kind !== "parapet"),
      tag: opts.tag,
    };
    this.boxes.push(b);
    if (this.scratchStamp.length < this.boxes.length) {
      const next = new Int32Array(Math.max(64, this.boxes.length * 2));
      next.set(this.scratchStamp);
      this.scratchStamp = next;
    }
    const r = Math.hypot(b.hw, b.hd) + 0.5;
    const gx0 = Math.floor((b.cx - r) / this.cell), gx1 = Math.floor((b.cx + r) / this.cell);
    const gz0 = Math.floor((b.cz - r) / this.cell), gz1 = Math.floor((b.cz + r) / this.cell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = (gx + 512) * 2048 + (gz + 512);
        let list = this.grid.get(key);
        if (!list) { list = []; this.grid.set(key, list); }
        list.push(b);
      }
    }
    return b;
  }

  private gather(x: number, z: number, r: number): OBB[] {
    const out = this.scratch;
    out.length = 0;
    this.stampCounter++;
    const stamp = this.stampCounter;
    const stamps = this.scratchStamp;
    const gx0 = Math.floor((x - r) / this.cell), gx1 = Math.floor((x + r) / this.cell);
    const gz0 = Math.floor((z - r) / this.cell), gz1 = Math.floor((z + r) / this.cell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = this.grid.get((gx + 512) * 2048 + (gz + 512));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (stamps[b.id] === stamp) continue;
          stamps[b.id] = stamp;
          out.push(b);
        }
      }
    }
    return out;
  }

  /** Local coords of world point relative to OBB center. */
  static toLocal(b: OBB, x: number, z: number): [number, number] {
    const dx = x - b.cx, dz = z - b.cz;
    return [dx * b.cos + dz * b.sin, -dx * b.sin + dz * b.cos];
  }

  static fromLocalDir(b: OBB, lx: number, lz: number): [number, number] {
    return [lx * b.cos - lz * b.sin, lx * b.sin + lz * b.cos];
  }

  /** Highest walkable surface at (x,z) not higher than refY + stepUp. */
  groundHeightAt(x: number, z: number, refY: number, stepUp = 0.75, phaseMask = 3): number {
    let best = this.terrainY(x, z);
    const limit = refY + stepUp;
    if (best > limit) best = -999; // avoid snapping up onto tall mountains from valley
    const near = this.gather(x, z, 0.6);
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask)) continue;
      if (b.y1 > limit || b.y1 < best) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos + dz * b.sin;
      const lz = -dx * b.sin + dz * b.cos;
      if (Math.abs(lx) <= b.hw + 0.08 && Math.abs(lz) <= b.hd + 0.08) best = b.y1;
    }
    if (best < -900) {
      // fallback: allow terrain regardless
      best = this.terrainY(x, z);
      for (let i = 0; i < near.length; i++) {
        const b = near[i];
        if (!(b.phaseMask & phaseMask)) continue;
        if (b.y1 > refY + 2.2) continue;
        const dx = x - b.cx, dz = z - b.cz;
        const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos;
        if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd && b.y1 > best) best = b.y1;
      }
    }
    return best;
  }

  /** Highest walkable surface strictly below footY (used to measure real drop height for leaps & fall damage). */
  dropHeightAt(x: number, z: number, footY: number, phaseMask = 3): number {
    let best = this.terrainY(x, z);
    if (best > footY - 0.6) best = -999;
    const near = this.gather(x, z, 0.3);
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask) || b.y1 > footY - 0.6 || b.y1 <= best) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos + dz * b.sin;
      const lz = -dx * b.sin + dz * b.cos;
      if (Math.abs(lx) <= b.hw + 0.05 && Math.abs(lz) <= b.hd + 0.05) best = b.y1;
    }
    return best < -900 ? this.terrainY(x, z) : best;
  }

  /** Ceiling height directly above given footY (for head bump & mantle clearance). */
  ceilingAbove(x: number, z: number, footY: number, height: number, phaseMask = 3): number {
    let minY = footY + 500;
    const near = this.gather(x, z, 0.6);
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask)) continue;
      if (b.y0 < footY + height * 0.65) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos;
      if (Math.abs(lx) <= b.hw + 0.2 && Math.abs(lz) <= b.hd + 0.2 && b.y0 < minY) minY = b.y0;
    }
    return minY;
  }

  /** Circle-vs-OBB horizontal push-out in vertical slice; returns corrected position (in-place on out). */
  resolveCircle(x: number, z: number, radius: number, footY: number, height: number, out: { x: number; z: number }, phaseMask = 3, stepUp = 0.74): void {
    out.x = x;
    out.z = z;
    const near = this.gather(x, z, radius + 1.5);
    const low = footY + stepUp;
    const high = footY + height;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < near.length; i++) {
        const b = near[i];
        if (!(b.phaseMask & phaseMask)) continue;
        if (b.y1 <= low || b.y0 >= high) continue;
        // skip pushing if standing solidly on this box top
        if (Math.abs(footY - b.y1) < 0.05) continue;
        const dx = out.x - b.cx, dz = out.z - b.cz;
        const lx = dx * b.cos + dz * b.sin;
        const lz = -dx * b.sin + dz * b.cos;
        const cx = Math.max(-b.hw, Math.min(b.hw, lx));
        const cz = Math.max(-b.hd, Math.min(b.hd, lz));
        let ox = lx - cx, oz = lz - cz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          ox = (ox / d) * push; oz = (oz / d) * push;
        } else {
          // center inside box: push along shallowest axis
          const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz);
          if (px < pz) { ox = (lx >= 0 ? 1 : -1) * (px + radius); oz = 0; }
          else { ox = 0; oz = (lz >= 0 ? 1 : -1) * (pz + radius); }
        }
        out.x += ox * b.cos - oz * b.sin;
        out.z += ox * b.sin + oz * b.cos;
      }
    }
  }

  /** True if a capsule of given radius/height at (x,footY,z) collides with any solid geometry. */
  isBlocked(x: number, footY: number, z: number, radius = 0.4, height = 1.7, phaseMask = 3): boolean {
    if (footY < this.terrainY(x, z) - 0.35) return true;
    const near = this.gather(x, z, radius + 0.5);
    const low = footY + 0.45;
    const high = footY + height;
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask)) continue;
      if (b.y1 <= low || b.y0 >= high) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos;
      const cx = Math.max(-b.hw, Math.min(b.hw, lx));
      const cz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ox = lx - cx, oz = lz - cz;
      if (ox * ox + oz * oz < radius * radius) return true;
    }
    return false;
  }

  /** Smooth camera obstruction check: ignores small props/parapets and never jumps into player head. */
  cameraBlocked(x: number, y: number, z: number, radius = 0.24, phaseMask = 3): boolean {
    if (y < this.terrainY(x, z) + radius * 0.8) return true;
    const near = this.gather(x, z, radius + 1.5);
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask)) continue;
      if (b.kind === "parapet" || b.kind === "prop") continue;
      if (b.y1 <= y - radius || b.y0 >= y + radius) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos + dz * b.sin, lz = -dx * b.sin + dz * b.cos;
      const cx = Math.max(-b.hw, Math.min(b.hw, lx));
      const cz = Math.max(-b.hd, Math.min(b.hd, lz));
      const ox = lx - cx, oz = lz - cz;
      if (ox * ox + oz * oz < radius * radius) return true;
    }
    return false;
  }

  /** Find nearest climbable wall ahead within maxDist. */
  findClimbWall(x: number, y: number, z: number, dirX: number, dirZ: number, maxDist: number, phaseMask = 3, minTopAbove = 1.3): ClimbHit | null {
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-5) return null;
    const dx = dirX / len, dz = dirZ / len;
    const near = this.gather(x + dx * maxDist * 0.5, z + dz * maxDist * 0.5, maxDist + 1.5);
    let bestT = maxDist + 1;
    let hit: ClimbHit | null = null;
    const px = x, pz = z, py = y + 1.1;
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask) || !b.climbable) continue;
      if (b.y1 < y + minTopAbove || b.y0 > y + 2.1) continue;
      if (b.y0 > py && b.y0 - py > 0.6) continue;
      // test 4 faces as 2D segments in world space
      const cornersLocal = [
        [-b.hw, -b.hd], [b.hw, -b.hd], [b.hw, b.hd], [-b.hw, b.hd],
      ];
      const cornersW = cornersLocal.map(([lx, lz]) => {
        const [wx, wz] = PhysicsWorld.fromLocalDir(b, lx, lz);
        return [b.cx + wx, b.cz + wz];
      });
      for (let f = 0; f < 4; f++) {
        const a = cornersW[f], c = cornersW[(f + 1) % 4];
        const t = segIntersect2D(px, pz, dx, dz, bestT, a[0], a[1], c[0], c[1]);
        if (t === null || t < 0 || t >= bestT) continue;
        // outward normal of face in local space (faces ordered bottom, right, top, left)
        const localNormals = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        const [nlx, nlz] = localNormals[f];
        const [nx, nz] = PhysicsWorld.fromLocalDir(b, nlx, nlz);
        // ensure normal points toward ray origin
        const flip = nx * dx + nz * dz > 0 ? -1 : 1;
        bestT = t;
        hit = {
          box: b,
          nx: nx * flip, nz: nz * flip,
          px: px + dx * t, pz: pz + dz * t,
          dist: t, topY: b.y1,
        };
      }
    }
    return hit;
  }

  /** Find low vaultable obstacle directly ahead: returns landing info or null. */
  findVault(x: number, y: number, z: number, dirX: number, dirZ: number, phaseMask = 3): { ex: number; ey: number; ez: number; my: number; dist: number } | null {
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-4) return null;
    const dx = dirX / len, dz = dirZ / len;
    const hit = this.findClimbWall(x, y, z, dx, dz, 1.9, phaseMask, 0.35);
    if (!hit) return null;
    const box = hit.box;
    const relH = box.y1 - y;
    if (relH < 0.45 || relH > 1.85) return null;
    // Check thickness along direction from entry to far side
    const ex = x + dx * 0.35, ez = z + dz * 0.35;
    const [, lzStart] = PhysicsWorld.toLocal(box, hit.px, hit.pz);
    void lzStart;
    // step along ray from wall to find exit distance
    let exitD = 0;
    for (let d = 0.2; d <= 3.6; d += 0.2) {
      const tx = hit.px + dx * d, tz = hit.pz + dz * d;
      const [lx, lz] = PhysicsWorld.toLocal(box, tx, tz);
      if (Math.abs(lx) > box.hw || Math.abs(lz) > box.hd) { exitD = d; break; }
      void ex; void ez;
    }
    if (exitD <= 0 || exitD > 3.3) return null; // thick wall, not a vault
    const landingDist = hit.dist + exitD + 0.65;
    const lx = x + dx * landingDist, lz = z + dz * landingDist;
    // Check no tall wall blocking the landing area or full-height wall ahead
    if (this.isBlocked(lx, y, lz, 0.38, 1.4, phaseMask) && this.isBlocked(lx, box.y1, lz, 0.38, 1.4, phaseMask)) return null;
    // Also allow vaulting onto deep platforms (landing on top)
    const landingGround = this.groundHeightAt(lx, lz, box.y1 + 0.2, 0.5, phaseMask);
    const targetY = landingGround > y + 0.4 ? landingGround : y;
    return { ex: lx, ey: targetY, ez: lz, my: Math.max(y, box.y1) + 0.35, dist: landingDist };
  }

  /** 3D segment vs world solids for line-of-sight / projectiles. */
  segmentBlocked(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, phaseMask = 3, ignoreParapets = false): boolean {
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const r = Math.hypot(x1 - x0, z1 - z0) * 0.5 + 1;
    const near = this.gather(mx, mz, r);
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (!(b.phaseMask & phaseMask) || !b.blocksSight) continue;
      if (ignoreParapets && b.kind === "parapet") continue;
      // transform segment endpoints into box local frame
      const l0x = (x0 - b.cx) * b.cos + (z0 - b.cz) * b.sin;
      const l0z = -(x0 - b.cx) * b.sin + (z0 - b.cz) * b.cos;
      const l1x = (x1 - b.cx) * b.cos + (z1 - b.cz) * b.sin;
      const l1z = -(x1 - b.cx) * b.sin + (z1 - b.cz) * b.cos;
      const ldx = l1x - l0x, ldy = dy, ldz = l1z - l0z;
      let tmin = 0, tmax = 1;
      // x slab
      let ok = slab(l0x, ldx, -b.hw, b.hw, (v) => { tmin = v[0]; tmax = v[1]; }, () => [tmin, tmax]);
      if (!ok) continue;
      ok = slab(l0yLocal(y0, b.y0), ldy, 0, b.y1 - b.y0, (v) => { tmin = v[0]; tmax = v[1]; }, () => [tmin, tmax]);
      if (!ok) continue;
      ok = slab(l0z, ldz, -b.hd, b.hd, (v) => { tmin = v[0]; tmax = v[1]; }, () => [tmin, tmax]);
      if (ok) return true;
    }
    return false;
  }

  /** Clearance check to find nearest non-blocked spot around desired position (phase switch anti-stuck). */
  findFreeSpot(x: number, y: number, z: number, phaseMask: number): { x: number; y: number; z: number } {
    for (let r = 0; r <= 14; r += 1.2) {
      const steps = r === 0 ? 1 : Math.ceil(r * 3);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
        const ty = this.groundHeightAt(tx, tz, y + 3.5, 3.6, phaseMask);
        if (!this.isBlocked(tx, ty + 0.05, tz, 0.45, 1.75, phaseMask)) return { x: tx, y: ty + 0.05, z: tz };
      }
    }
    return { x, y: this.terrainY(x, z) + 0.2, z };
  }
}

function slab(p0: number, d: number, min: number, max: number, setRange: (v: [number, number]) => void, getRange: () => [number, number]): boolean {
  let [tmin, tmax] = getRange();
  if (Math.abs(d) < 1e-9) {
    if (p0 < min || p0 > max) return false;
    return true;
  }
  let t1 = (min - p0) / d, t2 = (max - p0) / d;
  if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
  if (t1 > tmin) tmin = t1;
  if (t2 < tmax) tmax = t2;
  setRange([tmin, tmax]);
  return tmin <= tmax;
}

function l0yLocal(y: number, boxY0: number): number {
  return y - boxY0;
}

function segIntersect2D(ox: number, oz: number, dx: number, dz: number, maxT: number, ax: number, az: number, bx: number, bz: number): number | null {
  const sx = bx - ax, sz = bz - az;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((ax - ox) * sz - (az - oz) * sx) / denom;
  const u = ((ax - ox) * dz - (az - oz) * dx) / denom;
  if (t < 0 || t > maxT || u < 0 || u > 1) return null;
  return t;
}
