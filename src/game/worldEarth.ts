import * as THREE from "three";
import { CityContext, victorianBuilding, clockTower, enterableHall, hayCart, laundryCart, streetLamp, brazier, typewriterAnchor, oakTree, pineTree, tallGrass, localToWorld, stairs } from "./citykit";
import { MaterialLibrary } from "./materials";
import { earthRiverZ, EARTH_LM, CONTRACTS } from "./lore";
import { mulberry32, fbm } from "./random";
import { WorldBuild, typewriterAnchor as _tw } from "./citykit";
import { buildTerrain, addWaterPlane, addFlame, finalizeFlames, canPlaceBox, placeViewpointSafe, placeFreeSpotOnPlatform, switchbackTower, buildShip, woodPier, ReservedZone } from "./worldCommon";
void _tw;

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export function earthTerrainY(x: number, z: number): number {
  let h = 1.8 + fbm(x * 0.007, z * 0.007, 3) * 2.2;

  // Flat Old Port city grid
  const inOldPortX = 1 - smooth(115, 150, Math.abs(x));
  const inOldPortZ = smooth(36, 52, z) * (1 - smooth(204, 218, z));
  h = h * (1 - inOldPortX * inOldPortZ) + 1.8 * (inOldPortX * inOldPortZ);

  // Flat north-bank commercial / Griffen / promenade plain
  const inNorthFlatX = 1 - smooth(185, 235, Math.abs(x - 40));
  const inNorthFlatZ = smooth(-165, -135, z) * (1 - smooth(-38, -26, z));
  const nf = inNorthFlatX * inNorthFlatZ;
  h = h * (1 - nf) + 1.8 * nf;

  // Avilion estate gentle lawn
  const dAv = Math.hypot(x + 172, z + 176);
  const avF = 1 - smooth(58, 92, dAv);
  h = h * (1 - avF) + 2.4 * avF;

  // Harbor basin & open lake to the south (z > 210)
  if (z > 202) {
    const seaT = smooth(206, 230, z);
    h = h * (1 - seaT) + -7.5 * seaT;
    // West port quay apron stays at 1.8 up to z=214 for x in [-265,-95]
    if (x > -268 && x < -92 && z < 216) {
      const q = 1 - smooth(211, 216, z);
      h = Math.max(h, 1.8 * q + h * (1 - q));
    }
  }

  // River valley carve (St. Clair River)
  const rz = earthRiverZ(x);
  const dR = Math.abs(z - rz);
  if (dR < 26) {
    const bankT = smooth(11.5, 25.5, dR);
    const bed = -9.6 + fbm(x * 0.05, z * 0.05, 2) * 0.6;
    const riverH = bed * (1 - bankT) + h * bankT;
    // Bridge approaches stay at bank height via explicit bridge OBBs, terrain still dips
    h = Math.min(h, riverH);
  }

  // North ridge for Bella Vista & pine hills
  if (z < -150) {
    const ridgeNoise = fbm(x * 0.011, z * 0.011, 3) * 14;
    const northRise = smooth(-155, -225, z) * (14 + ridgeNoise);
    h += northRise;
    // Bella Vista plateau flatten to 16
    const dBV = Math.hypot(x - 40, z + 266);
    const bvF = 1 - smooth(44, 74, dBV);
    h = h * (1 - bvF) + 16 * bvF;
  }

  // Outer rim hills framing the world
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 325) h += smooth(325, 372, edge) * 22 * (0.7 + fbm(x * 0.02, z * 0.02, 2) * 0.6);

  return h;
}

function earthColor(x: number, z: number, y: number): number {
  const rz = earthRiverZ(x);
  if (Math.abs(z - rz) < 13 || y < -4) return 0x4d4a3e; // riverbed silt
  if (z > 212 && y < -2) return 0x5d594b;
  // Parks & grass
  const nearRiverWalk = Math.abs(z - rz) < 32;
  if (z < -155) return 0x556047; // northern pine forest floor (winter olive)
  if (Math.hypot(x + 172, z + 176) < 75) return 0x5b6a44; // Avilion lawns
  if (nearRiverWalk && Math.abs(x) < 145) return 0x6a6a58;
  if (x > -118 && x < 118 && z > 42 && z < 212) return 0x686459; // cobbled block courtyards
  return 0x6b6a52;
}

// ---------------------------------------------------------------------------
// 1930s vehicles & street furniture
// ---------------------------------------------------------------------------
function vintageCar(c: CityContext, x: number, z: number, yaw: number, color: number): void {
  const y = c.gy(x, z);
  const putB = (mat: string, lx: number, lyBottom: number, lz: number, w: number, h: number, d: number, col: number) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.boxB(mat, wx, y + lyBottom, wz, w, h, d, col, yaw, 3, 0.9);
  };
  // Chassis & running boards
  putB("darkIron", 0, 0.3, 0, 1.5, 0.18, 4.2, 0x22242a);
  putB("darkIron", 0, 0.28, 0, 1.96, 0.07, 2.9, 0x2b2622);
  // Main lower body, beltline & rounded hood (lacquer clearcoat)
  putB("carPaint", 0, 0.48, 0, 1.66, 0.56, 4.2, color);
  putB("carPaint", 0, 1.04, 1.12, 1.36, 0.38, 1.72, color);
  putB("carPaint", 0, 1.42, 1.12, 1.12, 0.12, 1.66, color);
  // Cabin with pillars and glass windows
  putB("carPaint", 0, 1.04, -0.52, 1.5, 0.16, 2.06, color);
  putB("carPaint", 0, 1.2, -0.52, 1.52, 0.52, 0.12, color); // B-pillar block
  putB("windowDark", 0, 1.2, 0.5, 1.34, 0.52, 0.05, 0xffffff);
  putB("windowDark", 0, 1.2, -1.54, 1.32, 0.48, 0.05, 0xffffff);
  putB("carPaint", 0, 1.72, -0.52, 1.44, 0.12, 2.04, color); // roof
  putB("carPaint", 0, 1.84, -0.52, 1.26, 0.07, 1.82, color);
  for (const s of [-1, 1]) {
    putB("carPaint", s * 0.7, 1.2, -0.52, 0.1, 0.52, 2.0, color);
    putB("windowDark", s * 0.755, 1.23, -0.05, 0.04, 0.44, 0.82, 0xffffff);
    putB("windowDark", s * 0.755, 1.23, -1.05, 0.04, 0.44, 0.76, 0xffffff);
    putB("metal", s * 0.82, 1.06, 0.05, 0.05, 0.04, 0.16, 0xd8dde4); // door handle
  }
  // Wheels (axle along X via roll = PI/2; center at y+0.38 -> bottom touches ground exactly)
  const wheelH = 0.28, wheelR = 0.38;
  for (const sx of [-0.84, 0.84]) {
    for (const sz of [-1.34, 1.34]) {
      const [wx, wz] = localToWorld(x, z, sx, sz, yaw);
      c.batch.cyl("darkIron", wx, y + wheelR - wheelH * 0.5, wz, wheelR, wheelR, wheelH, 0x1b1b1e, 18, yaw, 0, Math.PI / 2);
      c.batch.cyl("metal", wx, y + wheelR - wheelH * 0.5 - 0.01, wz, 0.2, 0.2, wheelH + 0.02, 0xc9cfd6, 12, yaw, 0, Math.PI / 2);
      // Curved fender arch over wheel
      const fg = new THREE.TorusGeometry(0.46, 0.085, 6, 14, Math.PI);
      fg.rotateY(Math.PI / 2);
      const [fx, fz] = localToWorld(x, z, sx * 1.04, sz, yaw);
      c.batch.add("carPaint", fg, fx, y + wheelR + 0.04, fz, yaw, color, 0, 0, 1);
    }
  }
  // Chrome radiator grille, bumpers, headlamps, spare wheel on rear
  putB("metal", 0, 0.62, 2.12, 0.86, 0.72, 0.08, 0xd2d8e0);
  for (let i = -3; i <= 3; i++) putB("darkIron", i * 0.11, 0.68, 2.17, 0.03, 0.6, 0.02, 0x4a5058);
  putB("metal", 0, 0.42, 2.26, 1.88, 0.11, 0.12, 0xd8dde4);
  putB("metal", 0, 0.42, -2.22, 1.86, 0.11, 0.12, 0xd8dde4);
  for (const lx of [-0.62, 0.62]) {
    putB("metal", lx, 1.06, 2.04, 0.24, 0.24, 0.2, 0xc8ced6);
    putB("lampGlow", lx, 1.09, 2.16, 0.19, 0.19, 0.06, 0xffe6ad);
  }
  const [rx, rz] = localToWorld(x, z, 0, -2.16, yaw);
  c.batch.cyl("darkIron", rx, y + 1.08 - 0.12, rz, 0.34, 0.34, 0.24, 0x1d1d20, 16, yaw, 0, 0);
  c.obb({ x, z, w: 1.96, d: 4.4, y0: y, y1: y + 1.88, yaw, climbable: true, kind: "prop", surface: "metal", blocksSight: false });
}

function bench(c: CityContext, x: number, z: number, yaw = 0): void {
  const y = c.gy(x, z);
  c.batch.box("wood", x, y + 0.46, z, 2.1, 0.08, 0.55, 0x6b482c, yaw);
  const [bx, bz] = localToWorld(x, z, 0, -0.25, yaw);
  c.batch.box("wood", bx, y + 0.82, bz, 2.1, 0.55, 0.07, 0x6b482c, yaw, -0.15);
  for (const s of [-0.85, 0.85]) {
    const [lx, lz] = localToWorld(x, z, s, 0, yaw);
    c.batch.box("darkIron", lx, y + 0.24, lz, 0.08, 0.48, 0.5, 0x24272d, yaw);
  }
}

function mailBox(c: CityContext, x: number, z: number, color = 0x8f2328): void {
  const y = c.gy(x, z);
  c.batch.cyl("darkIron", x, y, z, 0.34, 0.34, 1.1, color, 12);
  c.batch.cyl("darkIron", x, y + 1.1, z, 0.05, 0.36, 0.22, color, 12);
  c.batch.box("gold", x, y + 0.92, z + 0.35, 0.4, 0.06, 0.04, 0xffffff);
}

function noticeBoard(c: CityContext, x: number, z: number, yaw = 0): void {
  const y = c.gy(x, z);
  for (const s of [-0.9, 0.9]) {
    const [px, pz] = localToWorld(x, z, s, 0, yaw);
    c.batch.box("wood", px, y + 1.3, pz, 0.12, 2.6, 0.12, 0x4f3420, yaw);
  }
  c.batch.box("wood", x, y + 1.65, z, 2.1, 1.35, 0.12, 0x5d3f26, yaw);
  // Posters (cream papers with dark print bars — original decorative, no text textures needed)
  for (let k = 0; k < 3; k++) {
    const [px, pz] = localToWorld(x, z, -0.62 + k * 0.62, 0.08, yaw);
    c.batch.box("trim", px, y + 1.65 + (k % 2) * 0.1, pz, 0.5, 0.68, 0.02, 0xeadfc4, yaw);
    c.batch.box("darkIron", px, y + 1.85 + (k % 2) * 0.1, pz + 0.015, 0.38, 0.1, 0.01, 0x2b2420, yaw);
  }
}

