import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CityContext, viewpointPedestal, stairs, addParapets, localToWorld } from "./citykit";
import { MaterialLibrary } from "./materials";
import { fbm } from "./random";

// ---------------------------------------------------------------------------
// Terrain heightfield mesh + physics hookup
// ---------------------------------------------------------------------------
export function buildTerrain(
  c: CityContext,
  heightFn: (x: number, z: number) => number,
  colorFn: (x: number, z: number, y: number) => number,
  materials: MaterialLibrary,
  size = 760,
  segs = 140,
): THREE.Mesh {
  c.physics.terrainY = heightFn;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightFn(x, z);
    pos.setY(i, y);
    uv.setXY(i, x / 7.5, z / 7.5);
    col.setHex(colorFn(x, z, y));
    // subtle natural mottling
    const m = 0.92 + fbm(x * 0.09, z * 0.09, 2) * 0.16;
    colors[i * 3] = col.r * m;
    colors[i * 3 + 1] = col.g * m;
    colors[i * 3 + 2] = col.b * m;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const baseMat = materials.mats.plaster as THREE.MeshStandardMaterial;
  const mat = baseMat.clone();
  mat.roughness = 0.94;
  mat.bumpScale = 0.035;
  mat.envMapIntensity = 0.35;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = "terrain";
  c.group.add(mesh);
  return mesh;
}

export function addWaterPlane(c: CityContext, mat: THREE.Material, x: number, y: number, z: number, w: number, d: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.renderOrder = 1;
  c.group.add(m);
  c.waterMeshes.push(m);
  return m;
}

// ---------------------------------------------------------------------------
// Flame billboards batched into 1-2 draw calls per world
// ---------------------------------------------------------------------------
const flameStore = new WeakMap<CityContext, { warm: THREE.BufferGeometry[]; cold: THREE.BufferGeometry[] }>();

export function addFlame(c: CityContext, x: number, y: number, z: number, scale = 1, blue = false): void {
  let st = flameStore.get(c);
  if (!st) { st = { warm: [], cold: [] }; flameStore.set(c, st); }
  const arr = blue ? st.cold : st.warm;
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(1.5 * scale, 2.3 * scale, 1, 1);
    g.translate(0, 1.1 * scale, 0);
    g.rotateY((k * Math.PI) / 2 + x * 0.1);
    g.translate(x, y, z);
    arr.push(g);
  }
  c.lamps.push({ x, y: y + 1.4 * scale, z, color: blue ? 0x4ec8ff : 0xff8a33, intensity: blue ? 22 : 26, dist: blue ? 22 : 24 });
}

export function finalizeFlames(c: CityContext, materials: MaterialLibrary): void {
  const st = flameStore.get(c);
  if (!st) return;
  for (const [key, geos, matKey] of [["warm", st.warm, "flame"], ["cold", st.cold, "ghostFlame"]] as const) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, materials.mats[matKey]);
    m.frustumCulled = false;
    c.group.add(m);
    void key;
  }
  flameStore.delete(c);
}

// ---------------------------------------------------------------------------
// Placement guard so procedural buildings never overlap landmarks, contracts,
// streets or story spots
// ---------------------------------------------------------------------------
export interface ReservedZone { x: number; z: number; r: number }

export function rectsOverlap(ax: number, az: number, aw: number, ad: number, bx: number, bz: number, bw: number, bd: number, gap = 2): boolean {
  return Math.abs(ax - bx) * 2 < aw + bw + gap * 2 && Math.abs(az - bz) * 2 < ad + bd + gap * 2;
}

export function canPlaceBox(c: CityContext, x: number, z: number, w: number, d: number, reserved: ReservedZone[], extraCheck?: (x: number, z: number, w: number, d: number) => boolean): boolean {
  if (Math.abs(x) > 335 || Math.abs(z) > 335) return false;
  for (const r of reserved) {
    const dx = Math.max(0, Math.abs(x - r.x) - w * 0.5);
    const dz = Math.max(0, Math.abs(z - r.z) - d * 0.5);
    if (Math.hypot(dx, dz) < r.r) return false;
  }
  for (const f of c.mapFootprints) {
    if (rectsOverlap(x, z, w, d, f.x, f.z, f.w, f.d, 2.6)) return false;
  }
  if (extraCheck && !extraCheck(x, z, w, d)) return false;
  return true;
}