function pressMachine(c: CityContext, x: number, y: number, z: number, yaw = 0): void {
  const put = (mat: string, lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.box(mat, wx, y + ly, wz, w, h, d, col, yaw);
  };
  put("darkIron", 0, 0.4, 0, 2.8, 0.8, 1.8, 0x25292f);
  for (const s of [-1.2, 1.2]) put("darkIron", s, 1.6, 0, 0.22, 1.8, 1.6, 0x2d323a);
  put("darkIron", 0, 2.5, 0, 2.8, 0.3, 1.7, 0x2d323a);
  for (let r = 0; r < 3; r++) {
    const [cx, cz] = localToWorld(x, z, 0, -0.5 + r * 0.5, yaw);
    c.batch.cyl("metal", cx, y + 1.35 - 0.22, cz, 0.24, 0.24, 2.3, 0x8b929c, 12, yaw, 0, Math.PI / 2);
  }
  put("trim", 0, 1.0, 0.95, 2.4, 0.04, 1.2, 0xf0e7d0); // paper sheet output
  // Flywheel
  const [fx, fz] = localToWorld(x, z, 1.5, -0.4, yaw);
  c.batch.cyl("darkIron", fx, y + 1.5, fz, 0.75, 0.75, 0.1, 0x3b414a, 16, yaw, 0, Math.PI / 2);
  c.obb({ x, z, w: 2.8, d: 2.0, y0: y, y1: y + 2.6, yaw, climbable: true, kind: "prop", surface: "metal", blocksSight: false });
}

function hedgeRow(c: CityContext, x: number, z: number, w: number, d: number, h = 1.7): void {
  const y = c.gy(x, z);
  c.batch.box("foliage", x, y + h * 0.5, z, w, h, d, 0x36532d, 0, 2.0);
  c.obb({ x, z, w, d, y0: y, y1: y + h, yaw: 0, climbable: true, kind: "wall", surface: "wood", blocksSight: true });
}