/** Finds a clear standing point on a platform of known topY near (x,z) and creates viewpoint. */
export function placeFreeSpotOnPlatform(c: CityContext, id: string, label: string, x: number, z: number, topY: number, refId?: number): void {
  const mask = c.mask();
  for (let r = 0; r <= 10; r += 1.1) {
    const steps = r === 0 ? 1 : 10;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      const g = c.physics.groundHeightAt(tx, tz, topY + 0.8, 1.0, mask);
      if (Math.abs(g - topY) > 0.4) continue;
      if (c.physics.isBlocked(tx, topY + 0.05, tz, 0.45, 1.7, mask)) continue;
      c.spot({ id, kind: "missionItem", world: c.world, x: tx, y: topY, z: tz, label, refId, radius: 3.4 });
      return;
    }
  }
  c.spot({ id, kind: "missionItem", world: c.world, x, y: topY, z, label, refId, radius: 3.4 });
}

export function placeViewpointSafe(c: CityContext, id: string, name: string, x: number, z: number, topY: number): { x: number; y: number; z: number } {
  const mask = c.mask();
  for (let r = 0; r <= 8; r += 1.2) {
    const steps = r === 0 ? 1 : 8;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      const g = c.physics.groundHeightAt(tx, tz, topY + 0.8, 1.0, mask);
      if (Math.abs(g - topY) > 0.4) continue;
      if (c.physics.isBlocked(tx, topY + 0.05, tz, 0.9, 2.6, mask)) continue;
      viewpointPedestal(c, id, name, tx, topY, tz);
      return { x: tx, y: topY, z: tz };
    }
  }
  viewpointPedestal(c, id, name, x, topY, z);
  return { x, y: topY, z };
}

// ---------------------------------------------------------------------------
// Switchback stair tower — 100% walkable stairs (no climbing required) with
// structural columns, stringers, landing pads and optional rooftop deck.
// Also fully climbable from outside.
// ---------------------------------------------------------------------------
export interface SwitchbackResult { deckY: number; cx: number; cz: number; w: number; d: number }

export function switchbackTower(
  c: CityContext,
  x: number,
  z: number,
  yBase: number,
  yTop: number,
  opts: { mat?: string; color?: number; trim?: number; deckMat?: string; parapetColor?: number; buildDeck?: boolean } = {},
): SwitchbackResult {
  const mat = opts.mat || "darkIron";
  const color = opts.color ?? 0x3a4048;
  const deckMat = opts.deckMat || (mat === "darkIron" ? "wood" : mat);
  const spanX = 10.4; // center-to-center between left & right turn pads
  const xA = x - spanX * 0.5, xB = x + spanX * 0.5;
  const padHalf = 1.3;
  const runLen = spanX - padHalf * 2; // 7.8m
  const totalRise = Math.max(1, yTop - yBase);
  const numFlights = Math.max(2, Math.ceil(totalRise / 3.2));
  const risePer = totalRise / numFlights;
  const count = Math.max(6, Math.round(risePer / 0.38));
  const stepH = risePer / count;
  const stepD = runLen / count;

  // Vertical support columns (climbable)
  for (const [px, pz] of [
    [xA - 1.15, z - 2.45], [xB + 1.15, z - 2.45], [xA - 1.15, z + 2.45], [xB + 1.15, z + 2.45],
    [x, z - 2.45], [x, z + 2.45],
  ]) {
    c.batch.box(mat, px, (yBase - 3 + yTop) * 0.5, pz, 0.34, yTop - yBase + 3, 0.34, color);
    c.obb({ x: px, z: pz, w: 0.36, d: 0.36, y0: yBase - 3, y1: yTop, yaw: 0, climbable: true, kind: "prop", surface: "metal", blocksSight: false });
  }

  let curY = yBase;
  for (let f = 0; f < numFlights; f++) {
    const dir = f % 2 === 0 ? 1 : -1;
    const zOff = f % 2 === 0 ? -1.28 : 1.28;
    const sx = dir > 0 ? xA + padHalf : xB - padHalf;
    stairs(c, sx, curY, z + zOff, dir, 0, 2.25, stepH, stepD, count, deckMat, deckMat === "wood" ? 0x8a623c : color, false);
    // Stringer beams under the steps
    const ex = dir > 0 ? xB - padHalf : xA + padHalf;
    const mx = (sx + ex) * 0.5, my = curY + risePer * 0.5 - 0.25;
    const slopeAng = Math.atan2(risePer, runLen);
    const roll = dir > 0 ? slopeAng : -slopeAng;
    c.batch.add(mat, new THREE.BoxGeometry(Math.hypot(runLen, risePer), 0.22, 0.18), mx, my, z + zOff - 1.05, 0, color, 0, roll);
    c.batch.add(mat, new THREE.BoxGeometry(Math.hypot(runLen, risePer), 0.22, 0.18), mx, my, z + zOff + 1.05, 0, color, 0, roll);

    curY += risePer;
    // Landing pad at arrival end (except last flight which lands on rooftop deck)
    if (f < numFlights - 1) {
      const lx = dir > 0 ? xB : xA;
      c.batch.box(deckMat, lx, curY - 0.14, z, padHalf * 2, 0.28, 5.1, deckMat === "wood" ? 0x7d5734 : color);
      c.obb({ x: lx, z, w: padHalf * 2, d: 5.1, y0: curY - 0.3, y1: curY, yaw: 0, climbable: false, kind: "platform", surface: deckMat === "wood" ? "wood" : "metal" });
    }
  }

  let w = padHalf * 2 + 2, d = 5.2;
  if (opts.buildDeck !== false) {
    w = spanX + 5.2;
    d = 10.4;
    c.batch.box(deckMat, x, yTop - 0.22, z, w, 0.44, d, deckMat === "wood" ? 0x87603b : color, 0, 2.5);
    c.obb({ x, z, w, d, y0: yTop - 0.45, y1: yTop, yaw: 0, climbable: true, kind: "platform", surface: deckMat === "wood" ? "wood" : "stone" });
    c.roofRecords.push({ x, y: yTop, z, w, d });
    // Low decorative balustrades on two sides (leave ends open)
    const pc = opts.parapetColor ?? 0x6d7380;
    c.batch.box("darkIron", x, yTop + 0.5, z - d * 0.5 + 0.15, w, 0.08, 0.08, pc);
    c.batch.box("darkIron", x, yTop + 0.5, z + d * 0.5 - 0.15, w, 0.08, 0.08, pc);
    for (let k = -4; k <= 4; k++) {
      c.batch.box("darkIron", x + k * (w / 9), yTop + 0.25, z - d * 0.5 + 0.15, 0.08, 0.5, 0.08, pc);
      c.batch.box("darkIron", x + k * (w / 9), yTop + 0.25, z + d * 0.5 - 0.15, 0.08, 0.5, 0.08, pc);
    }
  }
  void addParapets;
  return { deckY: yTop, cx: x, cz: z, w, d };
}