function obeliskOrMonument(c: CityContext, x: number, z: number, h = 8): void {
  const y = c.gy(x, z);
  c.batch.box("stone", x, y + 0.8, z, 2.8, 1.6, 2.8, 0xb8ac96);
  c.batch.box("stone", x, y + 1.9, z, 2.0, 0.6, 2.0, 0xc6baa2);
  c.obb({ x, z, w: 2.8, d: 2.8, y0: y, y1: y + 2.2, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
  c.batch.cyl("stone", x, y + 2.2, z, 0.45, 0.85, h - 3.2, 0xcfc4ae, 4, Math.PI / 4);
  c.batch.cone("stone", x, y + h - 1.0, z, 0.45, 1.1, 0xd8ceb8, 4, Math.PI / 4);
  c.obb({ x, z, w: 1.5, d: 1.5, y0: y + 2.2, y1: y + h, yaw: Math.PI / 4, climbable: true, kind: "prop", surface: "stone" });
}

// ---------------------------------------------------------------------------
// Main Earth world builder
// ---------------------------------------------------------------------------
export function buildEarthWorld(materials: MaterialLibrary): WorldBuild {
  const c = new CityContext(0, 112);
  const rng = mulberry32(19340518);
  buildTerrain(c, earthTerrainY, earthColor, materials, 760, 210);
  // River water ribbon segments following meander (wide enough to meet banks cleanly)
  for (let sx = -360; sx < 360; sx += 24) {
    const rzMid = earthRiverZ(sx + 12);
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(25.5, 33), materials.mats.waterEarth);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -Math.atan2(earthRiverZ(sx + 24) - earthRiverZ(sx), 24);
    seg.position.set(sx + 12, -5.35, rzMid);
    c.group.add(seg);
    c.waterMeshes.push(seg);
  }
  // Harbor sea plane
  addWaterPlane(c, materials.mats.waterEarth, -60, -2.2, 310, 760, 210);

  c.regions.push(
    { name: "圣克莱尔老城", nameEn: "Old Port · St. Clair", x: 0, z: 135, r: 125, color: "#c8a45c" },
    { name: "港口与切斯工业区", nameEn: "Button Works & Docks", x: -190, z: 140, r: 100, color: "#b9744f" },
    { name: "阿维隆庄园", nameEn: "Avilion Estate", x: -170, z: -172, r: 88, color: "#7ea06b" },
    { name: "格里芬河湾金融区", nameEn: "Griffen Waterfront", x: 138, z: -112, r: 88, color: "#8ea6c4" },
    { name: "圣克莱尔河谷与大桥", nameEn: "St. Clair River", x: 0, z: -20, r: 68, color: "#6aa3b8" },
    { name: "北岭松林与贝拉维斯塔", nameEn: "North Ridge · Bella Vista", x: 40, z: -266, r: 96, color: "#a8b8c4" },
    { name: "东部铁路货场与胡佛村", nameEn: "Rail Yards & Shantytown", x: 232, z: 112, r: 104, color: "#b99562" },
  );

  // -------------------------------------------------------------------------
  // Streets & sidewalks (Old Port grid)
  // -------------------------------------------------------------------------
  const avenues = [-108, -54, 0, 54, 108];
  const streets = [54, 108, 162, 208];
  for (const ax of avenues) {
    c.batch.box("cobble", ax, 1.83, 127, 15, 0.08, 168, 0xffffff, 0, 3.5);
    for (const s of [-1, 1]) c.batch.box("stone", ax + s * 8.6, 1.86, 127, 2.2, 0.12, 168, 0x9c9586, 0, 2.5);
    for (let lz = 46; lz <= 206; lz += 22) {
      if (streets.some((sz) => Math.abs(lz - sz) < 11)) continue;
      streetLamp(c, ax - 7.5, lz);
      streetLamp(c, ax + 7.5, lz + 11 <= 206 && !streets.some((sz) => Math.abs(lz + 11 - sz) < 10) ? lz + 11 : lz);
    }
  }
  for (const sz of streets) {
    c.batch.box("cobble", 0, 1.84, sz, 232, 0.08, 15, 0xf5f5f5, 0, 3.5);
    for (const s of [-1, 1]) c.batch.box("stone", 0, 1.86, sz + s * 8.6, 232, 0.12, 2.2, 0x9c9586, 0, 2.5);
    for (let lx = -112; lx <= 112; lx += 24) {
      if (avenues.some((ax) => Math.abs(lx - ax) < 11)) continue;
      streetLamp(c, lx, sz + 7.5);
    }
  }
  // Roads to key districts
  const roadSeg = (x0: number, z0: number, x1: number, z1: number, w = 11) => {
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    c.batch.box("cobble", mx, earthTerrainY(mx, mz) + 0.1, mz, w, 0.14, len, 0xf0f0f0, yaw, 3.5);
  };
  // North avenue 0 up to south riverbank
  roadSeg(0, 44, 0, earthRiverZ(0) + 25, 12);
  // Avenue 54 north to bridge (bridge deck covers river crossing)
  roadSeg(54, 46, 54, earthRiverZ(54) + 25, 13);
  roadSeg(54, earthRiverZ(54) - 25, 54, -62, 13);
  // Promenade esplanade along north bank
  c.batch.box("stone", 12, 1.86, -62, 268, 0.14, 13, 0xb8ae98, 0, 3.0);
  for (let px = -108; px <= 128; px += 26) {
    streetLamp(c, px, -68.4);
    bench(c, px + 6, -67.5, Math.PI);
    oakTree(c, px + 12, -69.5, 0.85);
  }
  // North bank road to Griffen HQ & Mill, and west to Avilion
  roadSeg(54, -62, 124, -84, 11);
  roadSeg(124, -84, 124, -94, 11);
  roadSeg(54, -62, -126, -112, 10);
  // South roads to factory & rail yards
  roadSeg(-108, 108, -162, 124, 12);
  roadSeg(108, 108, 192, 98, 12);
  roadSeg(108, 54, 204, 54, 10);
  roadSeg(124, -94, 188, -126, 11);

  // Reserved zones (landmarks + contracts + mission spots)
  const reserved: ReservedZone[] = [
    { x: 0, z: 135, r: 10 }, // spawn plaza
    { x: -5.5, z: 138, r: 5 },
    { x: -22, z: 132, r: 12 }, // cafe escort endpoint
    { x: -24, z: 126, r: 7 },
    { x: -14, z: 122, r: 7 },
    { x: EARTH_LM.unionPrint.x, z: EARTH_LM.unionPrint.z, r: 20 },
    { x: EARTH_LM.burnedMill.x, z: EARTH_LM.burnedMill.z, r: 24 },
    { x: EARTH_LM.chaseFactory.x, z: EARTH_LM.chaseFactory.z, r: 38 },
    { x: EARTH_LM.avilion.x, z: EARTH_LM.avilion.z, r: 64 },
    { x: EARTH_LM.avilionCoach.x, z: EARTH_LM.avilionCoach.z, r: 26 },
    { x: EARTH_LM.cityHall.x, z: EARTH_LM.cityHall.z, r: 30 },
    { x: EARTH_LM.griffenHQ.x, z: EARTH_LM.griffenHQ.z, r: 34 },
    { x: EARTH_LM.griffenMill.x, z: EARTH_LM.griffenMill.z, r: 44 },
    { x: EARTH_LM.railYards.x, z: EARTH_LM.railYards.z, r: 46 },
    { x: EARTH_LM.waterTower.x, z: EARTH_LM.waterTower.z, r: 20 },
    { x: EARTH_LM.hooverville.x, z: EARTH_LM.hooverville.z, r: 52 },
    { x: EARTH_LM.bellaVista.x, z: EARTH_LM.bellaVista.z, r: 50 },
    { x: EARTH_LM.craneView.x, z: EARTH_LM.craneView.z, r: 20 },
    { x: -6, z: -60, r: 8 }, // dead drop
    { x: -176, z: 190, r: 22 }, // customs house
  ];
  for (const ct of CONTRACTS) {
    if (ct.world === 0) reserved.push({ x: ct.x, z: ct.z, r: Math.max(12, ct.patrolRadius + 7) });
  }
  for (const cn of [[66, 124], [85, 124], [68, 124]]) reserved.push({ x: cn[0], z: cn[1], r: 7 });

  // Block reservation skips
  const skipBlocks = new Set(["-27,81", "-27,135", "-81,135", "81,135"]);

  // Palette of Victorian facades
  const wallColors = [0x9e5d4b, 0x8f4f3f, 0xb07a5e, 0x7d584a, 0xa6886c, 0x8c6d5b, 0x6f4b3d, 0xc0a98a];
  const trimColors = [0xd8cbb2, 0xcfc0a4, 0xe2d7c2, 0xbfb097];
  const roofColors = [0x445064, 0x3d4759, 0x525f74, 0x353f50];

  // Procedural Old Port blocks with rich variety (shops, gables, mansards, fire escapes)
  for (const bx of [-81, -27, 27, 81]) {
    for (const bz of [81, 135, 189]) {
      if (skipBlocks.has(`${bx},${bz}`)) continue;
      const lots: [number, number, number, number][] = [
        [bx - 8.2, bz - 8.4, 13.2, 13.6],
        [bx + 8.2, bz - 8.4, 13.2, 13.6],
        [bx - 8.2, bz + 8.8, 13.2, 12.2],
        [bx + 8.2, bz + 8.8, 13.2, 12.2],
      ];
      for (let li = 0; li < lots.length; li++) {
        const [lx, lz, lw, ld] = lots[li];
        if (!canPlaceBox(c, lx, lz, lw, ld, reserved)) continue;
        const floors = 2 + Math.floor(rng() * 4);
        const rStyle = (["flat", "mansard", "gable", "hip"] as const)[Math.floor(rng() * 4)];
        victorianBuilding(c, {
          x: lx, z: lz, w: lw, d: ld, floors,
          wallColor: wallColors[Math.floor(rng() * wallColors.length)],
          trimColor: trimColors[Math.floor(rng() * trimColors.length)],
          roofColor: roofColors[Math.floor(rng() * roofColors.length)],
          roofStyle: rStyle,
          shopFront: li < 2 && rng() < 0.65,
          fireEscape: rng() < 0.45,
        });
        // Hay carts & laundry in courtyards / alleys for leaps
        if (rng() < 0.42) hayCart(c, lx + (rng() < 0.5 ? -9.5 : 9.5), lz + 4, rng() < 0.5 ? 0 : Math.PI / 2);
      }
      // Alley props: crates, barrels, notice boards, trees on sidewalks
      oakTree(c, bx - 11.5, bz + 1.2, 0.8);
      noticeBoard(c, bx + 11, bz - 1.5, Math.PI / 2);
      if (rng() < 0.5) tallGrass(c, bx, bz, 4.2);
    }
  }

  // Outer residential / workshop neighborhoods (West & East beyond grid, North bank south of river)
  const outerCandidates: [number, number][] = [];
  for (let x = -300; x <= 300; x += 34) {
    for (let z = -210; z <= 196; z += 34) {
      outerCandidates.push([x + (rng() - 0.5) * 5, z + (rng() - 0.5) * 5]);
    }
  }
  for (const [x, z] of outerCandidates) {
    // Keep Old Port core to grid only
    if (x > -122 && x < 122 && z > 38 && z < 214) continue;
    // Keep promenade & riverbanks clear
    if (Math.abs(z - earthRiverZ(x)) < 31) continue;
    if (Math.abs(z + 62) < 16 && x > -120 && x < 145) continue;
    // Keep rail tracks clear (x 192..226, z 20..180)
    if (x > 188 && x < 228 && z > 18 && z < 182) continue;
    // Avoid harbor quay ramps & roads (rough check)
    if (x < -120 && z > 100 && z < 134) continue;
    if (z < -148) continue; // pine forest belt north of -148 except Bella Vista clearing
    if (!canPlaceBox(c, x, z, 20, 18, reserved, (cx, cz) => {
      // keep off diagonal connecting roads roughly
      const nearDiag = Math.abs((cz - 108) - (cx - 108) * -0.24) < 9 && cx > 108 && cx < 200;
      return !nearDiag;
    })) continue;
    const w = 14 + rng() * 7, d = 12 + rng() * 6;
    if (!canPlaceBox(c, x, z, w, d, reserved)) continue;
    victorianBuilding(c, {
      x, z, w, d, floors: 2 + Math.floor(rng() * 3),
      wallColor: wallColors[Math.floor(rng() * wallColors.length)],
      trimColor: trimColors[Math.floor(rng() * trimColors.length)],
      roofColor: roofColors[Math.floor(rng() * roofColors.length)],
      roofStyle: rng() < 0.5 ? "gable" : "mansard",
      fireEscape: rng() < 0.3,
    });
    if (rng() < 0.25) hayCart(c, x + w * 0.5 + 3.2, z + 2, Math.PI / 2);
  }

  // Vintage parked cars & moving-era ambience along curbs (not blocking center lanes)
  const carColors = [0x1e2b24, 0x2b1f22, 0x1c2436, 0x4a3b2c, 0x6b6355, 0x242426, 0x39444e];
  for (const ax of avenues) {
    for (let z = 60; z <= 198; z += 34) {
      if (streets.some((sz) => Math.abs(z - sz) < 11)) continue;
      if (Math.abs(ax) === 0 && Math.abs(z - 135) < 10) continue; // keep spawn approach clean
      vintageCar(c, ax + (rng() < 0.5 ? -5.8 : 5.8), z + rng() * 4, 0, carColors[Math.floor(rng() * carColors.length)]);
    }
  }
  // Vintage streetcar on avenue 0 further south (z=188)
  {
    const tx = 0, tz = 186, ty = c.gy(tx, tz);
    c.batch.box("darkIron", tx, ty + 1.4, tz, 2.7, 2.2, 11.5, 0x6f2d2c);
    c.batch.box("trim", tx, ty + 2.75, tz, 2.6, 0.5, 11.2, 0xd8cba8);
    c.batch.box("slate", tx, ty + 3.1, tz, 2.8, 0.3, 11.6, 0x3a404c);
    for (let wz = -4.4; wz <= 4.4; wz += 2.2) {
      c.batch.box("windowGlow", tx - 1.36, ty + 2.2, tz + wz, 0.05, 0.95, 1.4, 0xffffff);
      c.batch.box("windowGlow", tx + 1.36, ty + 2.2, tz + wz, 0.05, 0.95, 1.4, 0xffffff);
    }
    c.obb({ x: tx, z: tz, w: 2.8, d: 11.6, y0: ty, y1: ty + 3.25, yaw: 0, climbable: true, kind: "solid", surface: "metal", blocksSight: false });
  }

  // -------------------------------------------------------------------------
  // City Hall & Clock Tower (-27, 81)
  // -------------------------------------------------------------------------
  {
    const baseY = 1.8;
    victorianBuilding(c, { x: -27, z: 90, w: 32, d: 18, floors: 4, roofStyle: "flat", wallColor: 0xa99b82, trimColor: 0xe6dcc6, name: "市政厅" });
    // Grand columned portico facing south
    for (let i = -3; i <= 3; i++) {
      c.batch.cyl("stone", -27 + i * 4.2, baseY, 100.8, 0.52, 0.62, 11.5, 0xe2d8c2, 14);
    }
    c.batch.box("stone", -27, baseY + 12.2, 100.5, 31, 1.4, 4.6, 0xdcd0b8);
    c.batch.gableRoof("stone", -27, baseY + 12.9, 100.5, 30, 3.2, 4.6, 0xd4c8ae, Math.PI / 2, 0.4);
    c.obb({ x: -27, z: 100.5, w: 30, d: 4.6, y0: baseY, y1: baseY + 12.9, yaw: 0, climbable: false, kind: "platform", surface: "stone" });
    const galY = clockTower(c, -27, 70, 44, 0xa89980);
    placeViewpointSafe(c, "view_e_1", "圣克莱尔市政厅钟楼", -27, 70, galY);
    // Civic plaza medallion, monument, benches & flags
    c.batch.cyl("cobble", -27, baseY, 113, 11, 11, 0.08, 0xd8ccb4, 32, 0, 0, 0, 4);
    obeliskOrMonument(c, -34, 114, 9);
    streetLamp(c, -18, 114);
    // Flagpoles with crimson/navy banners
    for (const fx of [-15, -39]) {
      c.batch.cyl("darkIron", fx, baseY, 104, 0.08, 0.12, 12, 0x3a3f48, 8);
      c.batch.clothPanel(fx + 1.1, baseY + 11.6, 104, 2.2, 1.4, fx < -20 ? 0x8f252b : 0x27446e, Math.PI / 2);
    }
    // City hall typewriter inside side annex porch
    typewriterAnchor(c, "tw_1", -11.5, 96, "市政厅侧廊打字机");
  }

  // -------------------------------------------------------------------------
  // Union Underground Print Room & flyers (block -81, 135; flyers at -64, 150)
  // -------------------------------------------------------------------------
  {
    const hall = enterableHall(c, { x: -86, z: 143, w: 22, d: 16, h: 7.5, wallMat: "brick", wallColor: 0x8a4b3a, doors: ["s", "e", "n"], skylight: 6, mezzanine: false });
    pressMachine(c, -91, hall.floorY, 141, 0);
    pressMachine(c, -81, hall.floorY, 138, Math.PI / 2);
    // Ink barrels & paper bales
    for (let i = 0; i < 5; i++) {
      c.batch.cyl("darkIron", -94 + i * 1.1, hall.floorY, 148, 0.42, 0.42, 0.95, 0x2c3038, 10);
    }
    c.batch.box("trim", -78, hall.floorY + 0.4, 147, 2.0, 0.8, 1.4, 0xe8dec6);
    c.lamps.push({ x: -86, y: hall.floorY + 5, z: 143, color: 0xffb867, intensity: 28, dist: 26 });
    addFlame(c, -86, hall.floorY + 3.6, 143, 0.7);
    // Protest courtyard around (-64, 150)
    noticeBoard(c, -61, 152, -Math.PI / 2);
    c.batch.box("wood", -62, 2.15, 146, 2.4, 0.7, 1.5, 0x7a5534, 0.3);
    c.batch.box("trim", -62, 2.54, 146, 1.8, 0.08, 1.2, 0xf1e7cf, 0.3);
    const flyers: [number, number][] = [[EARTH_LM.unionPrint.x, EARTH_LM.unionPrint.z], [-59, 146.5], [-67.5, 156.5]];
    flyers.forEach(([fx, fz], i) => {
      c.spot({ id: `m0_flyer_${i}`, kind: "missionItem", world: 0, x: fx, y: c.gy(fx, fz) + 0.1, z: fz, label: "未发出的工会传单", refId: i, radius: 3.0 });
    });
    // Red strike banners strung overhead
    for (const sx of [-70, -74]) {
      c.batch.cyl("wood", sx, 1.8, 154, 0.09, 0.11, 5.2, 0x5b3d24, 8);
    }
    c.batch.box("clothRed", -72, 5.8, 154, 4.0, 0.06, 1.1, 0xffffff);
  }

  // -------------------------------------------------------------------------
  // Burned Button Mill Ruin (-126, 98) — ledger inside
  // -------------------------------------------------------------------------
  {
    const cx = -134, cz = 96;
    // Charred floor slab & broken walls with gaps
    c.batch.boxB("stone", cx, -1, cz, 34, 2.9, 30, 0x4c4642);
    c.obb({ x: cx, z: cz, w: 34, d: 30, y0: -2, y1: 1.9, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    const wallSegs: [number, number, number, number, number][] = [
      [cx - 16.5, cz - 8, 1.1, 11, 7.5], [cx - 16.5, cz + 9, 1.1, 9, 4.5],
      [cx + 16.5, cz - 11, 1.1, 6, 5.0], [cx + 16.5, cz + 10, 1.1, 7, 6.2],
      [cx - 9, cz - 14.5, 13, 1.1, 8.2], [cx + 9, cz - 14.5, 12, 1.1, 5.4],
      [cx - 10, cz + 14.5, 11, 1.1, 6.5], [cx + 11, cz + 14.5, 9, 1.1, 3.8],
    ];
    for (const [wx, wz, ww, wd, wh] of wallSegs) {
      c.batch.boxB("brick", wx, 1.9, wz, ww, wh, wd, 0x3b302c, 0, 2.4);
      c.obb({ x: wx, z: wz, w: ww, d: wd, y0: 1.9, y1: 1.9 + wh, yaw: 0, climbable: true, kind: "wall", surface: "brick" });
      // Jagged charred top bricks
      for (let k = 0; k < Math.max(ww, wd) / 1.4; k++) {
        const t = (k / (Math.max(ww, wd) / 1.4)) - 0.5;
        const bx = ww > wd ? wx + t * ww : wx;
        const bz = ww > wd ? wz : wz + t * wd;
        c.batch.box("brick", bx, 1.9 + wh + 0.25, bz, ww > wd ? 1.2 : wd, 0.5 + (k % 3) * 0.25, ww > wd ? wd : 1.2, 0x2c2421);
      }
    }
    // Collapsed roof trusses (charred diagonal beams)
    for (let i = -2; i <= 2; i++) {
      c.batch.box("wood", cx + i * 5.4, 5.2, cz, 0.42, 0.45, 30, 0x261e1a, 0, 0.42, i * 0.06);
    }
    // Smoldering embers & rubble (keep ledger spot (-126, 98) clear!)
    addFlame(c, cx - 9, 2.0, cz - 7, 1.1);
    addFlame(c, cx + 10, 2.0, cz + 8, 0.9);
    addFlame(c, cx - 6, 2.0, cz + 10, 0.7);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = 11 + (i % 3) * 2.5;
      const rx = cx + Math.cos(a) * rr, rz2 = cz + Math.sin(a) * rr;
      if (Math.hypot(rx - (-126), rz2 - 98) < 5) continue;
      c.batch.box("stone", rx, 2.2, rz2, 1.4 + (i % 3) * 0.5, 0.6 + (i % 2) * 0.5, 1.2, 0x3a332e, i);
    }
    c.spot({ id: "m0_ledger", kind: "missionItem", world: 0, x: -126, y: 2.05, z: 98, label: "火场残留的采购账本（m0_ledger）", radius: 3.4 });
  }

  // -------------------------------------------------------------------------
  // Chase Button Factory (-190, 124) & Sawtooth Hall & Smokestacks
  // -------------------------------------------------------------------------
  {
    const fx = EARTH_LM.chaseFactory.x, fz = EARTH_LM.chaseFactory.z;
    const by = 1.8;
    // Main sawtooth hall (OBB walkable roof ridges)
    const w = 48, d = 30, h = 12;
    c.batch.boxB("brick", fx, by - 3, fz, w, h + 3, d, 0x8e4b38, 0, 2.8);
    c.obb({ x: fx, z: fz, w, d, y0: by - 3, y1: by + h, yaw: 0, climbable: true, kind: "solid", surface: "brick" });
    c.mapFootprints.push({ x: fx, z: fz, w, d, h, yaw: 0 });
    // 6 sawtooth profile teeth (extruded along Z)
    const teeth = 6, tw = w / teeth;
    for (let t = 0; t < teeth; t++) {
      const tx = fx - w * 0.5 + t * tw + tw * 0.5;
      c.batch.extrudeProfile("slate", [[-tw * 0.5, 0], [tw * 0.36, 4.6], [tw * 0.5, 0]], tx, by + h, fz, d, 0x4d596b, 0);
      // North-light glass window on steep face
      c.batch.box("windowGlow", tx + tw * 0.36, by + h + 2.3, fz, 0.15, 4.0, d - 1.2, 0xffffff, 0);
      c.obb({ x: tx, z: fz, w: tw, d, y0: by + h - 0.2, y1: by + h + (t === 0 ? 0.5 : 2.4), yaw: 0, climbable: true, kind: "platform", surface: "slate" });
    }
    // Giant pearl button sign on front facade
    c.batch.cyl("trim", fx, by + 7.5 - 2.6, fz + d * 0.5 + 0.3, 3.2, 3.2, 0.4, 0xf2ead8, 32, 0, Math.PI / 2);
    c.batch.cyl("gold", fx, by + 7.5 - 2.8, fz + d * 0.5 + 0.32, 3.35, 3.35, 0.15, 0xd6b25c, 32, 0, Math.PI / 2);
    for (const [hx, hy] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
      c.batch.cyl("darkIron", fx + hx, by + 7.5 + hy - 0.14, fz + d * 0.5 + 0.72, 0.36, 0.36, 0.12, 0x2a241e, 12);
    }
    // Tall factory windows & loading dock doors
    for (let i = -5; i <= 5; i++) {
      c.batch.box("windowGlow", fx + i * 4.1, by + 7, fz + d * 0.5 + 0.06, 2.2, 4.2, 0.1, 0xffffff);
      c.batch.box("windowGlow", fx + i * 4.1, by + 7, fz - d * 0.5 - 0.06, 2.2, 4.2, 0.1, 0xffffff);
    }
    // Three towering brick smokestacks
    for (const [sx, sz, sh] of [[fx - 19, fz - 20, 40], [fx, fz - 21, 46], [fx + 19, fz - 20, 38]] as const) {
      c.batch.cyl("brick", sx, by, sz, 1.45, 2.6, sh, 0x7d3f2e, 16);
      c.batch.cyl("stone", sx, by + sh - 1.2, sz, 1.75, 1.55, 1.4, 0x5d4f45, 16);
      c.obb({ x: sx, z: sz, w: 4.2, d: 4.2, y0: by, y1: by + sh, yaw: 0, climbable: true, kind: "solid", surface: "brick" });
    }
    // Button sorting office annex with Norval outside
    victorianBuilding(c, { x: fx + 38, z: fz + 8, w: 16, d: 14, floors: 3, roofStyle: "mansard", wallColor: 0x7c3f31, shopFront: false });
    c.npcs.push({ x: fx + 36, z: fz + 18, questTag: "norval", name: "诺瓦尔·切斯", archetype: "detective", cloth: 0x2d3542, skin: 0xe0b89c });
    // Crates of buttons & shipping pallets in north yard (leave contract 1 patrol clear center)
    for (let i = 0; i < 10; i++) {
      const bx = fx + 22 + (i % 5) * 3.2, bz = fz + 26 + Math.floor(i / 5) * 3.4;
      c.batch.box("wood", bx, by + 0.6, bz, 1.6, 1.2, 1.4, 0x8b653e);
      c.obb({ x: bx, z: bz, w: 1.6, d: 1.4, y0: by, y1: by + 1.2, yaw: 0, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
    }
  }

  // -------------------------------------------------------------------------
  // Harbor, Piers, Customs House, Steamship, Crane Viewpoint
  // -------------------------------------------------------------------------
  {
    // Stone quay wall along port basin
    c.batch.boxB("stone", -180, -8, 214, 176, 9.8, 4, 0x7e786d);
    // Piers
    woodPier(c, -138, 212, 258, 11, 1.8);
    woodPier(c, -184, 212, 264, 13, 1.8);
    woodPier(c, -236, 212, 252, 10, 1.8);
    // Steamship moored along pier -184 (deck 1.8 flush with pier!)
    buildShip(c, -196, 242, 0, { len: 44, beam: 11.5, deckY: 1.8, keelY: -6.5, black: false, masts: 2 });
    // Extra cargo steamer further east
    buildShip(c, -126, 248, 0.08, { len: 38, beam: 10, deckY: 1.6, keelY: -6.0, black: false, masts: 2 });
    // Cargo stacks, barrels, harbor lamps on piers
    for (let i = 0; i < 14; i++) {
      const bx = -140 + (i % 2) * 3, bz = 218 + Math.floor(i / 2) * 5.2;
      c.batch.box("wood", bx, 1.8 + 0.65, bz, 1.5, 1.3, 1.5, i % 3 ? 0x8a6239 : 0x6c4c2c);
    }
    streetLamp(c, -136, 232); streetLamp(c, -186, 224); streetLamp(c, -186, 252); streetLamp(c, -234, 236);
    // Customs house & clock tower (-176, 190) — porch at (-176, 196) for contract 3
    victorianBuilding(c, { x: -176, z: 180, w: 26, d: 16, floors: 3, roofStyle: "mansard", wallColor: 0x8b6a52, shopFront: false });
    clockTower(c, -188, 172, 30, 0x8f775e);
    c.batch.box("stone", -176, 1.82, 196, 22, 0.12, 10, 0xbdb19c);

    // Steel harbor crane with switchback stairs to craneView top (-222, 206)
    const crX = EARTH_LM.craneView.x, crZ = EARTH_LM.craneView.z;
    const deck = switchbackTower(c, crX, crZ, 1.8, 28, { mat: "darkIron", color: 0x5c3b2e, deckMat: "wood" });
    // Crane jib boom + cables + hook
    c.batch.box("darkIron", crX, 32.5, crZ, 1.4, 8.5, 1.4, 0x6e4230);
    c.batch.box("darkIron", crX, 37, crZ - 12, 1.0, 0.9, 28, 0x6e4230, 0.22);
    c.batch.cyl("darkIron", crX, 16, crZ - 24, 0.04, 0.04, 21, 0x222222, 5);
    c.batch.box("darkIron", crX, 15.2, crZ - 24, 1.4, 1.2, 1.4, 0x2c2c30); // cargo hook block
    placeViewpointSafe(c, "view_e_3", "港口巨型吊机之巅", crX, crZ + 2.8, deck.deckY);
  }

  // -------------------------------------------------------------------------
  // Avilion Estate (-172, -176): mansion, belvedere tower, maze, greenhouse,
  // graveyard, coach house attic with Alex, Reenie on kitchen porch
  // -------------------------------------------------------------------------
  {
    const ax = EARTH_LM.avilion.x, az = EARTH_LM.avilion.z;
    // Central mansion + wings (gothic revival grey stone & brick with mansard slate)
    const man = victorianBuilding(c, { x: ax, z: az - 4, w: 36, d: 22, floors: 4, roofStyle: "mansard", wallColor: 0x9c8f7c, trimColor: 0xdcd1ba, roofColor: 0x3c4557 });
    victorianBuilding(c, { x: ax - 27, z: az + 4, w: 18, d: 28, floors: 3, roofStyle: "gable", wallColor: 0x948675, trimColor: 0xd8ccb4 });
    victorianBuilding(c, { x: ax + 27, z: az + 4, w: 18, d: 28, floors: 3, roofStyle: "gable", wallColor: 0x948675, trimColor: 0xd8ccb4 });
    // Stone terrace stylobate + neoclassical portico + pediment + grand steps (all grounded)
    const portZ = az + 10.5;
    const terraceY = Math.max(c.gy(ax, portZ), man.baseY) + 0.28;
    c.batch.boxB("stone", ax, terraceY - 6, portZ + 1, 36, 6, 8.6, 0xcfc3ad, 0, 3.2, 0.85);
    c.obb({ x: ax, z: portZ + 1, w: 36, d: 8.6, y0: terraceY - 6, y1: terraceY, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    for (let i = -3; i <= 3; i++) {
      c.batch.boxB("stone", ax + i * 4.4, terraceY, portZ, 1.45, 0.35, 1.45, 0xe4dac4);
      c.batch.cyl("stone", ax + i * 4.4, terraceY + 0.35, portZ, 0.56, 0.64, 11.0, 0xe4dac4, 14);
      c.batch.box("trim", ax + i * 4.4, terraceY + 11.48, portZ, 1.35, 0.26, 1.35, 0xe8decb);
    }
    const entY = terraceY + 11.61;
    c.batch.boxB("stone", ax, entY, portZ - 0.3, 34, 1.25, 6.2, 0xd8ccb2);
    c.batch.gableRoof("stone", ax, entY + 1.25, portZ - 0.3, 34, 3.4, 6.4, 0xcdc1aa, 0, 0.3);
    c.obb({ x: ax, z: portZ - 0.3, w: 34, d: 6.2, y0: entY, y1: entY + 1.25, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    const frontEdgeZ = portZ + 5.3;
    const gSouth = c.gy(ax, frontEdgeZ + 3.5);
    const rise = terraceY - gSouth;
    if (rise > 0.25 && rise < 6) {
      const nS = Math.max(2, Math.ceil(rise / 0.32));
      stairs(c, ax, gSouth, frontEdgeZ + nS * 0.46 + 0.3, 0, -1, 8.4, rise / nS, 0.46, nS, "stone", 0xd2c6ae, true);
    }
    // Corner gothic belvedere clock tower -> view_e_2
    const galY = clockTower(c, ax, az - 20, 42, 0xa3957f);
    placeViewpointSafe(c, "view_e_2", "阿维隆庄园尖塔", ax, az - 20, galY);
    // Gargoyle-ish finials & warm estate lamps
    for (const [lx, lz] of [[-14, 12], [14, 12], [-38, 20], [38, 20], [0, 26]]) streetLamp(c, ax + lx, az + lz);

    // Perimeter iron fence & stone piers (open gates south & north-east)
    const minX = ax - 56, maxX = ax + 56, minZ = az - 50, maxZ = az + 52;
    const fenceRun = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / 3.2));
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) * 0.5;
        const ax0 = x0 + (x1 - x0) * t0, az0 = z0 + (z1 - z0) * t0;
        const ax1 = x0 + (x1 - x0) * t1, az1 = z0 + (z1 - z0) * t1;
        const mx = x0 + (x1 - x0) * tm, mz = z0 + (z1 - z0) * tm;
        const ga = c.gy(ax0, az0), gb = c.gy(ax1, az1), gm = Math.min(ga, gb);
        const segLen = Math.hypot(ax1 - ax0, az1 - az0);
        c.batch.boxB("stone", ax0, ga - 0.4, az0, 0.46, 1.85, 0.46, 0x9a8f7c, yaw);
        c.batch.box("darkIron", mx, gm + 1.34, mz, 0.06, 0.07, segLen + 0.06, 0x23262c, yaw);
        c.batch.box("darkIron", mx, gm + 0.42, mz, 0.06, 0.07, segLen + 0.06, 0x23262c, yaw);
        for (let k = 1; k <= 4; k++) {
          const tk = k / 5;
          const px = ax0 + (ax1 - ax0) * tk, pz = az0 + (az1 - az0) * tk;
          const gp = c.gy(px, pz);
          const topP = Math.max(gm + 1.38, gp + 1.2);
          c.batch.boxB("darkIron", px, Math.min(gp, gm + 0.35), pz, 0.035, topP - Math.min(gp, gm + 0.35), 0.035, 0x2b2f36, yaw);
        }
        c.obb({ x: mx, z: mz, w: 0.36, d: segLen, y0: gm - 0.3, y1: gm + 1.45, yaw, climbable: true, kind: "parapet", surface: "metal" });
      }
      c.batch.boxB("stone", x1, c.gy(x1, z1) - 0.4, z1, 0.46, 1.85, 0.46, 0x9a8f7c, yaw);
    };
    fenceRun(minX, maxZ, -134, maxZ);
    fenceRun(-124, maxZ, maxX, maxZ);
    fenceRun(minX, minZ, minX, maxZ);
    fenceRun(maxX, minZ, maxX, az - 4);
    fenceRun(maxX, az + 8, maxX, maxZ);

    // Hedge maze to the east of mansion
    const mx0 = ax + 44, mz0 = az - 24;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        if ((row + col) % 3 === 0) continue;
        hedgeRow(c, mx0 + col * 6, mz0 + row * 6, 4.6, 1.4);
      }
    }
    // Greenhouse (glass walls & glass gable roof, ferns inside) west of mansion
    {
      const gx = ax - 44, gz = az + 32, gy = c.gy(gx, gz);
      c.batch.box("glass", gx, gy + 2.2, gz, 16, 4.4, 10, 0xffffff, 0, 2);
      c.batch.gableRoof("glass", gx, gy + 4.4, gz, 16, 3.2, 10, 0xffffff, 0, 0.2);
      for (const sx of [-8, -4, 0, 4, 8]) c.batch.box("darkIron", gx + sx, gy + 2.2, gz, 0.14, 4.4, 10.2, 0x2c3a30);
      for (let i = 0; i < 8; i++) c.batch.sphere("foliage", gx - 6 + (i % 4) * 4, gy + 1.2, gz - 2.5 + Math.floor(i / 4) * 5, 1.2, 1.3, 1.2, 0x3f7039, 8);
      c.obb({ x: gx, z: gz, w: 16, d: 10, y0: gy, y1: gy + 0.2, yaw: 0, climbable: false, kind: "platform", surface: "stone" });
    }
    // Family graveyard north of mansion (stone crosses & memorial obelisks, gravel)
    const gyX = ax - 20, gyZ = az - 40;
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 5; k++) {
        const gx = gyX + k * 3.6, gz = gyZ - r * 4;
        const gyy = c.gy(gx, gz);
        c.batch.box("stone", gx, gyy + 0.7, gz, 0.75, 1.4, 0.2, 0xb5ad9c);
        c.batch.box("stone", gx, gyy + 0.95, gz, 1.15, 0.2, 0.22, 0xb5ad9c);
        c.batch.box("foliage", gx, gyy + 0.12, gz + 0.9, 1.0, 0.24, 1.5, 0x465838);
      }
    }
    obeliskOrMonument(c, gyX + 7, gyZ + 4, 7.5);

    // Oak trees & hay carts on estate lawn
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const rr = 62 + (i % 3) * 8;
      const tx = ax + Math.cos(a) * rr, tz = az + Math.sin(a) * rr;
      oakTree(c, tx, tz, 1.0 + (i % 3) * 0.18);
    }
    hayCart(c, ax + 18, az + 24, 0.4);
    hayCart(c, ax - 12, az + 22, 0);
    tallGrass(c, ax - 34, az + 18, 7);
    tallGrass(c, ax + 32, az + 34, 8);

    // Reenie on kitchen porch (east wing south side)
    c.npcs.push({ x: ax + 18, z: az + 20, questTag: "reenie", name: "雷妮", archetype: "civilianF", cloth: 0x6e4d3b, skin: 0xe8c4ab });
    // Kitchen door warm awning over Reenie
    c.batch.box("wood", ax + 18, 5.2, az + 16.5, 6, 0.25, 3, 0x5b3d24);
    c.batch.box("lampGlow", ax + 18, 4.9, az + 17.2, 0.4, 0.35, 0.4, 0xffd28a);
    c.lamps.push({ x: ax + 18, y: 4.6, z: az + 18, color: 0xffb868, intensity: 24, dist: 20 });

    // Avilion Coach House (-126, -148) — enterable hall with mezzanine loft & Alex
    const coachX = EARTH_LM.avilionCoach.x, coachZ = EARTH_LM.avilionCoach.z;
    const hall = enterableHall(c, { x: coachX, z: coachZ, w: 22, d: 22, h: 9.5, wallMat: "brick", wallColor: 0x8b5443, roofColor: 0x465163, doors: ["s", "w", "e"], mezzanine: true, skylight: 6 });
    // Mezzanine interior coords: mezW = 18, mz local = -d*0.5 + 4.45 = -6.55
    const loftY = hall.floorY + 4.4;
    const alexZ = coachZ - 6.2, alexX = coachX + 3.2;
    // Writing desk, lantern, cot and books on loft
    c.batch.box("wood", alexX, loftY + 0.42, alexZ - 1.1, 2.2, 0.08, 1.1, 0x6b4729);
    for (const sx of [-1, 1]) for (const sz of [-0.45, 0.45]) c.batch.box("wood", alexX + sx, loftY + 0.2, alexZ - 1.1 + sz, 0.08, 0.4, 0.08, 0x4c301a);
    c.batch.box("trim", alexX - 0.3, loftY + 0.5, alexZ - 1.1, 0.6, 0.08, 0.8, 0xefe5cb);
    c.batch.box("lampGlow", alexX + 0.7, loftY + 0.85, alexZ - 1.2, 0.22, 0.32, 0.22, 0xffd58a);
    c.batch.box("wood", coachX - 4, loftY + 0.25, alexZ - 1.5, 2.2, 0.5, 1.2, 0x6e4b2e); // cot
    c.batch.box("trim", coachX - 4, loftY + 0.52, alexZ - 1.5, 2.0, 0.12, 1.1, 0xd8cfc0); // blanket
    c.lamps.push({ x: alexX, y: loftY + 1.8, z: alexZ - 1, color: 0xffb45e, intensity: 32, dist: 26 });
    addFlame(c, coachX - 2, loftY + 1.3, alexZ - 1.8, 0.4);
    c.npcs.push({ x: alexX, z: alexZ + 0.2, y: loftY, questTag: "alex", name: "亚历克斯·托马斯", archetype: "detective", cloth: 0x6b5339, skin: 0xe5bfa3 });
    // Typewriter outside coach house near yard
    typewriterAnchor(c, "tw_2", coachX + 14.5, coachZ + 12, "马车房院落打字机");
    hayCart(c, coachX - 15, coachZ + 13, Math.PI / 2);
    laundryCart(c, coachX + 13, coachZ - 13, 0);
    oakTree(c, coachX - 18, coachZ - 14, 1.1);
    oakTree(c, coachX + 20, coachZ + 20, 1.2);
  }

  // -------------------------------------------------------------------------
  // Street story NPCs: Myra, Laura (street), Cafe (blue door cafe at (-32, 144))
  // -------------------------------------------------------------------------
  {
    // Blue Door Cafe (front yard at (-22, 132) kept clear)
    const cx = -35, cz = 143;
    victorianBuilding(c, { x: cx, z: cz, w: 15, d: 13, floors: 3, roofStyle: "mansard", wallColor: 0x7b4c3d, shopFront: true, name: "蓝门咖啡馆" });
    // Sidewalk bistro tables & parasols east of cafe
    for (let i = 0; i < 3; i++) {
      const tx = -26 + i * 2.8, tz = 148.5;
      if (Math.hypot(tx + 22, tz - 132) < 8) continue;
      c.batch.cyl("wood", tx, 1.8, tz, 0.5, 0.5, 0.75, 0x5a3c25, 10);
      c.batch.cyl("darkIron", tx, 1.8, tz, 0.06, 0.06, 2.5, 0x222222, 6);
      c.batch.cone("clothRed", tx, 4.0, tz, 1.4, 0.7, 0x9b2d31, 10);
    }
    // Street gas lamps around cafe & Myra
    streetLamp(c, -19, 139); streetLamp(c, -31, 126);
    // West remaining lots in block (-27, 135) away from cafe
    victorianBuilding(c, { x: -39, z: 121, w: 10, d: 10, floors: 3, roofStyle: "hip", wallColor: 0x8c5d48 });
    // Block (-81, 135) extra west building away from print room & flyers
    victorianBuilding(c, { x: -94, z: 123, w: 12, d: 10, floors: 3, roofStyle: "gable", wallColor: 0x946b52, shopFront: true });

    c.npcs.push({ x: -24, z: 126, questTag: "myra", name: "迈拉·斯特吉斯", archetype: "civilianF", cloth: 0x8b3a42, skin: 0xe8c1a6 });
    c.npcs.push({ x: -14, z: 122, questTag: "laura", name: "劳拉·切斯", archetype: "civilianF", cloth: 0xeee8dc, skin: 0xf0cbb2 });
    typewriterAnchor(c, "tw_0", EARTH_LM.startTypewriter.x, EARTH_LM.startTypewriter.z, "圣克莱尔街角绿色台灯打字机");
    // Newspaper kiosk / bookstall by bridge approach (m7_notebook_1 area)
    noticeBoard(c, 67, earthRiverZ(54) + 34, 0);
    hayCart(c, -6, earthRiverZ(0) + 20, Math.PI / 2);
  }

  // -------------------------------------------------------------------------
  // Griffen HQ (124, -112), Griffen Mill (168, -146), east tower for contract 11
  // -------------------------------------------------------------------------
  {
    const hx = EARTH_LM.griffenHQ.x, hz = EARTH_LM.griffenHQ.z;
    const hq = victorianBuilding(c, { x: hx, z: hz, w: 34, d: 28, floors: 7, roofStyle: "flat", wallColor: 0x6d655b, trimColor: 0xc8bca4, roofColor: 0x3d4552, fireEscape: true, name: "格里芬总部" });
    // Art deco vertical pilasters & gold eagle crest
    for (let i = -4; i <= 4; i++) c.batch.box("stone", hx + i * 3.5, hq.baseY + 13, hz + 14.3, 0.55, 24, 0.5, 0xb5a88f);
    c.batch.box("gold", hx, hq.baseY + 23.4, hz + 14.6, 3.6, 1.4, 0.3, 0xd8ae4c);
    // Rooftop boardroom pavilion (glass + brass frame) & contract table
    const topY = hq.topY;
    c.batch.box("glass", hx - 5, topY + 1.6, hz - 5, 11, 3.2, 8, 0xffffff);
    c.batch.box("darkIron", hx - 5, topY + 3.3, hz - 5, 11.6, 0.2, 8.6, 0x2c3036);
    c.obb({ x: hx - 5, z: hz - 5, w: 11, d: 8, y0: topY, y1: topY + 3.4, yaw: 0, climbable: true, kind: "solid", surface: "glass", blocksSight: false });
    // Contract table on open terrace
    const tcx = hx + 7, tcz = hz + 4;
    c.batch.box("wood", tcx, topY + 0.78, tcz, 4.2, 0.12, 2.0, 0x4d2f1d);
    for (const sx of [-1.8, 1.8]) for (const sz of [-0.8, 0.8]) c.batch.box("wood", tcx + sx, topY + 0.38, tcz + sz, 0.12, 0.75, 0.12, 0x3a2315);
    placeFreeSpotOnPlatform(c, "m2_contract", "格里芬抵押契约副本", tcx, tcz + 1.8, topY);
    placeFreeSpotOnPlatform(c, "m2_photo_target", "董事会窗内密会速记（也可用相机拍摄总部）", tcx + 4.8, tcz, topY);
    c.lamps.push({ x: tcx, y: topY + 3.5, z: tcz, color: 0xffd58a, intensity: 26, dist: 24 });
    // HQ ground guards
    c.guards.push(
      { x: hx - 20, z: hz + 17, archetype: "police", kind: "guard", patrol: [[hx - 20, hz + 17], [hx + 20, hz + 17], [hx + 20, hz + 22], [hx - 20, hz + 22]], hasLantern: true },
      { x: hx - 21, z: hz - 16, archetype: "detective", kind: "guard", stationary: true },
    );

    // Griffen Textile Mill & East Tower (contract 11 at (188, -146))
    victorianBuilding(c, { x: 164, z: -152, w: 44, d: 26, floors: 5, roofStyle: "flat", wallColor: 0x8b4636, fireEscape: true });
    victorianBuilding(c, { x: 188, z: -146, w: 12, d: 12, floors: 6, roofStyle: "flat", wallColor: 0x7d3e2f, trimColor: 0xd0c2a6, fireEscape: true });
    // External stairs on east tower north side for non-climbers
    const et = c.physics.groundHeightAt(188, -146, 30, 8, c.mask());
    stairs(c, 181, c.gy(181, -139), -137, 0, -1, 2.4, (et - c.gy(181, -139)) / 56, 0.42, 56, "darkIron", 0x3a404a, false);
    const galY = clockTower(c, 142, -126, 36, 0x9a876e);
    placeViewpointSafe(c, "view_e_4", "格里芬纺织厂钟楼", 142, -126, galY);
    // Mill tall smokestack
    c.batch.cyl("brick", 182, 1.8, -166, 1.2, 2.1, 38, 0x7e3c2b, 16);
    c.obb({ x: 182, z: -166, w: 3.4, d: 3.4, y0: 1.8, y1: 39.8, yaw: 0, climbable: true, kind: "solid", surface: "brick" });
    c.guards.push(
      { x: 136, z: -96, archetype: "police", kind: "guard", patrol: [[136, -96], [154, -104], [134, -118]] },
      { x: 160, z: -130, archetype: "bruiser", kind: "guard", patrol: [[160, -130], [176, -132]] },
    );
  }

  // -------------------------------------------------------------------------
  // St. Clair Stone Bridge with Repair Scaffolding & DANGER Barricades
  // -------------------------------------------------------------------------
  {
    const bx = 54, rz = earthRiverZ(bx);
    const deckY = 3.2;
    // Main deck slab spanning river
    const spanLen = 56; // z from rz-28 to rz+28
    c.batch.box("stone", bx, deckY - 0.55, rz, 16.5, 1.1, spanLen, 0xa79c86, 0, 3.2);
    c.obb({ x: bx, z: rz, w: 16.5, d: spanLen, y0: deckY - 1.1, y1: deckY, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    // Cobble roadway surface on deck
    c.batch.box("cobble", bx, deckY + 0.02, rz, 14, 0.05, spanLen, 0xffffff, 0, 3.5);
    // Stone arch piers in river & arch voussoir rings (walkable riverbanks under bridge)
    for (const pz of [rz - 17, rz, rz + 17]) {
      for (const px of [bx - 6.5, bx + 6.5]) {
        c.batch.boxB("stone", px, -11, pz, 3.2, 13.4, 3.2, 0x8d8371);
      }
    }
    // Parapets (west side continuous, east side interrupted by repair gap)
    for (let s = -3; s <= 3; s++) {
      const pz = rz + s * 7.5;
      // West parapet
      c.batch.box("stone", bx - 7.9, deckY + 0.55, pz, 0.6, 1.1, 7.1, 0xb8ad96);
      c.obb({ x: bx - 7.9, z: pz, w: 0.6, d: 7.1, y0: deckY, y1: deckY + 1.1, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });
      // East parapet only outer segments
      if (Math.abs(s) >= 2) {
        c.batch.box("stone", bx + 7.9, deckY + 0.55, pz, 0.6, 1.1, 7.1, 0xb8ad96);
        c.obb({ x: bx + 7.9, z: pz, w: 0.6, d: 7.1, y0: deckY, y1: deckY + 1.1, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });
      }
    }
    // Approach ramps at both ends (bank y=1.8 -> deck 3.2)
    stairs(c, bx, 1.8, rz + 28, 0, -1, 16, 0.2, 0.85, 7, "stone", 0xaba08a, true);
    stairs(c, bx, 1.8, rz - 28, 0, 1, 16, 0.2, 0.85, 7, "stone", 0xaba08a, true);

    // Yellow-black DANGER barricades on east lane (vaultable! height 1.05m)
    for (let i = -2; i <= 2; i++) {
      const bzz = rz + i * 3.4;
      c.batch.box("darkIron", bx + 3.6, deckY + 0.55, bzz, 0.35, 1.1, 3.0, 0xe2b62c);
      for (let st = -1; st <= 1; st++) c.batch.box("darkIron", bx + 3.78, deckY + 0.55, bzz + st * 0.9, 0.03, 0.9, 0.42, 0x1b1b1b, 0.35);
      c.obb({ x: bx + 3.6, z: bzz, w: 0.4, d: 3.0, y0: deckY, y1: deckY + 1.05, yaw: 0, climbable: true, kind: "parapet", surface: "wood" });
    }
    // Wooden scaffolding & planks on east side + repair crane & lamp
    for (let zz = rz - 14; zz <= rz + 14; zz += 7) {
      for (const sx of [bx + 8.6, bx + 11.2]) {
        c.batch.box("wood", sx, deckY - 4.5, zz, 0.22, 13, 0.22, 0x7b5836);
      }
      c.batch.box("wood", bx + 9.9, deckY - 1.5, zz, 3.2, 0.12, 0.22, 0x8b653f);
      c.batch.box("wood", bx + 9.9, deckY + 1.2, zz, 3.2, 0.12, 0.22, 0x8b653f);
    }
    c.batch.box("wood", bx + 9.9, deckY - 0.15, rz, 2.8, 0.14, 30, 0x8a623c);
    c.obb({ x: bx + 9.9, z: rz, w: 2.8, d: 30, y0: deckY - 0.3, y1: deckY - 0.08, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
    streetLamp(c, bx - 6.8, rz + 22);
    streetLamp(c, bx - 6.8, rz - 22);
    // Hay cart moored below bridge on east riverbank sandbar for dramatic leap
    hayCart(c, bx + 18, earthRiverZ(bx + 18) + 8, 0.3);

    // Three Laura notebook hiding spots (bridge deck near barricade + riverside + kiosk yard)
    c.spot({ id: "m7_notebook_0", kind: "missionItem", world: 0, x: bx + 5.4, y: deckY, z: rz + 4.2, label: "劳拉藏下的练习本（一）· 路障旁", radius: 3.4 });
    c.spot({ id: "m7_notebook_1", kind: "missionItem", world: 0, x: 66, y: c.gy(66, rz + 34), z: rz + 34, label: "劳拉藏下的练习本（二）· 桥头书报亭", radius: 3.4 });
    c.spot({ id: "m7_notebook_2", kind: "missionItem", world: 0, x: 36, y: c.gy(36, earthRiverZ(36) + 22), z: earthRiverZ(36) + 22, label: "劳拉藏下的练习本（三）· 河峡旧步道", radius: 3.4 });

    // Secondary timber footbridge at x = -54 for loop connectivity
    const fx = -54, frz = earthRiverZ(fx);
    c.batch.box("wood", fx, 2.2, frz, 9, 0.4, 56, 0x7b5838, 0, 2.4);
    c.obb({ x: fx, z: frz, w: 9, d: 56, y0: 1.6, y1: 2.4, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
    stairs(c, fx, 1.8, frz + 28, 0, -1, 8.5, 0.1, 0.8, 6, "wood", 0x8a6440, true);
    stairs(c, fx, 1.8, frz - 28, 0, 1, 8.5, 0.1, 0.8, 6, "wood", 0x8a6440, true);
    for (let pz = frz - 20; pz <= frz + 20; pz += 10) {
      c.batch.box("wood", fx - 4.1, 2.9, pz, 0.18, 1.1, 9, 0x5d4026);
      c.batch.box("wood", fx + 4.1, 2.9, pz, 0.18, 1.1, 9, 0x5d4026);
    }
  }

  // -------------------------------------------------------------------------
  // Promenade quest spots, stalkers, dead drop, cafe intel
  // -------------------------------------------------------------------------
  {
    // Dead letter box & bench at (-6, -60)
    mailBox(c, -6.8, -60.5, 0x2f4b38);
    c.spot({ id: "m3_deadDrop", kind: "missionItem", world: 0, x: -5.6, y: c.gy(-5.6, -60), z: -60, label: "信使死信箱里的密会记录", radius: 3.2 });
    bench(c, -9, -64, 0);
    // Grey-fedora courier for Chapter IV tail (controlled along promenade route during tail)
    c.guards.push({ id: "courier", questTag: "courier", x: 118, z: -86, archetype: "detective", kind: "guard", stationary: true, cloth: 0x6b6254, name: "灰呢帽信使" });
    // Two private detectives stalking near Old Port north lane (m3_stalker)
    c.guards.push(
      { id: "m3_stalker_0", questTag: "m3_stalker", x: -38, z: 118, archetype: "detective", kind: "guard", patrol: [[-38, 118], [-30, 116], [-36, 124]], cloth: 0x3b322b },
      { id: "m3_stalker_1", questTag: "m3_stalker", x: -26, z: 114, archetype: "detective", kind: "guard", patrol: [[-26, 114], [-18, 114], [-24, 120]], cloth: 0x35383e },
    );
    mailBox(c, -48, 118.5, 0x8f2328);
    c.spot({ id: "m3_intel_cache", kind: "missionItem", world: 0, x: -48, y: c.gy(-48, 119.8), z: 119.8, label: "侦探的监视名册（红邮筒后）", radius: 3.2 });
    hayCart(c, -35, 112.5, Math.PI / 2);
    tallGrass(c, -42, 114, 4.5);
  }

  // -------------------------------------------------------------------------
  // Newspaper Building (77, 142), archive iron chests, bookstall yard
  // -------------------------------------------------------------------------
  {
    const nb = victorianBuilding(c, { x: 77, z: 142, w: 20, d: 18, floors: 4, roofStyle: "flat", wallColor: 0x8f8170, trimColor: 0xddd2bc, fireEscape: true, name: "圣克莱尔日报" });
    // Printing press annex (low flat roof adjacent west — serves contract 9 & archive chests)
    c.batch.box("gold", 77, nb.baseY + 13.5, 151.2, 1.2, 1.2, 0.4, 0xe0b64e);
    // Bookstall kiosk & yard around (68, 124) & (85, 124)
    c.batch.box("wood", 72, 1.8 + 1.3, 122, 4.6, 2.6, 3.2, 0x4d3522);
    c.batch.gableRoof("slate", 72, 4.4, 122, 5.2, 1.4, 3.8, 0x3e4858, 0, 0.3);
    c.obb({ x: 72, z: 122, w: 4.6, d: 3.2, y0: 1.8, y1: 4.4, yaw: 0, climbable: true, kind: "solid", surface: "wood" });
    noticeBoard(c, 65, 126, 0);
    noticeBoard(c, 89, 124, Math.PI / 2);
    c.spot({ id: "m7_chest_0", kind: "chest", world: 0, x: 66, y: 1.8, z: 124, label: "档案铁函（一）· 电报底稿", refId: 901, radius: 3.2 });
    c.spot({ id: "m7_chest_1", kind: "chest", world: 0, x: 85, y: 1.8, z: 124, label: "档案铁函（二）· 警方询问记录", refId: 902, radius: 3.2 });
    streetLamp(c, 63, 128); streetLamp(c, 88, 128);
    laundryCart(c, 91, 150, 0.2);
  }

  // -------------------------------------------------------------------------
  // Rail Yards (214, 86), Boxcars, Warehouses, Water Tower (238, 48) & view_e_5
  // -------------------------------------------------------------------------
  {
    for (const tx of [198, 208, 218]) {
      // Ballast bed
      c.batch.box("stone", tx, 1.86, 100, 4.6, 0.14, 164, 0x5f5a52, 0, 3);
      for (let z = 20; z <= 180; z += 2.2) {
        c.batch.box("wood", tx, 1.98, z, 2.8, 0.12, 0.28, 0x4d3826);
      }
      for (const rx of [tx - 0.75, tx + 0.75]) c.batch.box("metal", rx, 2.08, 100, 0.09, 0.12, 162, 0x9aa0a8);
    }
    // Boxcars on tracks (walkable roofs via side steps / ladders)
    const boxCar = (x: number, z: number, color: number) => {
      const y = 2.1;
      c.batch.box("darkIron", x, y + 0.45, z, 2.7, 0.3, 12.4, 0x2b2e33);
      c.batch.box("wood", x, y + 2.25, z, 3.0, 3.2, 12, color, 0, 2.4);
      c.batch.box("slate", x, y + 3.95, z, 3.15, 0.22, 12.2, 0x454a52);
      for (const wx of [-1.05, 1.05]) for (const wz of [-4.2, -2.6, 2.6, 4.2]) {
        c.batch.cyl("darkIron", x + wx, y + 0.02, z + wz, 0.42, 0.42, 0.22, 0x1d1f22, 12, 0, 0, Math.PI / 2);
      }
      c.obb({ x, z, w: 3.05, d: 12.1, y0: y, y1: y + 4.06, yaw: 0, climbable: true, kind: "solid", surface: "wood" });
      // End ladder rungs visual
      c.batch.cyl("darkIron", x + 1.56, y, z - 1, 0.03, 0.03, 4.1, 0x222222, 6);
      c.batch.cyl("darkIron", x + 1.56, y, z + 1, 0.03, 0.03, 4.1, 0x222222, 6);
    };
    const carCols = [0x7a362b, 0x5d3d2b, 0x4f3f33, 0x6e2f28, 0x394652];
    for (let i = 0; i < 9; i++) boxCar(i % 2 === 0 ? 198 : 218, 38 + i * 15, carCols[i % carCols.length]);
    for (let i = 0; i < 3; i++) boxCar(208, 124 + i * 14, carCols[(i + 2) % carCols.length]);

    // Warehouses flanking tracks
    victorianBuilding(c, { x: 184, z: 146, w: 18, d: 24, floors: 2, roofStyle: "gable", wallColor: 0x7e4b38, fireEscape: true });
    victorianBuilding(c, { x: 184, z: 40, w: 16, d: 20, floors: 2, roofStyle: "flat", wallColor: 0x8d6e54 });

    // Water tower (238, 48) — timber legs, redwood tank, catwalk at y=24 & view_e_5
    const wx = EARTH_LM.waterTower.x, wz = EARTH_LM.waterTower.z;
    const catY = 24;
    for (const [sx, sz] of [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) {
      c.batch.box("wood", wx + sx, (catY - 2) * 0.5 + 1.8, wz + sz, 0.5, catY, 0.5, 0x5d3f26);
    }
    for (let lvl = 1; lvl <= 4; lvl++) {
      const ly = lvl * 5.2;
      c.batch.box("wood", wx, ly, wz - 4.2, 8.8, 0.24, 0.24, 0x6b482c);
      c.batch.box("wood", wx, ly, wz + 4.2, 8.8, 0.24, 0.24, 0x6b482c);
      c.batch.box("wood", wx - 4.2, ly, wz, 0.24, 0.24, 8.8, 0x6b482c);
      c.batch.box("wood", wx + 4.2, ly, wz, 0.24, 0.24, 8.8, 0x6b482c);
    }
    // Catwalk platform (square outer 14x14 OBB so ring around tank walkable; tank cylinder OBB above)
    c.batch.box("wood", wx, catY - 0.2, wz, 14, 0.4, 14, 0x7a5534, 0, 2.2);
    c.obb({ x: wx, z: wz, w: 14, d: 14, y0: catY - 0.4, y1: catY, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
    c.batch.cyl("wood", wx, catY, wz, 5.2, 5.2, 7.5, 0x8c4936, 24);
    for (const hy of [1, 3, 5.2, 7]) c.batch.cyl("darkIron", wx, catY + hy, wz, 5.3, 5.3, 0.16, 0x2c3036, 24);
    c.batch.cone("slate", wx, catY + 7.5, wz, 5.6, 2.4, 0x3c4452, 24);
    c.obb({ x: wx, z: wz, w: 9.5, d: 9.5, y0: catY, y1: catY + 7.6, yaw: 0, climbable: true, kind: "solid", surface: "wood" });
    c.roofRecords.push({ x: wx, y: catY, z: wz, w: 14, d: 14 });
    // Switchback stairs up to catwalk (ends at y=catY, positioned adjacent so catwalk connects!)
    switchbackTower(c, wx + 12.6, wz, 1.8, catY, { mat: "wood", color: 0x6b482c, deckMat: "wood", buildDeck: false });
    // Bridge catwalk connecting stairs top to water tower catwalk
    c.batch.box("wood", wx + 7.4, catY - 0.15, wz, 3.2, 0.3, 5.2, 0x7d5735);
    c.obb({ x: wx + 7.4, z: wz, w: 3.4, d: 5.2, y0: catY - 0.3, y1: catY, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
    placeViewpointSafe(c, "view_e_5", "铁路水塔环形栈道", wx - 6.2, wz + 4.5, catY);
    hayCart(c, wx - 12, wz + 8, 0);

    typewriterAnchor(c, "tw_4", 190, 78, "铁路货场值班室打字机");
  }

  // -------------------------------------------------------------------------
  // Hooverville Shantytown (272, 138): tin shacks, campfires, laundry, soup line
  // -------------------------------------------------------------------------
  {
    const hx = EARTH_LM.hooverville.x, hz = EARTH_LM.hooverville.z;
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 5; col++) {
        const sx = hx - 28 + col * 13 + (rng() - 0.5) * 3;
        const sz = hz - 24 + r * 12 + (rng() - 0.5) * 3;
        if (Math.hypot(sx - hx, sz - hz) < 9) continue; // central fire circle clear
        const sy = c.gy(sx, sz);
        const w = 5.5 + rng() * 2.4, d = 4.6 + rng() * 2.2, h = 2.6 + rng() * 1.2;
        const tint = [0x8a8d90, 0x7b6c58, 0x6c757d, 0x9b8b70][Math.floor(rng() * 4)];
        c.batch.box("metal", sx, sy + h * 0.5, sz, w, h, d, tint, (rng() - 0.5) * 0.14, 2.2);
        c.batch.box("wood", sx, sy + h + 0.12, sz, w + 0.5, 0.14, d + 0.5, 0x5c432c, (rng() - 0.5) * 0.1);
        c.obb({ x: sx, z: sz, w, d, y0: sy, y1: sy + h + 0.2, yaw: 0, climbable: true, kind: "solid", surface: "wood", blocksSight: true });
      }
    }
    // Central bonfire & soup cauldron
    addFlame(c, hx, c.gy(hx, hz), hz, 1.5);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.batch.sphere("stone", hx + Math.cos(a) * 1.8, c.gy(hx, hz) + 0.2, hz + Math.sin(a) * 1.8, 0.4, 0.3, 0.4, 0x777068, 7);
    }
    c.batch.cyl("darkIron", hx + 3, c.gy(hx + 3, hz), hz, 0.7, 0.55, 0.9, 0x26292e, 12);
    // Laundry lines with colorful cloth between shacks
    for (let i = 0; i < 6; i++) {
      const lx = hx - 24 + i * 9.5, lz = hz + 18;
      c.batch.cyl("wood", lx - 3, c.gy(lx, lz), lz, 0.07, 0.09, 3.2, 0x5b3d23, 6);
      c.batch.cyl("wood", lx + 3, c.gy(lx, lz), lz, 0.07, 0.09, 3.2, 0x5b3d23, 6);
      for (let k = -1; k <= 1; k++) c.batch.clothPanel(lx + k * 1.5, c.gy(lx, lz) + 3.0, lz, 1.1, 1.4, [0xd8d2c4, 0x8f3d3a, 0x3d5d78][k + 1], 0);
    }
    // Residents (civilians spawned from guards? Add friendly non-combat storyless NPCs via guards kind civilian not in GuardSpawnSpec kind; we spawn crowd civilians in game by density + explicit)
    tallGrass(c, hx - 34, hz - 26, 6);
    tallGrass(c, hx + 32, hz + 28, 6);
  }

  // -------------------------------------------------------------------------
  // Bella Vista Sanatorium (40, -266) & Pine Forest & view_e_6
  // -------------------------------------------------------------------------
  {
    const bx = EARTH_LM.bellaVista.x, bz = EARTH_LM.bellaVista.z;
    const hall = enterableHall(c, {
      x: bx, z: bz, w: 38, d: 26, h: 11, wallMat: "plaster", wallColor: 0xeae6dc, roofColor: 0x7b8592,
      doors: ["s", "e", "w"], doorW: 7, skylight: 9, columns: true,
    });
    // Sanatorium tall white columns & pediment outside front (north? south door at z = bz+13)
    for (let i = -4; i <= 4; i++) c.batch.cyl("plaster", bx + i * 3.8, hall.floorY, bz + 14.5, 0.45, 0.52, 10.2, 0xf2efe8, 12);
    c.batch.box("plaster", bx, hall.floorY + 10.6, bz + 14.2, 36, 1.0, 3.6, 0xefeae0);
    // Iron bars on windows visual, iron perimeter fence with south gate
    c.batch.box("stone", bx - 22, 16.4, bz, 0.6, 1.2, 40, 0xc9c4b8);
    c.batch.box("stone", bx + 22, 16.4, bz, 0.6, 1.2, 40, 0xc9c4b8);
    c.batch.box("stone", bx - 14, 16.4, bz - 22, 16, 1.2, 0.6, 0xc9c4b8);
    c.batch.box("stone", bx + 14, 16.4, bz - 22, 16, 1.2, 0.6, 0xc9c4b8);
    // Medical filing cabinets & desks inside (floor records)
    const recSpots: [number, number][] = [[bx - 12, bz - 3], [bx + 10, bz - 7]];
    recSpots.forEach(([rx, rz], i) => {
      c.batch.box("darkIron", rx, hall.floorY + 1.1, rz - 1.2, 1.6, 2.2, 0.8, 0x5d666e);
      for (let d = 0; d < 4; d++) c.batch.box("metal", rx, hall.floorY + 0.4 + d * 0.5, rz - 0.78, 1.4, 0.05, 0.04, 0x9ba3aa);
      c.batch.box("wood", rx + 2.2, hall.floorY + 0.4, rz, 1.8, 0.8, 1.0, 0x6b4c33);
      c.obb({ x: rx, z: rz - 1.2, w: 1.6, d: 0.8, y0: hall.floorY, y1: hall.floorY + 2.2, yaw: 0, climbable: true, kind: "prop", surface: "metal" });
      c.spot({ id: `m5_record_${i}`, kind: "missionItem", world: 0, x: rx, y: hall.floorY, z: rz + 0.4, label: `劳拉病历记录（${i === 0 ? "西档案室" : "里间铁柜"}）`, radius: 3.2 });
    });
    c.lamps.push({ x: bx, y: hall.floorY + 7, z: bz, color: 0xdce8ff, intensity: 40, dist: 40 });

    // Rear garden courtyard (z = -236) with benches, hedges, Laura
    const lzPos = { x: bx, z: bz + 30 };
    hedgeRow(c, bx - 12, bz + 30, 1.4, 14, 1.4);
    hedgeRow(c, bx + 12, bz + 30, 1.4, 14, 1.4);
    bench(c, bx - 3, bz + 34, 0);
    bench(c, bx + 3, bz + 34, 0);
    streetLamp(c, bx - 6, bz + 28); streetLamp(c, bx + 6, bz + 28);
    c.npcs.push({ x: lzPos.x, z: lzPos.z, questTag: "laura_clinic", name: "劳拉·切斯", archetype: "civilianF", cloth: 0xf4f1ea, skin: 0xf0cbb2 });

    // Roof observation deck & view_e_6 with external stone fire stairs up to roof
    const roofTop = hall.roofY + 0.55;
    placeViewpointSafe(c, "view_e_6", "贝拉维斯塔疗养院天台", bx + 12, bz + 6, roofTop);
    // Long masonry stairs on west outer side climbing north along wall to roof edge
    // Rise = roofTop - 16 (~8.5m) — use 2 flights with landing on west terrace
    stairs(c, bx - 22.5, 16, bz + 12, 0, -1, 3.2, (roofTop - 16) / 44, 0.45, 44, "stone", 0xd6d0c4, false);
    // West wall balcony bridge from stair top into roof slab (at bx-18.5 wall segment top y1=roofY+0.55)
    c.batch.box("stone", bx - 20, roofTop - 0.2, bz - 8.2, 5.5, 0.4, 4.2, 0xd8d2c6);
    c.obb({ x: bx - 20, z: bz - 8.2, w: 5.5, d: 4.2, y0: roofTop - 0.4, y1: roofTop, yaw: 0, climbable: true, kind: "platform", surface: "stone" });

    // Guards outside sanatorium (avoid courtyard center Laura)
    c.guards.push(
      { x: bx - 8, z: bz + 19, archetype: "police", kind: "guard", patrol: [[bx - 8, bz + 19], [bx + 8, bz + 19]], hasLantern: true },
      { x: bx + 26, z: bz + 6, archetype: "bruiser", kind: "guard", patrol: [[bx + 26, bz + 6], [bx + 26, bz + 20]] },
      { x: bx - 18, z: bz - 32, archetype: "detective", kind: "guard", patrol: [[bx - 18, bz - 32], [bx + 14, bz - 32]] },
    );
    typewriterAnchor(c, "tw_3", bx - 26, bz + 26, "北岭门房打字机");

    // Dense pine forest covering north ridge (excluding sanatorium & road corridor)
    for (let i = 0; i < 420; i++) {
      const px = (rng() - 0.5) * 680;
      const pz = -175 - rng() * 175;
      if (Math.hypot(px - bx, pz - bz) < 48) continue;
      if (Math.abs(px - bx) < 10 && pz > bz + 20) continue; // trail from south to clinic
      if (Math.hypot(px - EARTH_LM.avilion.x, pz - EARTH_LM.avilion.z) < 66) continue;
      pineTree(c, px, pz, 0.85 + rng() * 0.65);
    }
    // Pines along river woods & estate outskirts
    for (let i = 0; i < 65; i++) {
      const px = -170 + rng() * 150, pz = -95 + rng() * 65;
      if (Math.abs(pz - earthRiverZ(px)) < 24) continue;
      if (!canPlaceBox(c, px, pz, 2, 2, reserved)) continue;
      if (rng() < 0.5) pineTree(c, px, pz, 0.9 + rng() * 0.4);
      else oakTree(c, px, pz, 0.9 + rng() * 0.3);
    }
  }

  // -------------------------------------------------------------------------
  // Ambient street guards & patrol routes across Earth
  // -------------------------------------------------------------------------
  {
    const patrolRoutes: [string, number, number, [number, number][]][] = [
      ["police", -4, 100, [[-4, 92], [-4, 156], [4, 156], [4, 92]]],
      ["police", 50, 130, [[50, 116], [50, 158], [58, 158], [58, 116]]],
      ["police", -56, 90, [[-56, 70], [-56, 146]]],
      ["police", 104, 120, [[104, 70], [104, 176]]],
      ["bruiser", -72, 166, [[-72, 166], [-42, 166], [-42, 178]]],
      ["detective", 14, 168, [[14, 168], [44, 168], [44, 186], [14, 186]]],
      ["police", -14, 70, [[-14, 62], [-44, 62], [-44, 98], [-14, 98]]],
      ["bruiser", -116, 152, [[-116, 152], [-148, 152], [-148, 138]]],
      ["police", -150, 184, [[-150, 184], [-170, 202], [-138, 202]]],
      ["detective", 86, -70, [[86, -70], [40, -70], [40, -58]]],
      ["police", -70, -66, [[-70, -66], [-110, -72], [-80, -58]]],
      ["detective", 118, -58, [[118, -58], [90, -58], [90, -70]]],
      ["bruiser", 202, 110, [[202, 110], [204, 146], [214, 146]]],
      ["police", -30, 174, [[-30, 174], [-14, 174], [-14, 196], [-30, 196]]],
    ];
    for (const [arch, x, z, pat] of patrolRoutes) {
      c.guards.push({ x, z, archetype: arch, kind: arch === "bruiser" ? "elite" : "guard", patrol: pat, hasLantern: true });
    }
    // Roof & bridge guards
    c.guards.push({ x: 54, z: earthRiverZ(54) - 8, y: 3.2, archetype: "bruiser", kind: "elite", patrol: [[50, earthRiverZ(54) - 8], [50, earthRiverZ(54) + 10]] });
  }

  // -------------------------------------------------------------------------
  // Collectibles: Pages (18 Earth), Buttons (12 Earth), Clippings (11 Earth), Chests & Coins
  // -------------------------------------------------------------------------
  // Pages refId 3..35 (33 total; 18 on Earth, 15 on Zycron). Pick exact known coordinates.
  const earthPages: [number, number, number, number | null][] = [
    // [refId, x, z, explicitY (null = ground + 0.1)]
    [3, -3.5, 122, null],
    [4, -81, 78, 15.0], // near city hall block roof? verify ground fallback below
    [5, -91, 152, null],
    [6, -126, 96, 2.1], // burned mill
    [7, -170, 124, 14.5], // chase factory roof
    [8, -136, 246, null], // pier
    [9, -164, -160, null], // avilion garden
    [10, -128, -150, 6.75], // coach house mezzanine
    [11, 118, -96, 27.65], // griffen hq roof
    [12, 58, earthRiverZ(54) + 2, 3.25], // bridge deck
    [13, 74, 146, null],
    [14, 198, 68, 6.2], // boxcar roof
    [15, 272, 138, null], // hooverville
    [16, 40, -260, 16.3], // bella vista interior
    [17, -80, -58, null], // promenade
    [18, 206, -12, null], // east field
    [19, -28, 166, 18.0], // old port rooftop (fallback resolves)
    [20, 8, 206, null],
  ];
  for (const [refId, x, z, yHint] of earthPages) {
    let y = yHint ?? (c.gy(x, z) + 0.1);
    if (yHint !== null) {
      // Snap to actual roof below hint if close
      const g = c.physics.groundHeightAt(x, z, yHint + 4, 4, c.mask());
      y = g + 0.1;
      if (c.physics.isBlocked(x, y + 0.05, z, 0.4, 1.5, c.mask())) {
        const fs = c.physics.findFreeSpot(x, y, z, c.mask());
        y = fs.y;
      }
    }
    c.spot({ id: `page_${refId}`, kind: "page", world: 0, x, y, z, label: `手稿残页 · 第 ${refId + 1} 页`, refId, radius: 2.4 });
  }

  // Button specimens 0..11 on Earth
  const earthButtons: [number, number, number][] = [
    [0, -12, 130], [1, -140, 250], [2, -168, 106], [3, -172, -134],
    [4, -165, -218], [5, -32, -64], [6, 50, earthRiverZ(54) - 8], [7, -72, 150],
    [8, -130, 104], [9, 128, -104], [10, 244, 52], [11, 36, -236],
  ];
  for (const [id, x, z] of earthButtons) {
    const y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 1.5, 2.0, c.mask());
    c.spot({ id: `btn_${id}`, kind: "buttonSpecimen", world: 0, x, y, z, label: `纽扣标本 · ${id + 1} 号`, refId: id, radius: 2.4 });
  }

  // Clippings 0..10 on Earth
  for (let i = 0; i < 11; i++) {
    const spots: [number, number][] = [
      [-9, 144], [9, 118], [-62, 154], [60, 124], [-120, 110], [-136, -114],
      [108, -96], [56, earthRiverZ(54) + 30], [194, 56], [268, 120], [34, -232],
    ];
    const [x, z] = spots[i];
    const y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 1, 1.5, c.mask());
    c.spot({ id: `clip_${i}`, kind: "clipping", world: 0, x, y, z, label: `旧剪报 · 第 ${i + 1} 份`, refId: i, radius: 2.4 });
  }

  // Treasure chests (normal loot) — avoid ids m7_chest_0/1 which are mission-tagged
  const earthChests: [number, number, number?][] = [
    [-40, 128], [24, 120], [-78, 98], [88, 90], [-142, 128], [-218, 132],
    [-182, 250], [155, -122], [122, -128], [-194, -168], [206, 142], [264, 152],
    [48, -278], [-16, -64], [34, 188], [-104, 64],
  ];
  earthChests.forEach(([x, z, yHint], i) => {
    const y = yHint ?? c.physics.groundHeightAt(x, z, c.gy(x, z) + 2, 2.5, c.mask());
    c.spot({ id: `chest_e_${i}`, kind: "chest", world: 0, x, y, z, label: "上锁的钱箱", refId: 100 + i, radius: 3.0 });
  });

  // Coin pouches scattered along streets, alleys & rooftops
  for (let i = 0; i < 90; i++) {
    const onRoof = i % 5 === 0 && c.roofRecords.length > 0;
    let x: number, y: number, z: number;
    if (onRoof) {
      const rf = c.roofRecords[Math.floor(rng() * c.roofRecords.length)];
      if (!rf) continue;
      x = rf.x + (rng() - 0.5) * rf.w * 0.5;
      z = rf.z + (rng() - 0.5) * rf.d * 0.5;
      y = rf.y;
    } else {
      const ax = avenues[i % avenues.length] + (i % 2 ? -5 : 5);
      x = ax + (rng() - 0.5) * 6;
      z = 46 + rng() * 160;
      y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 1, 1.2, c.mask());
    }
    if (c.physics.isBlocked(x, y + 0.1, z, 0.35, 1.2, c.mask())) continue;
    c.spot({ id: `coin_e_${i}`, kind: "coinPouch", world: 0, x, y, z, label: "银扣零钱袋", refId: i, radius: 1.8 });
  }

  // Shop anchor (Myra's shopfront counter spot used for shop quick-open too)
  c.spot({ id: "shop_myre_counter", kind: "shop", world: 0, x: -27.5, y: c.gy(-27.5, 124), z: 124, label: "迈拉的杂货补给摊", radius: 2.6 });
  // Shop stall visual
  {
    const sx = -27.5, sz = 123.2, sy = c.gy(sx, sz);
    c.batch.box("wood", sx, sy + 0.5, sz, 2.6, 1.0, 1.1, 0x6b482c);
    for (const s of [-1.2, 1.2]) c.batch.box("wood", sx + s, sy + 1.5, sz - 0.4, 0.1, 3, 0.1, 0x4c311c);
    c.batch.box("clothTeal", sx, sy + 3.0, sz + 0.2, 3.2, 0.12, 2.4, 0xffffff, 0);
  }

  finalizeFlames(c, materials);
  return c.finish(materials.mats, { key: "earth", name: "波特蒂科纳加 · 现实港城", nameEn: "Port Ticonderoga · 1934–1945" });
}