// ---------------------------------------------------------------------------
// Loom interior, bronze bull statue, ships & sails
// ---------------------------------------------------------------------------
export function buildLoom(c: CityContext, x: number, y: number, z: number, yaw = 0, carpetIdx = 0, scale = 1): void {
  const s = scale;
  const put = (mat: string, lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number) => {
    const [wx, wz] = localToWorld(x, z, lx * s, lz * s, yaw);
    c.batch.box(mat, wx, y + ly * s, wz, w * s, h * s, d * s, col, yaw);
  };
  // Frame uprights & beams
  for (const lx of [-1.5, 1.5]) {
    for (const lz of [-1.1, 1.1]) put("wood", lx, 1.4, lz, 0.16, 2.8, 0.16, 0x6b4729);
  }
  put("wood", 0, 2.75, -1.1, 3.3, 0.16, 0.16, 0x7c5330);
  put("wood", 0, 2.75, 1.1, 3.3, 0.16, 0.16, 0x7c5330);
  put("wood", 0, 0.45, -1.1, 3.3, 0.14, 0.14, 0x7c5330);
  // Warp threads (golden/beige vertical strands)
  for (let i = -13; i <= 13; i++) {
    put("trim", i * 0.105, 1.6, -1.08, 0.018, 2.2, 0.018, i % 2 ? 0xe9d9b0 : 0xd8c28c);
  }
  // Woven carpet draped on front roller & hanging half-finished piece
  put("carpet" + (carpetIdx % 4), 0, 0.75, -0.35, 2.75, 1.55, 0.05, 0xffffff);
  put("carpet" + ((carpetIdx + 1) % 4), 0, 0.18, 0.45, 2.75, 0.06, 1.6, 0xffffff);
  // Bench & yarn baskets
  put("wood", 0, 0.32, 1.55, 2.4, 0.12, 0.48, 0x5d3d23);
  put("wood", 1.95, 0.28, 0.4, 0.62, 0.5, 0.62, 0x8b6b3e);
  put("carpet" + ((carpetIdx + 2) % 4), 1.95, 0.58, 0.4, 0.5, 0.24, 0.5, 0xffffff);
  const [cx, cz] = localToWorld(x, z, 0, 0, yaw);
  c.obb({ x: cx, z: cz, w: 3.2 * s, d: 2.4 * s, y0: y, y1: y + 2.8 * s, yaw, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
}

export function buildBronzeBull(c: CityContext, x: number, y: number, z: number, scale = 1, yaw = 0): void {
  const s = scale;
  const bronze = 0xb57d3c;
  const darkB = 0x8c5c2b;
  // Pedestal
  c.batch.box("stone", x, y + 0.55 * s, z, 5.4 * s, 1.1 * s, 3.6 * s, 0x9c8b72, yaw);
  c.obb({ x, z, w: 5.4 * s, d: 3.6 * s, y0: y, y1: y + 1.1 * s, yaw, climbable: true, kind: "platform", surface: "stone" });
  const top = y + 1.1 * s;
  // Sculpted bull: barrel torso, muscular shoulder hump, hindquarters, neck & head, curved horns
  const barrel = new THREE.SphereGeometry(1, 20, 14);
  barrel.scale(1.02 * s, 1.0 * s, 1.78 * s);
  c.batch.add("gold", barrel, x, top + 1.88 * s, z, yaw, bronze);
  const [hxumpX, humpZ] = localToWorld(x, z, 0, 0.95 * s, yaw);
  c.batch.sphere("gold", hxumpX, top + 2.28 * s, humpZ, 0.92 * s, 0.72 * s, 0.88 * s, bronze, 16);
  const [rx, rz] = localToWorld(x, z, 0, -1.15 * s, yaw);
  c.batch.sphere("gold", rx, top + 1.98 * s, rz, 0.96 * s, 0.9 * s, 0.88 * s, bronze, 14);
  // Neck & dewlap
  const [nx, nz] = localToWorld(x, z, 0, 1.85 * s, yaw);
  const neckGeo = new THREE.CylinderGeometry(0.62 * s, 0.85 * s, 1.35 * s, 14);
  neckGeo.rotateX(0.55);
  c.batch.add("gold", neckGeo, nx, top + 2.18 * s, nz, yaw, darkB);
  // Head (broad brow + tapered muzzle)
  const [hdx, hdz] = localToWorld(x, z, 0, 2.42 * s, yaw);
  c.batch.sphere("gold", hdx, top + 2.38 * s, hdz, 0.68 * s, 0.62 * s, 0.66 * s, bronze, 16);
  const [msx, msz] = localToWorld(x, z, 0, 2.98 * s, yaw);
  c.batch.sphere("gold", msx, top + 2.06 * s, msz, 0.48 * s, 0.42 * s, 0.56 * s, bronze, 14);
  for (const side of [-1, 1]) {
    // Curved horns: 2 segments sweeping out, up & inward
    for (let seg = 0; seg < 2; seg++) {
      const hx0 = side * (0.52 + seg * 0.32) * s, hz0 = (2.38 - seg * 0.08) * s;
      const hy0 = top + (2.72 + seg * 0.42) * s;
      const [ox, oz] = localToWorld(x, z, hx0, hz0, yaw);
      const horn = new THREE.ConeGeometry((0.13 - seg * 0.05) * s, 0.62 * s, 8);
      horn.rotateZ(-side * (0.85 - seg * 0.55));
      c.batch.add("gold", horn, ox, hy0, oz, yaw, seg === 0 ? bronze : 0xf2d27a);
    }
    // Ears
    const [ex, ez] = localToWorld(x, z, side * 0.72 * s, 2.32 * s, yaw);
    c.batch.sphere("gold", ex, top + 2.42 * s, ez, 0.24 * s, 0.12 * s, 0.18 * s, darkB, 8);
    // Tapered legs & hooves
    for (const lz2 of [-1.12, 1.12]) {
      const [wx, wz] = localToWorld(x, z, side * 0.64 * s, lz2 * s, yaw);
      c.batch.cyl("gold", wx, top + 0.28 * s, wz, 0.21 * s, 0.28 * s, 1.32 * s, bronze, 10);
      c.batch.cyl("darkIron", wx, top, wz, 0.21 * s, 0.23 * s, 0.3 * s, 0x3b2a1c, 10);
    }
  }
  // Curved tail with tuft
  const [tx, tz] = localToWorld(x, z, 0.12 * s, -1.85 * s, yaw);
  c.batch.cyl("gold", tx, top + 1.25 * s, tz, 0.07 * s, 0.1 * s, 1.45 * s, darkB, 8, yaw, 0.28);
  c.batch.sphere("darkIron", tx, top + 1.1 * s, tz, 0.12 * s, 0.24 * s, 0.12 * s, 0x4a311c, 8);
  c.obb({ x, z, w: 2.1 * s, d: 4.2 * s, y0: top, y1: top + 2.9 * s, yaw, climbable: true, kind: "solid", surface: "stone", blocksSight: true });
}

/** Lateen triangular sail: top edge along yard (wide), bottom tapers to point/short foot. */
export function sailCloth(c: CityContext, matKey: string, x: number, yTop: number, z: number, wTop: number, h: number, yaw: number, taper = 0.28): void {
  const hwT = wTop * 0.5, hwB = hwT * taper;
  const pos = new Float32Array([
    -hwT, 0, 0, hwT, 0, 0, hwB, -h, 0.6,
    -hwT, 0, 0, hwB, -h, 0.6, -hwB, -h, 0.6,
  ]);
  const uvs = new Float32Array([0, 1, 1, 1, 0.8, 0, 0, 1, 0.8, 0, 0.2, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  c.batch.add(matKey, g, x, yTop, z, yaw, 0xffffff, 0, 0, 1);
}

/**
 * Detailed sailing ship with continuous walkable deck at deckY.
 * Returns deck Y and forecastle/quarterdeck heights.
 */
export function buildShip(
  c: CityContext,
  x: number,
  z: number,
  yaw: number,
  opts: { len?: number; beam?: number; deckY?: number; keelY?: number; black?: boolean; masts?: number } = {},
): { deckY: number } {
  const len = opts.len ?? 36, beam = opts.beam ?? 10;
  const deckY = opts.deckY ?? 2.3, keelY = opts.keelY ?? -3.6;
  const hullColor = opts.black ? 0x2b2428 : 0x4b3220;
  const trimColor = opts.black ? 0x8a2e2e : 0xc8b48a;
  const put = (mat: string, lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.box(mat, wx, ly, wz, w, h, d, col, yaw, 2.6);
  };
  const dirZx = Math.sin(yaw), dirZz = Math.cos(yaw);

  // Hull tiers (tapered toward bow & stern via stepped segments)
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const ty0 = keelY + (deckY - keelY) * (t / tiers);
    const ty1 = keelY + (deckY - keelY) * ((t + 1) / tiers);
    const hFrac = (t + 0.5) / tiers; // 0 bottom .. 1 top
    for (let s = 0; s < 12; s++) {
      const f0 = (s / 12) * 2 - 1; // -1 stern .. +1 bow
      const segLen = len / 12;
      // pointier toward bow
      const widthFactor = (1 - Math.pow(Math.abs(f0), 2.6) * 0.82) * (0.68 + 0.32 * hFrac);
      const wSeg = Math.max(0.9, beam * widthFactor);
      const lz = f0 * (len * 0.5 - segLen * 0.5);
      const ly = (ty0 + ty1) * 0.5;
      put("wood", 0, ly, lz, wSeg, ty1 - ty0 + 0.04, segLen + 0.12, t >= tiers - 1 ? trimColor : hullColor);
    }
  }
  // Deck platform collider (one clean walkable slab)
  c.obb({ x, z, w: beam * 0.86, d: len * 0.82, y0: deckY - 0.8, y1: deckY, yaw, climbable: false, kind: "platform", surface: "wood" });

  // Bulwarks (low railings, leave midship boarding gap on +X side)
  for (const side of [-1, 1]) {
    for (let s = -4; s <= 4; s++) {
      const lz = s * (len * 0.075);
      const f0 = lz / (len * 0.5);
      const wSeg = beam * (1 - Math.pow(Math.abs(f0), 2.6) * 0.8) * 0.5;
      const [bx, bz] = localToWorld(x, z, side * (wSeg - 0.2), lz, yaw);
      c.batch.box("wood", bx, deckY + 0.55, bz, 0.24, 1.1, len * 0.072, trimColor, yaw);
      if (!(side === 1 && Math.abs(s) <= 1)) {
        c.obb({ x: bx, z: bz, w: 0.3, d: len * 0.07, y0: deckY, y1: deckY + 1.1, yaw, climbable: true, kind: "parapet", surface: "wood", blocksSight: false });
      }
    }
  }

  // Quarterdeck (stern raised cabin) with steps & forecastle
  const qz = -len * 0.31, qlen = len * 0.18;
  const [qx, qwz] = localToWorld(x, z, 0, qz, yaw);
  put("wood", 0, deckY + 1.05, qz, beam * 0.62, 2.1, qlen, 0x6b472b);
  const qTop = deckY + 2.1;
  c.obb({ x: qx, z: qwz, w: beam * 0.62, d: qlen, y0: deckY, y1: qTop, yaw, climbable: true, kind: "platform", surface: "wood" });
  // Steps from main deck up to quarterdeck
  const [stx, stz] = localToWorld(x, z, 0, qz + qlen * 0.5 + 2.1, yaw);
  stairs(c, stx, deckY, stz, -dirZx, -dirZz, 2.6, 0.35, 0.42, 6, "wood", 0x8a6038, false);
  // Cabin door & glowing windows on quarterdeck
  for (const sx of [-1.6, 0, 1.6]) {
    const [wx, wz] = localToWorld(x, z, sx, qz - qlen * 0.5 - 0.05, yaw);
    c.batch.box("windowGlow", wx, deckY + 1.2, wz, 0.8, 0.85, 0.12, 0xffffff, yaw);
  }

  // Masts, yards and sails
  const mastCount = opts.masts ?? 2;
  for (let m = 0; m < mastCount; m++) {
    const lz = mastCount === 1 ? 0 : (m === 0 ? len * 0.14 : -len * 0.08);
    const mh = m === 0 ? 27 : 22;
    const [mx, mz] = localToWorld(x, z, 0, lz, yaw);
    c.batch.cyl("wood", mx, deckY, mz, 0.28, 0.46, mh, 0x5d3e24, 10);
    // Yardarm
    c.batch.box("wood", mx, deckY + mh * 0.78, mz, beam * 1.55, 0.26, 0.26, 0x4d321d, yaw + 0.22);
    // Lateen / square sail (sail material animates in wind)
    const sailKey = opts.black ? "sailBlack" : "sailCream";
    sailCloth(c, sailKey, mx + Math.sin(yaw + 0.22) * 0.6, deckY + mh * 0.78 - 0.1, mz + Math.cos(yaw + 0.22) * 0.6, beam * 1.42, mh * 0.55, yaw + 0.22, 0.35);
    // Rigging shrouds
    for (const side of [-1, 1]) {
      const [rx, rz] = localToWorld(x, z, side * beam * 0.38, lz, yaw);
      c.batch.cyl("darkIron", (mx + rx) * 0.5, deckY, (mz + rz) * 0.5, 0.025, 0.025, mh * 0.75, 0x2d251d, 5, yaw, 0, side * 0.24);
    }
  }
  // Cargo crates & barrels on deck
  for (const [lx, lz] of [[-2.2, 3.5], [-2.2, 5.0], [2.3, -1.5]]) {
    const [bx, bz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.box("wood", bx, deckY + 0.55, bz, 1.1, 1.1, 1.1, 0x8b663f, yaw);
    c.obb({ x: bx, z: bz, w: 1.1, d: 1.1, y0: deckY, y1: deckY + 1.1, yaw, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
  }
  // Stern lantern
  const [lx2, lz2] = localToWorld(x, z, 0, -len * 0.5 + 0.4, yaw);
  c.batch.box("lampGlow", lx2, qTop + 2.4, lz2, 0.5, 0.65, 0.5, 0xffc46b);
  c.lamps.push({ x: lx2, y: qTop + 2.4, z: lz2, color: 0xffb457, intensity: 20, dist: 22 });
  return { deckY };
}

export function hayCartAt(c: CityContext, x: number, y: number, z: number, yaw = 0): void {
  c.batch.box("wood", x, y + 0.95, z, 2.3, 0.18, 4.0, 0x6b482b, yaw);
  for (const s of [-1, 1]) {
    const [bx, bz] = localToWorld(x, z, s * 1.12, 0, yaw);
    c.batch.box("wood", bx, y + 1.28, bz, 0.1, 0.6, 4.0, 0x7a5332, yaw);
  }
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-1.3, 1.3]) {
      const [wx, wz] = localToWorld(x, z, sx, sz, yaw);
      c.batch.cyl("wood", wx, y + 0.1, wz, 0.55, 0.55, 0.12, 0x4b301c, 12, yaw, 0, Math.PI / 2);
    }
  }
  const [hx, hz] = localToWorld(x, z, 0, 0.1, yaw);
  c.batch.sphere("trim", hx, y + 1.55, hz, 1.28, 1.05, 2.05, 0xd6ab4c, 12);
  c.obb({ x, z, w: 2.2, d: 3.8, y0: y, y1: y + 0.95, yaw, climbable: false, kind: "platform", surface: "wood" });
  c.hideSpots.push({ x: hx, y: y + 1.05, z: hz, r: 2.6, type: "haycart" });
  c.leapTargets.push({ x: hx, y: y + 1.15, z: hz, r: 3.6, kind: "hay" });
}

export function woodPier(c: CityContext, x: number, zStart: number, zEnd: number, width: number, deckY: number): void {
  const z0 = Math.min(zStart, zEnd), z1 = Math.max(zStart, zEnd);
  const d = z1 - z0, cz = (z0 + z1) * 0.5;
  c.batch.box("wood", x, deckY - 0.18, cz, width, 0.36, d, 0x6e4d2f, 0, 2.2);
  c.obb({ x, z: cz, w: width, d, y0: deckY - 0.5, y1: deckY, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
  const nPiles = Math.max(2, Math.floor(d / 7));
  for (let i = 0; i <= nPiles; i++) {
    const pz = z0 + (i / nPiles) * d;
    for (const sx of [-width * 0.5 + 0.35, width * 0.5 - 0.35]) {
      c.batch.cyl("wood", x + sx, deckY - 14, pz, 0.26, 0.3, 14.2, 0x4a3320, 8);
      // Bollards
      if (i % 2 === 0) c.batch.cyl("darkIron", x + sx * 0.88, deckY, pz, 0.16, 0.2, 0.55, 0x26292e, 8);
    }
  }
}
