import * as THREE from "three";
import { CityContext, adobeBuilding, enterableHall, hayCart, stairs, brazier, loomShrineAnchor, cagePen, bellPost, palmTree, localToWorld, viewpointPedestal } from "./citykit";
import { MaterialLibrary } from "./materials";
import { ZYC_LM, CONTRACTS } from "./lore";
import { mulberry32, fbm } from "./random";
import { WorldBuild } from "./citykit";
import { buildTerrain, addWaterPlane, addFlame, finalizeFlames, canPlaceBox, placeViewpointSafe, switchbackTower, buildShip, hayCartAt, woodPier, buildLoom, buildBronzeBull, ReservedZone } from "./worldCommon";

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export function canyonCenterX(z: number): number {
  return 276 + Math.sin(z * 0.016) * 20;
}

export function zycronTerrainY(x: number, z: number): number {
  // Central Sakiel-Norn city plain around y = 2
  let h = 2.0 + fbm(x * 0.01, z * 0.01, 2) * 0.55;

  // Ziggurat & royal precinct perfectly level at 2.0
  const dZig = Math.max(Math.abs(x) * 0.85, Math.abs(z + 90));
  const zf = 1 - smooth(90, 125, dZig);
  h = h * (1 - zf) + 2.0 * zf;

  // Northern harbor quay flat at 2.0 down to z = -256, then shore into Violet Sea
  if (z < -248) {
    const shoreT = smooth(-258, -294, z);
    h = 2.0 * (1 - shoreT) + -5.5 * shoreT;
  }

  // Western tombs highland (x < -205): rises to 10m plateau around (-272, -40)
  if (x < -185) {
    const westT = smooth(-190, -234, x) * (1 - smooth(-345, -372, x));
    const hills = fbm(x * 0.018, z * 0.018, 3) * 9;
    h = h * (1 - westT) + (10 + hills) * westT;
    const dTomb = Math.hypot(x + 272, z + 40);
    const flatT = 1 - smooth(42, 68, dTomb);
    h = h * (1 - flatT) + 10 * flatT;
  }

  // Southern Scorching Sand Sea dunes (z > 204)
  if (z > 198) {
    const dt = smooth(198, 232, z);
    const dunes = 2 + (fbm(x * 0.013 + 4, z * 0.011, 3) * 0.5 + 0.5) * 26 * smooth(205, 320, z);
    h = h * (1 - dt) + dunes * dt;
  }

  // Eastern dry riverbed canyon (x > 215)
  const cx = canyonCenterX(z);
  const dC = Math.abs(x - cx);
  if (dC < 30 && Math.abs(z) < 350) {
    const carve = 1 - smooth(11, 27, dC);
    const bed = -12 + fbm(x * 0.05, z * 0.04, 2) * 1.2;
    h = h * (1 - carve) + bed * carve;
  }

  // Outer boundary rim
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 336 && z > -250) h += smooth(336, 374, edge) * 24;

  return h;
}

function zycColor(x: number, z: number, y: number): number {
  if (z < -262 && y < 1.2) return 0x6e5d52; // shore pebbles
  if (z > 200) return 0xd6ad76; // golden desert sand
  const cx = canyonCenterX(z);
  if (Math.abs(x - cx) < 20 && x > 215) return y < -4 ? 0x8e6b4b : 0xb88f61; // canyon rock
  if (x < -205) return 0xb3956c; // tomb plateau dry limestone dust
  // Urban paving vs courtyard earth
  const cityCore = Math.abs(x) < 185 && z > -248 && z < 198;
  if (cityCore) return 0xcbb08a;
  return 0xcca573;
}

// Solid masonry staircase on a platform (clean stringers & under-body, no floating steps)
function masonryFlight(c: CityContext, x: number, y0: number, z: number, dirZ: number, width: number, rise: number, run: number, color: number): void {
  const count = 32;
  const stepH = rise / count, stepD = run / count;
  stairs(c, x, y0, z, 0, dirZ, width, stepH, stepD, count, "stone", color, false);
  const slopeLen = Math.hypot(run, rise);
  const angle = Math.atan2(rise, run);
  const mz = z + dirZ * run * 0.5, my = y0 + rise * 0.5;
  // True sloped masonry core underneath the step boxes
  const core = new THREE.BoxGeometry(width - 0.6, 1.6, slopeLen);
  c.batch.add("sandstone", core, x, my - 0.95, mz, 0, 0xb99267, dirZ > 0 ? -angle : angle, 0);
  // Side balustrade ramps
  for (const s of [-1, 1]) {
    c.batch.add("stone", new THREE.BoxGeometry(0.38, 0.9, slopeLen), x + s * (width * 0.5 - 0.15), my + 0.45, mz, 0, 0xdcc08e, dirZ > 0 ? -angle : angle, 0);
    // OBB along flight side approximated by 6 step boxes so it never blocks climbing
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const pz = z + dirZ * run * t;
      const py = y0 + rise * t;
      c.obb({ x: x + s * (width * 0.5 - 0.15), z: pz, w: 0.38, d: run / 6 + 0.05, y0: py, y1: py + 0.9, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });
    }
  }
}

function lamassu(c: CityContext, x: number, y: number, z: number, yaw: number): void {
  // Winged human-headed bull guardian sculpture in sandstone & gold
  const put = (mat: string, lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.box(mat, wx, y + ly, wz, w, h, d, col, yaw);
  };
  put("stone", 0, 0.45, 0, 3.0, 0.9, 4.4, 0xb79b72);
  put("sandstone", 0, 1.85, -0.2, 2.1, 1.9, 3.4, 0xd4ae79);
  // Legs
  for (const lx of [-0.75, 0.75]) for (const lz of [-1.45, 1.15]) put("sandstone", lx, 1.15, lz, 0.48, 1.4, 0.5, 0xc49c68);
  // Wings sweeping up
  for (const s of [-1, 1]) put("gold", s * 1.2, 3.2, -0.4, 0.24, 3.0, 3.0, 0xd8b356);
  // Head with horned crown & beard
  put("sandstone", 0, 3.2, 1.65, 1.25, 1.4, 1.25, 0xd8b484);
  put("gold", 0, 4.05, 1.65, 1.45, 0.5, 1.45, 0xdab557);
  put("darkIron", 0, 2.65, 2.2, 0.5, 0.9, 0.25, 0x3b2c20);
  c.obb({ x, z, w: 3.0, d: 4.4, y0: y, y1: y + 4.3, yaw, climbable: true, kind: "solid", surface: "stone" });
}

function obelisk(c: CityContext, x: number, z: number, h = 14): void {
  const y = c.gy(x, z);
  c.batch.box("stone", x, y + 0.8, z, 3.2, 1.6, 3.2, 0xb89568);
  c.batch.cyl("sandstone", x, y + 1.6, z, 0.62, 1.05, h - 3.2, 0xd6b482, 4, Math.PI / 4);
  c.batch.cone("gold", x, y + h - 1.6, z, 0.66, 1.6, 0xe6be58, 4, Math.PI / 4);
  c.obb({ x, z, w: 2.6, d: 2.6, y0: y, y1: y + h, yaw: Math.PI / 4, climbable: true, kind: "solid", surface: "stone" });
}

function column(c: CityContext, x: number, y: number, z: number, h: number, r = 0.62, mat = "sandstone", col = 0xe3c392): void {
  c.batch.cyl(mat, x, y, z, r * 0.9, r, h, col, 12);
  c.batch.box("stone", x, y + 0.2, z, r * 2.5, 0.4, r * 2.5, col);
  c.batch.box("gold", x, y + h - 0.25, z, r * 2.7, 0.5, r * 2.7, 0xd8b356);
  c.obb({ x, z, w: r * 1.9, d: r * 1.9, y0: y, y1: y + h, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
}

function buildZiggurat(c: CityContext): void {
  const baseY = 2, cx = 0, cz = -100;
  const tiers = [
    { w: 124, d: 120, x: cx, z: -100, y0: baseY, y1: baseY + 12, col: 0xd4ae7b },
    { w: 96, d: 88, x: cx, z: -104, y0: baseY + 12, y1: baseY + 24, col: 0xdcb783 },
    { w: 68, d: 60, x: cx, z: -108, y0: baseY + 24, y1: baseY + 36, col: 0xe2c08e },
    { w: 40, d: 34, x: cx, z: -110, y0: baseY + 36, y1: baseY + 48, col: 0xe8cb98 },
  ];
  tiers.forEach((t, idx) => {
    const h = t.y1 - t.y0;
    c.batch.boxB("sandstone", t.x, t.y0 - 4, t.z, t.w, h + 4, t.d, t.col, 0, 3.4);
    c.obb({ x: t.x, z: t.z, w: t.w, d: t.d, y0: t.y0 - 4, y1: t.y1, yaw: 0, climbable: true, kind: "solid", surface: "sand" });
    c.mapFootprints.push({ x: t.x, z: t.z, w: t.w, d: t.d, h: h + idx * 0, yaw: 0 });
    c.roofRecords.push({ x: t.x, y: t.y1, z: t.z, w: t.w, d: t.d });

    // Lapis frieze & gold cornice bands
    c.batch.box("lapis", t.x, t.y1 - 1.25, t.z, t.w + 0.35, 1.5, t.d + 0.35, 0xffffff, 0, 2.2);
    c.batch.box("gold", t.x, t.y1 - 0.2, t.z, t.w + 0.6, 0.4, t.d + 0.6, 0xffffff);
    c.batch.box("sandstone", t.x, t.y0 + 0.45, t.z, t.w + 0.3, 0.9, t.d + 0.3, 0xb99262, 0, 2.4);
    // Buttress ribs along faces (outside stair lanes)
    const ribN = Math.floor(t.w / 8);
    for (let i = 0; i <= ribN; i++) {
      const lx = -t.w * 0.5 + 2 + (i / ribN) * (t.w - 4);
      for (const sz of [-1, 1]) {
        const bz = t.z + sz * (t.d * 0.5 + 0.25);
        c.batch.box("sandstone", t.x + lx, (t.y0 + t.y1) * 0.5 - 1, bz, 1.2, h - 2.5, 0.6, t.col);
      }
    }
  });

  // 4 continuous stair flights linking south terraces (exact overlap with tier lips)
  masonryFlight(c, -22, baseY, -21, -1, 6.2, 12, 19.2, 0xd9b886); // F1 -> T1 (y=14)
  masonryFlight(c, 22, baseY + 12, -41, -1, 6.2, 12, 19.2, 0xd9b886); // F2 on T1 -> T2 (y=26)
  masonryFlight(c, -20, baseY + 24, -61, -1, 5.6, 12, 16.8, 0xe0c08d); // F3 on T2 -> T3 (y=38), ends z=-77.92
  masonryFlight(c, 14, baseY + 36, -79, -1, 5.4, 12, 14.4, 0xe8cc99); // F4 on T3 -> T4 (y=50), ends z=-93.4

  // Processional avenue with obelisks & braziers from south city gate to F1
  c.batch.box("stone", 0, baseY + 0.06, -2, 26, 0.12, 42, 0xe2c693, 0, 3.2);
  c.batch.box("lapis", 0, baseY + 0.13, -2, 1.6, 0.05, 42, 0xffffff);
  for (let i = 0; i < 6; i++) {
    const az = 14 - i * 6.2;
    obelisk(c, -19, az, 9);
    obelisk(c, 19, az, 9);
    brazier(c, -14.5, az + 2.5, false);
    brazier(c, 14.5, az + 2.5, false);
  }
  // Lamassu flanking F1
  lamassu(c, -29.5, baseY, -20, Math.PI * 0.12);
  lamassu(c, -14.5, baseY, -20, -Math.PI * 0.12);

  // T1–T3 terrace decorations (keep south terrace walkway z bands clear!)
  for (const [tx, tz, ty] of [[-46, -42.5, 14], [46, -42.5, 14], [-40, -62.5, 26], [40, -62.5, 26], [-27, -80, 38], [27, -80, 38]] as const) {
    c.batch.cyl("lapis", tx, ty, tz, 0.7, 0.85, 5.5, 0xffffff, 12);
    c.batch.box("gold", tx, ty + 5.7, tz, 2.0, 0.4, 2.0, 0xffffff);
  }

  // Hay carts on terraces for multi-level Leaps of Faith + ground hay carts below south lip
  hayCartAt(c, -6, 14, -43.5, Math.PI / 2); // on T1 south terrace (leap from T2 edge)
  hayCartAt(c, -4, 26, -64.5, Math.PI / 2); // on T2 south terrace (leap from T3 edge)
  hayCartAt(c, 4, 38, -82.5, Math.PI / 2); // on T3 south terrace (leap from T4 edge)
  hayCart(c, -10, -34, 0.2); // ground below T1 south edge (leap from T1 y=14!)
  hayCart(c, 8, -33, -0.15);
  hayCart(c, -32, -32, 0.5);

  // T4 summit sanctum (y = 50)
  const sy = 50;
  for (const px of [-13, -6.5, 6.5, 13]) {
    for (const pz of [-99, -106, -114]) {
      if (Math.abs(px) === 6.5 && pz === -106) continue;
      column(c, px, sy, pz, 7.2, 0.58, "lapis", 0xffffff);
    }
  }
  // Architraves overhead (clear above head)
  for (const px of [-13, 13]) c.batch.box("stone", px, sy + 7.6, -106.5, 1.8, 0.8, 19.5, 0xe6c894);
  c.batch.box("stone", 0, sy + 7.6, -99, 27.8, 0.8, 1.8, 0xe6c894);
  c.batch.box("gold", 0, sy + 8.15, -99, 28.2, 0.3, 2.0, 0xffffff);

  // Golden bull idol on northern altar (leave view_z_1 spot at north rim clear)
  buildBronzeBull(c, 0, sy, -114.5, 1.05, 0);
  // Altar fire bowls
  for (const [fx, fz] of [[-9, -100], [9, -100], [-16, -121], [16, -121]]) {
    c.batch.cyl("gold", fx, sy, fz, 1.1, 0.6, 1.2, 0xc8983c, 12);
    addFlame(c, fx, sy + 1.2, fz, 1.2);
  }
  // Low balustrade segments along T4 east/west/north (leave south center open for leap!)
  for (const s of [-1, 1]) {
    c.batch.box("stone", s * 19.5, sy + 0.55, -110, 0.6, 1.1, 33, 0xdcc18f);
    c.obb({ x: s * 19.5, z: -110, w: 0.6, d: 33, y0: sy, y1: sy + 1.1, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });
  }
  // North balustrade split so pedestal at center sits clearly in a gap
  c.batch.box("stone", -13, sy + 0.55, -126.5, 13, 1.1, 0.6, 0xdcc18f);
  c.batch.box("stone", 13, sy + 0.55, -126.5, 13, 1.1, 0.6, 0xdcc18f);
  c.obb({ x: -13, z: -126.5, w: 13, d: 0.6, y0: sy, y1: sy + 1.1, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });
  c.obb({ x: 13, z: -126.5, w: 13, d: 0.6, y0: sy, y1: sy + 1.1, yaw: 0, climbable: true, kind: "parapet", surface: "stone" });

  // Boss spawn: White-Crowned Regent
  c.guards.push({
    id: "regent", questTag: "regent", x: 0, y: sy, z: -105, archetype: "sniElite", kind: "target",
    name: "白冠执政官", stationary: true, cloth: 0xf0e8da,
  });
  c.guards.push(
    { x: -15, y: sy, z: -98, archetype: "sniElite", kind: "elite", patrol: [[-15, -98], [-15, -118]], cloth: 0x5c1824 },
    { x: 15, y: sy, z: -98, archetype: "sniGuard", kind: "guard", stationary: true },
  );

  // Viewpoint pedestal on north terrace clear of bull altar (bull at -114.5, pedestal at -122.8)
  viewpointPedestal(c, "view_z_1", "萨基尔-诺恩大神塔之巅", 0, sy, -122.8);
}

// ---------------------------------------------------------------------------
// Main Zycron world builder
// ---------------------------------------------------------------------------
export function buildZycronWorld(materials: MaterialLibrary): WorldBuild {
  const c = new CityContext(1, 112);
  const rng = mulberry32(77004);
  buildTerrain(c, zycronTerrainY, zycColor, materials, 760, 210);

  // Violet Sea (northern ocean, huge plane reaching horizon north)
  addWaterPlane(c, materials.mats.waterZycron, 0, -1.2, -560, 1600, 590);
  // Violet lagoon channels west-east along shore
  addWaterPlane(c, materials.mats.waterZycron, -340, -1.2, -260, 120, 90);

  c.regions.push(
    { name: "大神塔与王庭圣区", nameEn: "Royal Ziggurat Precinct", x: 0, z: -75, r: 108, color: "#e0b85c" },
    { name: "盲织大工坊区", nameEn: "Loom Workshops", x: -118, z: 58, r: 78, color: "#d88c58" },
    { name: "骨扣大巴扎", nameEn: "Grand Bazaar", x: 118, z: 34, r: 76, color: "#cf6f5a" },
    { name: "盲梭行会与南城", nameEn: "Guild Quarter", x: -72, z: 172, r: 72, color: "#9a82c4" },
    { name: "紫海港口与黑帆舰队", nameEn: "Violet Sea Harbor", x: -10, z: -272, r: 105, color: "#8d6fd1" },
    { name: "西方亡灵山与狼群荒原", nameEn: "Tombs & Wolf Wastes", x: -266, z: -36, r: 96, color: "#6ea4c8" },
    { name: "东方干河谷与古渡槽", nameEn: "Dry Canyon & Aqueduct", x: 262, z: -10, r: 92, color: "#c99b62" },
    { name: "灼热沙海", nameEn: "Scorching Sand Sea", x: 20, z: 275, r: 105, color: "#e2b66e" },
  );

  // Build the Great Ziggurat first (adds mapFootprints)
  buildZiggurat(c);

  // Reserved zones for landmarks, contracts, mission points, and open plazas
  const reserved: ReservedZone[] = [
    { x: ZYC_LM.spawn.x, z: ZYC_LM.spawn.z, r: 12 },
    { x: -70, z: 176, r: 16 }, // escape rally courtyard
    { x: -64, z: 152, r: 18 }, // trial perch
    { x: -64, z: 169, r: 10 }, // trial stairs approach
    { x: -58, z: 168, r: 7 }, // ls_z_0
    { x: ZYC_LM.sacrificeCourt.x, z: ZYC_LM.sacrificeCourt.z, r: 34 },
    { x: ZYC_LM.loomMain.x, z: ZYC_LM.loomMain.z, r: 28 },
    { x: -146, z: 82, r: 24 },
    { x: -94, z: 94, r: 22 },
    { x: ZYC_LM.harbor.x, z: ZYC_LM.harbor.z, r: 34 },
    { x: ZYC_LM.lighthouse.x, z: ZYC_LM.lighthouse.z, r: 24 },
    { x: ZYC_LM.tombs.x, z: ZYC_LM.tombs.z, r: 46 },
    { x: -95, z: -95, r: 32 }, // royal palace hall
    { x: 148, z: -6, r: 18 }, // bazaar view tower
    { x: -132, z: 24, r: 18 }, // loom district view tower
  ];
  for (const ct of CONTRACTS) {
    if (ct.world === 1) reserved.push({ x: ct.x, z: ct.z, r: Math.max(14, ct.patrolRadius + 7) });
  }
  // Reserve all bell & cage footprints before random city generation so nothing ever overlaps them
  const allBellCoords: [number, number][] = [[-46, -16], [46, -16], [0, 34], [104, 18], [-48, 138], [-32, -238]];
  const allCageCoords: [number, number][] = [
    [122, 66], [150, 64], [156, 44], [112, 62], [-100, 76], [-134, 94],
    [-96, 158], [36, 118], [-18, -236], [42, -236], [-156, -22], [186, 64],
  ];
  for (const [bx, bz] of allBellCoords) reserved.push({ x: bx, z: bz, r: 7.5 });
  for (const [cx2, cz2] of allCageCoords) reserved.push({ x: cx2, z: cz2, r: 8.5 });

  // -------------------------------------------------------------------------
  // Grand Processional Streets of Sakiel-Norn (visual paving & lamp avenues)
  // -------------------------------------------------------------------------
  // North-south royal avenue (0) from guild district to ziggurat & harbor
  c.batch.box("stone", 0, 2.06, 95, 18, 0.12, 150, 0xe0c491, 0, 3.2);
  // East avenue to bazaar & canyon gate
  c.batch.box("sandstone", 122, 2.06, 14, 8.5, 0.1, 190, 0xd8b686, Math.PI / 2, 3.2);
  // West avenue to loom district & tombs
  c.batch.box("sandstone", -122, 2.06, 14, 8.5, 0.1, 190, 0xd8b686, Math.PI / 2, 3.2);

  // Monumental street lamps & braziers along grand avenues
  for (let z = -30; z <= 165; z += 22) {
    brazier(c, -10.8, z, false);
    brazier(c, 10.8, z, false);
  }
  for (let x = 40; x <= 200; x += 26) {
    brazier(c, x, 22.5, false);
    brazier(c, -x, 22.5, false);
  }

  // -------------------------------------------------------------------------
  // Procedural Sumerian Adobe Urban Blocks (dense roof-running city!)
  // -------------------------------------------------------------------------
  // Urban grid aligned to streets at x multiples of 44, z multiples of 44 around center
  for (let gx = -176; gx <= 176; gx += 36) {
    for (let gz = -224; gz <= 172; gz += 36) {
      const jitterX = (rng() - 0.5) * 4, jitterZ = (rng() - 0.5) * 4;
      const x = gx + jitterX, z = gz + jitterZ;
      // Keep main processional avenues open
      if (Math.abs(x) < 19 && z > -45 && z < 180) continue;
      if (Math.abs(z - 14) < 11) continue; // east-west bazaar/tomb arterial
      // Keep harbor zone z < -244 for custom docks
      if (z < -244) continue;
      const w = 16 + rng() * 7, d = 14 + rng() * 6;
      if (!canPlaceBox(c, x, z, w, d, reserved)) continue;
      const h = 7 + rng() * 11; // 7..18m buildings — great roof-to-roof jumps
      const domes = rng() < 0.28;
      const badgir = rng() < 0.42;
      const awn = rng() < 0.75;
      adobeBuilding(c, {
        x, z, w, d, h,
        yaw: 0,
        color: [0xd6b07e, 0xcea672, 0xdfbc8c, 0xc89f6c][Math.floor(rng() * 4)],
        lapisBand: rng() < 0.4,
        dome: domes,
        badgir,
        awning: awn,
        ladder: rng() < 0.65,
      });
      // Courtyard life: carpets hung over walls, pots, occasional haycart for leaps
      if (rng() < 0.32) hayCart(c, x + w * 0.5 + 3.5, z + 2, 0);
      if (rng() < 0.4) {
        c.batch.cyl("sandstone", x - w * 0.3, c.gy(x, z + d * 0.5 + 2), z + d * 0.5 + 2, 0.45, 0.3, 1.1, 0xb86c3d, 10);
      }
      if (rng() < 0.35) c.updrafts.push({ x: x + w * 0.5 + 5, z, r: 4.5, topY: h + 28 });
    }
  }

  // Outer ring of city walls with 4 grand gate openings (climbable fortifications)
  const buildWallArc = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(len / 14);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const wx = x0 + (x1 - x0) * t, wz = z0 + (z1 - z0) * t;
      const wy = c.gy(wx, wz);
      c.batch.boxB("sandstone", wx, wy - 2, wz, 4.2, 14, len / n + 0.2, 0xcba36f, yaw, 3.2);
      c.obb({ x: wx, z: wz, w: 4.2, d: len / n + 0.2, y0: wy - 2, y1: wy + 12, yaw, climbable: true, kind: "wall", surface: "sand" });
      // Crenellations
      for (let k = -2; k <= 2; k++) {
        c.batch.box("sandstone", wx + Math.sin(yaw) * k * 2.6, wy + 12.5, wz + Math.cos(yaw) * k * 2.6, 1.2, 1.0, 1.4, 0xd6b17d, yaw);
      }
    }
  };
  // Southern wall segments with gate gaps at x=0 (gap -14..14) and x=-120
  buildWallArc(-205, 206, -134, 206); buildWallArc(-106, 206, -16, 206); buildWallArc(16, 206, 205, 206);
  // Western wall (gaps at z=-40 tombs road and z=14 arterial)
  buildWallArc(-212, -200, -212, -56); buildWallArc(-212, -24, -212, 0); buildWallArc(-212, 28, -212, 200);
  // Northern inner wall flanks (harbor gates open)
  buildWallArc(-208, -242, -70, -242); buildWallArc(45, -242, 208, -242);

  // -------------------------------------------------------------------------
  // Loom Workshops District (3 enterable weaving halls + hanging carpets)
  // -------------------------------------------------------------------------
  const loomHalls: [number, number, number, number][] = [
    [ZYC_LM.loomMain.x, ZYC_LM.loomMain.z, 30, 24],
    [-146, 82, 26, 22],
    [-94, 94, 24, 20],
  ];
  loomHalls.forEach(([lx, lz, w, d], hi) => {
    const hall = enterableHall(c, {
      x: lx, z: lz, w, d, h: 11, wallMat: "sandstone", wallColor: 0xd8b27e, roofColor: 0xc89f6c,
      doors: ["s", "n", "e"], doorW: 7.5, skylight: 10, columns: true, carpetFloor: true,
    });
    // Rows of looms inside
    let k = 0;
    for (let ox = -w * 0.3; ox <= w * 0.3; ox += 6.8) {
      for (let oz = -d * 0.2; oz <= d * 0.2; oz += 6.2) {
        if (Math.abs(ox) < 2.5) continue; // central carpet aisle clear
        buildLoom(c, lx + ox, hall.floorY, lz + oz, hi % 2 ? Math.PI / 2 : 0, (k + hi) % 4, 0.92);
        k++;
      }
    }
    // Hanging woven carpets on exterior walls (waving in wind shader!)
    const carpetCols = [0xa82830, 0x244c8c, 0xc89328, 0x2c6e52];
    for (let i = -2; i <= 2; i++) {
      c.batch.clothPanel(lx + i * 4.5, hall.roofY - 0.8, lz + d * 0.5 + 0.65, 3.4, 5.6, carpetCols[(i + 6 + hi) % 4], 0);
      c.batch.clothPanel(lx - w * 0.5 - 0.65, hall.roofY - 0.8, lz + i * 3.6, 2.8, 4.8, carpetCols[(i + 8) % 4], Math.PI / 2);
    }
    // Dyed wool dye-vats outside
    for (let v = 0; v < 4; v++) {
      const vx = lx - w * 0.5 - 5.5, vz = lz - 6 + v * 3.8;
      const vy = c.gy(vx, vz);
      c.batch.cyl("wood", vx, vy, vz, 1.2, 1.0, 1.5, 0x6b472a, 14);
      c.batch.cyl("carpet" + (v % 4), vx, vy + 1.4, vz, 1.08, 1.08, 0.12, 0xffffff, 14);
      c.obb({ x: vx, z: vz, w: 2.2, d: 2.2, y0: vy, y1: vy + 1.55, yaw: 0, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
    }
    c.lamps.push({ x: lx, y: hall.floorY + 6, z: lz, color: 0xffb45c, intensity: 40, dist: 38 });
    // Non-hostile blind weavers working inside
    for (let ci = 0; ci < 5; ci++) {
      c.guards.push({ x: lx + (ci - 2) * 4.2, y: hall.floorY, z: lz + 3, archetype: "weaver", kind: "civilian", stationary: ci % 2 === 0, patrol: [[lx - 4, lz + 5], [lx + 4, lz + 5]], cloth: 0xb8a48a });
    }
    // Overwatch guards outside hall
    c.guards.push({ x: lx + 6, z: lz + d * 0.5 + 6, archetype: "overseer", kind: "guard", patrol: [[lx - 8, lz + d * 0.5 + 6], [lx + 8, lz + d * 0.5 + 6]], cloth: 0x5e4630 });
  });
  loomShrineAnchor(c, "ls_z_1", -112, 64, "织毯工坊织梭圣所");

  // Loom district viewpoint tower (wind-tower roof) view_z_5
  {
    const tx = -132, tz = 24;
    const b = adobeBuilding(c, { x: tx, z: tz, w: 18, d: 18, h: 24, lapisBand: true, awning: false, color: 0xdbb684 });
    switchbackTower(c, tx + 14.5, tz, c.gy(tx, tz), b.topY, { mat: "sandstone", color: 0xcaa270, deckMat: "sandstone", buildDeck: false });
    // Bridge from switchback stairs to tower roof
    c.batch.box("sandstone", tx + 10.5, b.topY - 0.2, tz, 4.5, 0.4, 5.0, 0xd4b07c);
    c.obb({ x: tx + 10.5, z: tz, w: 4.8, d: 5.0, y0: b.topY - 0.4, y1: b.topY, yaw: 0, climbable: true, kind: "platform", surface: "sand" });
    // Badgir wind catcher towers at corners
    for (const [sx, sz] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5]]) {
      c.batch.box("sandstone", tx + sx, b.topY + 2.6, tz + sz, 2.8, 5.2, 2.8, 0xd8b27e);
      c.batch.cone("sandstone", tx + sx, b.topY + 5.2, tz + sz, 2.2, 1.6, 0xc69e68, 4, Math.PI / 4);
    }
    placeViewpointSafe(c, "view_z_5", "织毯区风塔之巅", tx, tz, b.topY);
  }

  // -------------------------------------------------------------------------
  // Grand Bazaar & Slave Pens (118, 34) — awnings, arches, amphorae, spices
  // -------------------------------------------------------------------------
  {
    const awningMats = ["clothRed", "clothTeal", "clothOchre", "clothIndigo", "clothPurple"];
    // Bazaar arcade rows (stalls with walkable awnings at ~3.4m for rooftop parkour)
    let stallIdx = 0;
    for (let gx = 86; gx <= 154; gx += 13.5) {
      for (let gz = 4; gz <= 66; gz += 13.5) {
        // Leave central bazaar cross-plaza & contract yards clear
        if (Math.abs(gz - 34) < 8 || Math.abs(gx - 118) < 8) continue;
        if (Math.hypot(gx - 84, gz - 32) < 23) continue; // contract 0 loading yard
        if (Math.hypot(gx - 134, gz - 48) < 21) continue; // contract 2 slave pen yard
        if (Math.hypot(gx - 148, gz + 6) < 16) continue; // view_z_4 tower
        const gy = c.gy(gx, gz);
        const yaw = (stallIdx % 2) * Math.PI * 0.5;
        // Shop counter box & back shelves
        c.batch.box("wood", gx, gy + 0.55, gz, 4.8, 1.1, 2.2, 0x7a5230, yaw);
        c.obb({ x: gx, z: gz, w: yaw ? 2.2 : 4.8, d: yaw ? 4.8 : 2.2, y0: gy, y1: gy + 1.1, yaw: 0, climbable: true, kind: "prop", surface: "wood" });
        // Four awning poles & colorful cloth canopy with walkable collider
        for (const [px, pz] of [[-2.8, -2.4], [2.8, -2.4], [-2.8, 2.4], [2.8, 2.4]]) {
          const [wx, wz] = localToWorld(gx, gz, px, pz, yaw);
          c.batch.box("wood", wx, gy + 1.7, wz, 0.14, 3.4, 0.14, 0x5d3d22);
        }
        const am = awningMats[stallIdx % awningMats.length];
        c.batch.box(am, gx, gy + 3.42, gz, 6.4, 0.08, 5.6, 0xffffff, yaw);
        c.batch.add(am, new THREE.BoxGeometry(6.4, 0.06, 0.7), gx + Math.sin(yaw) * 2.8, gy + 3.2, gz + Math.cos(yaw) * 2.8, yaw, 0xffffff, 0.5, 0);
        c.obb({ x: gx, z: gz, w: 6.4, d: 5.6, y0: gy + 3.28, y1: gy + 3.46, yaw, climbable: false, kind: "platform", surface: "wood" });
        // Goods: spice cones, amphorae, folded carpets, brass pots
        for (let g = 0; g < 4; g++) {
          const [wx, wz] = localToWorld(gx, gz, -1.6 + g * 1.05, 0, yaw);
          const kind = (stallIdx + g) % 3;
          if (kind === 0) c.batch.cone("trim", wx, gy + 1.1, wz, 0.38, 0.65, [0xc63c2b, 0xe0a828, 0x8c4a1e, 0x3c5e35][g], 10);
          else if (kind === 1) c.batch.cyl("sandstone", wx, gy + 1.1, wz, 0.16, 0.28, 0.85, 0xb56336, 10);
          else c.batch.box("carpet" + (g % 4), wx, gy + 1.24, wz, 0.85, 0.28, 1.2, 0xffffff, yaw);
        }
        stallIdx++;
      }
    }
    // Arcade colonnade around bazaar central plaza (arch columns)
    for (let i = -3; i <= 3; i++) {
      column(c, 102 + i * 5.2, 2, 24, 6.5, 0.55, "sandstone", 0xe0be88);
      column(c, 102 + i * 5.2, 2, 44, 6.5, 0.55, "sandstone", 0xe0be88);
    }
    c.batch.box("wood", 118, 8.7, 24, 35, 0.5, 2.4, 0x7c5532);
    c.batch.box("wood", 118, 8.7, 44, 35, 0.5, 2.4, 0x7c5532);
    c.obb({ x: 118, z: 24, w: 35, d: 2.4, y0: 8.4, y1: 8.95, yaw: 0, climbable: true, kind: "platform", surface: "wood" });
    c.obb({ x: 118, z: 44, w: 35, d: 2.4, y0: 8.4, y1: 8.95, yaw: 0, climbable: true, kind: "platform", surface: "wood" });

    // Hanging carpets & banners above bazaar
    for (let i = 0; i < 6; i++) {
      c.batch.clothPanel(100 + i * 7, 8.3, 25.3, 3.2, 3.4, [0x9c2830, 0x254e92, 0xc99428][i % 3], 0);
    }
    c.lamps.push({ x: 118, y: 9, z: 34, color: 0xffb356, intensity: 50, dist: 60 });

    // Bazaar watchtower for view_z_4
    const vt = adobeBuilding(c, { x: 148, z: -6, w: 14, d: 14, h: 26, lapisBand: true, color: 0xdab482 });
    switchbackTower(c, 148 + 12.5, -6, c.gy(148, -6), vt.topY, { mat: "sandstone", color: 0xc99f6c, deckMat: "sandstone", buildDeck: false });
    c.batch.box("sandstone", 148 + 8.5, vt.topY - 0.2, -6, 5.5, 0.4, 5.0, 0xd4b07c);
    c.obb({ x: 148 + 8.5, z: -6, w: 6, d: 5, y0: vt.topY - 0.4, y1: vt.topY, yaw: 0, climbable: true, kind: "platform", surface: "sand" });
    placeViewpointSafe(c, "view_z_4", "大巴扎琉璃守望塔", 148, -6, vt.topY);

    // Cage pens around slave market & city outskirts (12 total — generous for quests!)
    const cageDefs: [number, number, number, string][] = [
      [122, 66, 0, "巴扎东奴隶栏 · 囚笼"],
      [150, 64, -Math.PI / 2, "巴扎南奴隶栏 · 囚笼"],
      [156, 44, -Math.PI / 2, "骨市铁栏 · 囚笼"],
      [112, 62, Math.PI / 2, "织工扣押栏 · 囚笼"],
      [-100, 76, 0, "盲织工坊外囚笼"],
      [-134, 94, 0, "织毯区西侧囚笼"],
      [-96, 158, Math.PI / 2, "南城路口囚笼"],
      [36, 118, Math.PI / 2, "东城大道囚笼"],
      [-18, -236, 0, "港口苦力栏"],
      [42, -236, 0, "北岸税卡囚笼"],
      [-156, -22, Math.PI / 2, "西墙根囚笼"],
      [186, 64, Math.PI, "东关隘囚笼"],
    ];
    cageDefs.forEach(([cx, cz, cyaw, label], i) => cagePen(c, `cage_${i}`, label, cx, cz, cyaw));

    // Bells (6 total; main quest needs 3)
    const bellDefs: [number, number, string][] = [
      [-46, -16, "大神塔西南警钟"],
      [46, -16, "大神塔东南警钟"],
      [0, 34, "王庭神道北警钟"],
      [104, 18, "巴扎北警钟"],
      [-48, 138, "南城门警钟"],
      [-32, -238, "港口警钟"],
    ];
    bellDefs.forEach(([bx, bz, label], i) => bellPost(c, `bell_${i}`, bx, bz, label));

    loomShrineAnchor(c, "ls_z_2", 144, 6, "巴扎织梭圣所");
  }

  // -------------------------------------------------------------------------
  // Royal Snilfard Masked Palace (-95, -95) — columned carpeted hall, nobles
  // -------------------------------------------------------------------------
  {
    const px = -95, pz = -95;
    const hall = enterableHall(c, {
      x: px, z: pz, w: 38, d: 28, h: 13, wallMat: "sandstone", wallColor: 0xdcb885, roofColor: 0xcaa06a,
      doors: ["s", "e", "n"], doorW: 8, skylight: 12, columns: true, carpetFloor: true,
    });
    // Gold-lacquered throne dais (stepped, walkable) and golden masks display
    const dz = pz - dDepth(28) * 0.28;
    function dDepth(d: number) { return d; }
    c.batch.box("lapis", px, hall.floorY + 0.4, dz, 14, 0.8, 8, 0xffffff);
    c.obb({ x: px, z: dz, w: 14, d: 8, y0: hall.floorY, y1: hall.floorY + 0.8, yaw: 0, climbable: false, kind: "platform", surface: "stone" });
    stairs(c, px, hall.floorY, dz + 5.2, 0, -1, 6, 0.2, 0.45, 4, "stone", 0xe2c492, false);
    c.batch.box("gold", px, hall.floorY + 1.5, dz - 2, 2.4, 1.4, 2.0, 0xd8ae48);
    c.batch.box("gold", px, hall.floorY + 2.7, dz - 2.8, 2.4, 1.6, 0.4, 0xd8ae48);
    // Gilded standing masks on pedestals (Snilfard masks!)
    for (const sx of [-4.5, 4.5]) {
      c.batch.cyl("stone", px + sx, hall.floorY, dz, 0.5, 0.6, 1.5, 0xcbb494, 10);
      c.batch.sphere("gold", px + sx, hall.floorY + 1.95, dz, 0.45, 0.65, 0.32, 0xe6be58, 14);
    }
    for (const [nx, nz] of [[-6, -2], [5, 3], [-9, 6], [8, -7], [0, 8]]) {
      c.guards.push({ x: px + nx, z: pz + nz, archetype: "noble", kind: "civilian", stationary: false, patrol: [[px + nx, pz + nz], [px - nx, pz + nz * 0.5]], cloth: [0x5a2d6e, 0x234a78, 0x7d242e, 0x2f6248][Math.abs(nx) % 4] });
    }
    // Palace guards (masked elite)
    c.guards.push(
      { x: px - 8, z: pz + 16, archetype: "sniGuard", kind: "guard", stationary: true },
      { x: px + 8, z: pz + 16, archetype: "sniGuard", kind: "guard", stationary: true },
      { x: px, z: pz + 2, archetype: "priest", kind: "elite", patrol: [[px - 8, pz + 2], [px + 8, pz + 2]] },
    );
    c.lamps.push({ x: px, y: hall.floorY + 8, z: pz, color: 0xffc46b, intensity: 46, dist: 42 });
    loomShrineAnchor(c, "ls_z_3_extra", -62, -92, "宫城织梭圣所"); // extra binding point (counts as loomShrine kind)
  }

  // -------------------------------------------------------------------------
  // Sacrifice Court (72, -74): bronze bull altar, fire pit, colonnade, Maiden
  // -------------------------------------------------------------------------
  {
    const sx = ZYC_LM.sacrificeCourt.x, sz = ZYC_LM.sacrificeCourt.z;
    c.batch.box("stone", sx, 2.06, sz, 46, 0.12, 44, 0xdcc08f, 0, 3.2);
    // Altar stepped platform with bronze bull & central fire pit (offset so maiden stands beside, safe)
    c.batch.box("stone", sx, 2.4, sz - 8, 14, 0.8, 10, 0xb89464);
    c.obb({ x: sx, z: sz - 8, w: 14, d: 10, y0: 2, y1: 2.8, yaw: 0, climbable: false, kind: "platform", surface: "stone" });
    buildBronzeBull(c, sx, 2.8, sz - 10.5, 0.95, Math.PI);
    // Sacrificial brazier ring
    for (const [fx, fz] of [[sx - 6, sz - 4], [sx + 6, sz - 4], [sx, sz - 5]]) {
      c.batch.cyl("gold", fx, 2.8, fz, 0.85, 0.5, 0.9, 0x9c6b2e, 10);
      addFlame(c, fx, 3.7, fz, 1.1);
    }
    // Perimeter colonnade with wide 4-way openings
    for (let i = -3; i <= 3; i++) {
      if (Math.abs(i) <= 1) continue; // wide gates on 4 sides
      column(c, sx + i * 6.2, 2, sz - 20, 8, 0.65, "sandstone", 0xe6c692);
      column(c, sx + i * 6.2, 2, sz + 20, 8, 0.65, "sandstone", 0xe6c692);
      column(c, sx - 21, 2, sz + i * 6.2, 8, 0.65, "sandstone", 0xe6c692);
      column(c, sx + 21, 2, sz + i * 6.2, 8, 0.65, "sandstone", 0xe6c692);
    }
    // White silk canopies over side aisles
    for (const s of [-1, 1]) c.batch.clothPanel(sx + s * 21, 10.2, sz, 0.1, 1, 0xffffff, 0);
    // Maiden stands on open south-east side of courtyard (easy to approach, visible!)
    const mx = sx + 5, mz = sz + 5;
    c.npcs.push({ x: mx, z: mz, questTag: "maiden", name: "白纱祭女", archetype: "maiden", cloth: 0xf6f1e6, skin: 0xf0c8ae });
    // White veil banner poles around maiden (not blocking)
    c.lamps.push({ x: mx, y: 6, z: mz, color: 0xffe6b8, intensity: 22, dist: 20 });

    // Priests & guards in court (patrol routes away from maiden immediate circle so player can approach/sneak)
    c.guards.push(
      { x: sx - 8, z: sz - 12, archetype: "priest", kind: "elite", patrol: [[sx - 8, sz - 12], [sx + 8, sz - 12]] },
      { x: sx - 14, z: sz + 10, archetype: "sniGuard", kind: "guard", patrol: [[sx - 14, sz + 10], [sx - 14, sz - 6]] },
      { x: sx + 15, z: sz - 8, archetype: "sniGuard", kind: "guard", patrol: [[sx + 15, sz - 8], [sx + 15, sz + 10]] },
      { x: sx - 4, z: sz + 15, archetype: "sniArcher", kind: "archer", stationary: true },
    );
    hayCart(c, sx - 18, sz + 23, Math.PI / 2);
    tallGrassPatch(c, sx + 19, sz + 17, 4.2);
  }

  function tallGrassPatch(cc: CityContext, x: number, z: number, r: number): void {
    cc.grassPatches.push({ x, z, r });
    for (let i = 0; i < 22; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const rr = Math.sqrt((i + 0.5) / 22) * r;
      const gx = x + Math.cos(a) * rr, gz = z + Math.sin(a) * rr;
      cc.batch.cone("foliage", gx, cc.gy(gx, gz), gz, 0.32, 1.0, i % 2 ? 0x9b8b4c : 0x83763e, 4, a);
    }
  }

  // -------------------------------------------------------------------------
  // Guild of Blind Assassins (-84, 184 hall; trial perch at (-64, 152))
  // -------------------------------------------------------------------------
  {
    // Guild hall SW of courtyard (keeps trial perch & its south stairs clear)
    const gh = enterableHall(c, {
      x: -84, z: 186, w: 24, d: 16, h: 9, wallMat: "sandstone", wallColor: 0xcfa874, roofColor: 0xb58d5c,
      doors: ["n", "e"], doorW: 7, skylight: 6, columns: true, carpetFloor: true,
    });
    c.npcs.push({ x: -84, y: gh.floorY, z: 183, questTag: "master", name: "织针长者", archetype: "assassinNpc", cloth: 0x2b2838, skin: 0xd6ad8e });
    // Master loom-desk & scroll racks
    buildLoom(c, -88, gh.floorY, 188, 0, 1, 0.85);
    c.lamps.push({ x: -84, y: gh.floorY + 4.5, z: 184, color: 0xffc36e, intensity: 36, dist: 30 });
    addFlame(c, -80, gh.floorY + 1.4, 189, 0.45);

    // Trial Perch: adobe flat roof building at (-64, 152), height ~11m, wooden stairs south
    const tpX = -64, tpZ = 152;
    const tp = adobeBuilding(c, { x: tpX, z: tpZ, w: 16, d: 16, h: 11, lapisBand: true, awning: false, ladder: true, color: 0xd8b17e });
    // External wooden stairs on south arriving flush on roof topY
    const sy0 = c.gy(tpX, 178);
    const rise = tp.topY - sy0;
    const nSteps = 28;
    stairs(c, tpX, sy0, 178, 0, -1, 3.4, rise / nSteps, 18 / nSteps, nSteps, "wood", 0x8a5f37, true);
    // Sloped wooden stair handrails WITH vertical balusters standing on every 3rd tread
    const stepD = 18 / nSteps, stepH = rise / nSteps;
    for (const s of [-1, 1]) {
      const rx = tpX + s * 1.62;
      for (let i = 0; i < nSteps; i += 3) {
        const bz = 178 - (i + 0.5) * stepD;
        const bt = sy0 + (i + 1) * stepH;
        c.batch.cyl("wood", rx, bt, bz, 0.05, 0.055, 0.98, 0x5d3c22, 6);
      }
      const zA = 178 - 0.5 * stepD, zB = 178 - (nSteps - 0.5) * stepD;
      const yA = sy0 + stepH + 0.98, yB = sy0 + nSteps * stepH + 0.98;
      const len = Math.hypot(zA - zB, yB - yA) + 0.25;
      const ang = Math.atan2(yB - yA, zA - zB);
      c.batch.add("wood", new THREE.BoxGeometry(0.12, 0.12, len), rx, (yA + yB) * 0.5, (zA + zB) * 0.5, 0, 0x7a5230, ang);
    }
    // Guild wooden shuttle token on roof (m1_trial_perch) — placed on clear roof spot
    placeFreeTokenSpot(c, "m1_trial_perch", tpX, tpZ, tp.topY, "行会木梭信物");

    loomShrineAnchor(c, "ls_z_0", -58, 168, "盲梭行会织梭圣所");

    // Guild compound low courtyard walls & training yard (open south-east)
    c.batch.box("sandstone", -96, 3.6, 166, 1.0, 3.2, 24, 0xcfa672);
    c.obb({ x: -96, z: 166, w: 1, d: 24, y0: 2, y1: 5.2, yaw: 0, climbable: true, kind: "wall", surface: "sand" });
    // Training dummies & balance beams around (-70, 176) perimeter (center escape rally clear)
    for (const [dx, dz] of [[-62, 184], [-56, 190], [-76, 168]]) {
      const gy = c.gy(dx, dz);
      c.batch.cyl("wood", dx, gy, dz, 0.12, 0.14, 1.9, 0x7a5230, 8);
      c.batch.sphere("trim", dx, gy + 2.1, dz, 0.28, 0.3, 0.28, 0xd8c39a, 8);
      c.batch.box("wood", dx, gy + 1.5, dz, 1.4, 0.12, 0.12, 0x8a5d35);
    }
    // Guild assassins NPC (friendly watchers on rooftops)
    c.guards.push({ x: -60, z: 192, archetype: "assassinNpc", kind: "civilian", patrol: [[-60, 192], [-48, 192], [-48, 182]] });
    hayCart(c, -76, 198, 0);
    hayCart(c, -54, 198, Math.PI / 2);
    palmTree(c, -92, 172, 1.0);
    palmTree(c, -48, 174, 1.1);
  }

  // -------------------------------------------------------------------------
  // Violet Sea Harbor, Lighthouse (view_z_2), Black-sail Ships & Escape Ship
  // -------------------------------------------------------------------------
  {
    // Stone quay promenade at z = -256
    c.batch.boxB("stone", -10, -4, -256, 240, 6.0, 12, 0x9a8a74, 0, 3.2);
    c.obb({ x: -10, z: -256, w: 240, d: 12, y0: -4, y1: 2.0, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    c.batch.box("stone", -10, 2.04, -256, 240, 0.1, 11, 0xcbb493, 0, 3.2);
    for (let lx = -110; lx <= 90; lx += 24) {
      brazier(c, lx, -252);
      c.batch.cyl("darkIron", lx + 8, 2, -260.5, 0.22, 0.26, 0.6, 0x26292e, 8);
    }

    // Causeway piers extending north into violet water
    woodPier(c, -88, -260, -302, 10, 2.3);
    woodPier(c, -34, -260, -298, 10, 2.3);
    // Long stone causeway straight to escapeShip (-4, -312) — flush height 2.4 with ship deck!
    c.batch.boxB("stone", -4, -5, -280, 9.6, 7.4, 64, 0xa5947a, 0, 3.0);
    c.obb({ x: -4, z: -280, w: 9.6, d: 64, y0: -5, y1: 2.4, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    // Decorative causeway bollards & lamps (outside center lane)
    for (let z = -264; z >= -304; z -= 10) {
      c.batch.box("stone", -8.2, 2.65, z, 0.6, 0.5, 0.6, 0xd8c7a4);
      c.batch.box("stone", 0.2, 2.65, z, 0.6, 0.5, 0.6, 0xd8c7a4);
      c.batch.box("lampGlow", -8.2, 3.15, z, 0.3, 0.4, 0.3, 0xffc978);
      c.lamps.push({ x: -8.2, y: 3.2, z, color: 0xffb45c, intensity: 18, dist: 20 });
    }

    // Black-sailed warships anchored in violet bay
    buildShip(c, -22, -286, 0.08, { len: 38, beam: 9.5, deckY: 2.3, keelY: -4.2, black: true, masts: 2 });
    buildShip(c, 22, -294, -0.14, { len: 42, beam: 10.5, deckY: 2.2, keelY: -4.4, black: true, masts: 2 });
    buildShip(c, -76, -314, 0.32, { len: 46, beam: 11.5, deckY: 2.4, keelY: -4.6, black: true, masts: 3 });
    // The Escape Ship: deck aligned with causeway at y=2.4 centered at (-4, -316) so (-4,-312) is on deck!
    buildShip(c, -4, -316, 0, { len: 46, beam: 11, deckY: 2.4, keelY: -4.2, black: true, masts: 2 });
    // Crimson trim banners on escape ship mast
    c.batch.clothPanel(-3, 26, -310, 2.4, 1.6, 0xb32832, 0);
    hayCart(c, -24, -254, Math.PI / 2);

    // Dock crates, barrels, ropes & porters
    for (let i = 0; i < 18; i++) {
      const cx = -102 + i * 11, cz = -256 + (i % 2) * 2.5;
      c.batch.box("wood", cx, 2.0 + 0.6, cz, 1.3, 1.2, 1.3, i % 3 ? 0x8b643c : 0x6c4a2b);
      c.obb({ x: cx, z: cz, w: 1.3, d: 1.3, y0: 2, y1: 3.2, yaw: 0, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
    }
    c.guards.push(
      { x: -40, z: -254, archetype: "sniGuard", kind: "guard", patrol: [[-60, -254], [-20, -254]] },
      { x: 36, z: -254, archetype: "sniGuard", kind: "guard", patrol: [[20, -254], [60, -254]] },
      { x: 0, z: -252, archetype: "sniArcher", kind: "archer", stationary: true },
    );
    c.guards.push({ x: -16, y: 2.3, z: -284, archetype: "sniGuard", kind: "guard", patrol: [[-16, -280], [-16, -294]] });

    // Lighthouse on rocky point (-56, -294): tapered octagonal stone tower on square base with switchback stair frame to gallery
    const lx = ZYC_LM.lighthouse.x, lz = ZYC_LM.lighthouse.z;
    // Causeway linking lighthouse rock to quay (x = -56 from -260 to -294 at y=2.2)
    c.batch.boxB("stone", lx, -5, -278, 8, 7.2, 38, 0x9a8a74);
    c.obb({ x: lx, z: -278, w: 8, d: 38, y0: -5, y1: 2.2, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    // Lighthouse rocky base platform at y=2.2 & switchback tower inside square light enclosure
    c.batch.boxB("stone", lx, -4, lz, 22, 6.2, 22, 0xa5937a);
    c.obb({ x: lx, z: lz, w: 22, d: 22, y0: -4, y1: 2.2, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    // Square lighthouse core (climbable) with alternating stone bands + switchback stairs wrapping outside
    const lhH = 34;
    c.batch.cyl("stone", lx, 2.2, lz, 3.8, 5.2, lhH - 2, 0xe2d8c4, 8);
    c.batch.cyl("lapis", lx, 2.2 + (lhH - 2) * 0.48, lz, 4.4, 4.55, 1.6, 0xffffff, 8);
    c.obb({ x: lx, z: lz, w: 8.4, d: 8.4, y0: 2.2, y1: 2.2 + lhH - 2, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
    // Switchback stairs tower right beside lighthouse landing on gallery at y = 2.2 + lhH
    const galTop = 2.2 + lhH;
    switchbackTower(c, lx + 13.5, lz, 2.2, galTop, { mat: "stone", color: 0xc8baa0, deckMat: "stone", buildDeck: false });
    // Gallery platform spanning over lighthouse top + connecting bridge from stairs
    c.batch.box("stone", lx + 3, galTop - 0.25, lz, 24, 0.5, 14, 0xd8ccb4, 0, 3.0);
    c.obb({ x: lx + 3, z: lz, w: 24, d: 14, y0: galTop - 0.5, y1: galTop, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    c.roofRecords.push({ x: lx, y: galTop, z: lz, w: 14, d: 14 });
    // Lantern house (glass + iron cap + glowing beacon)
    c.batch.cyl("darkIron", lx - 3, galTop, lz, 2.6, 2.6, 0.6, 0x2c3038, 12);
    c.batch.cyl("glass", lx - 3, galTop + 0.6, lz, 2.2, 2.2, 3.4, 0xffffff, 12);
    c.batch.cyl("lampGlow", lx - 3, galTop + 1.0, lz, 1.0, 1.0, 2.4, 0xffe29c, 12);
    c.batch.cone("slate", lx - 3, galTop + 4.0, lz, 2.9, 2.2, 0x3a4352, 12);
    c.obb({ x: lx - 3, z: lz, w: 4.4, d: 4.4, y0: galTop, y1: galTop + 4.2, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
    c.lamps.push({ x: lx - 3, y: galTop + 2.2, z: lz, color: 0xffdf8a, intensity: 80, dist: 90 });
    placeViewpointSafe(c, "view_z_2", "紫海灯塔回廊", lx + 6, lz + 3.5, galTop);

    // Updrafts near harbor & ziggurat for glider parkour fun
    c.updrafts.push({ x: 0, z: -60, r: 6, topY: 64 }, { x: -18, z: -258, r: 6, topY: 55 }, { x: 118, z: 34, r: 6, topY: 48 });
  }

  // -------------------------------------------------------------------------
  // Western Tombs of the Dead & Wolf Wastes (-272, -40) & view_z_3
  // -------------------------------------------------------------------------
  {
    const tx = ZYC_LM.tombs.x, tz = ZYC_LM.tombs.z;
    // Three stepped pyramid tombs with south stair ramps (climbable)
    const tombDefs: [number, number, number, number][] = [
      [tx, tz - 12, 34, 16],
      [tx - 40, tz + 18, 26, 12],
      [tx + 38, tz + 22, 24, 10],
    ];
    for (const [mx, mz, size, h] of tombDefs) {
      const baseY = c.gy(mx, mz);
      const levels = 4;
      for (let l = 0; l < levels; l++) {
        const lw = size * (1 - (l / levels) * 0.72);
        const y0 = baseY + (h / levels) * l, y1 = baseY + (h / levels) * (l + 1);
        c.batch.boxB("stone", mx, y0, mz, lw, y1 - y0, lw, l % 2 ? 0xb49c7c : 0xc4ab88, 0, 3.4);
        c.obb({ x: mx, z: mz, w: lw, d: lw, y0, y1, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
      }
      // South stair ramp to summit platform
      stairs(c, mx, baseY, mz + size * 0.5 + 10, 0, -1, 3.2, (h + 0.2) / 40, (size * 0.5 + 9) / 40, 40, "stone", 0xcbb390, true);
      c.roofRecords.push({ x: mx, y: baseY + h, z: mz, w: size * 0.3, d: size * 0.3 });
      // Ghost-blue tomb fires at entrance
      addFlame(c, mx - 5, baseY, mz + size * 0.5 + 2, 0.9, true);
      addFlame(c, mx + 5, baseY, mz + size * 0.5 + 2, 0.9, true);
      // Sarcophagus & gold mask chest
      c.batch.box("stone", mx - 4, baseY + 0.5, mz + size * 0.5 + 5, 2.4, 1.0, 1.1, 0x9c8a70);
    }

    // Obelisk field & broken columns around (-252, -36) (contract 8 patrol area kept clear center)
    for (let i = 0; i < 18; i++) {
      const ox = tx + 20 + (i % 6) * 7.5, oz = tz - 34 + Math.floor(i / 6) * 12;
      if (Math.hypot(ox - (-252), oz - (-36)) < 13) continue;
      if (i % 3 === 0) obelisk(c, ox, oz, 9 + (i % 4) * 2);
      else {
        const gy = c.gy(ox, oz);
        const ch = 2.5 + (i % 4) * 1.5;
        c.batch.cyl("stone", ox, gy, oz, 0.62, 0.72, ch, 0xbda785, 10);
        c.obb({ x: ox, z: oz, w: 1.4, d: 1.4, y0: gy, y1: gy + ch, yaw: 0, climbable: true, kind: "prop", surface: "stone" });
      }
    }

    // Giant ancient beast ribcage arches half-buried in sand
    for (let r = 0; r < 7; r++) {
      const rx = tx - 22 + r * 6.5, rz = tz + 46;
      const gy = c.gy(rx, rz);
      const torus = new THREE.TorusGeometry(6.5, 0.32, 8, 20, Math.PI);
      c.batch.add("trim", torus, rx, gy - 0.5, rz, Math.PI / 2, 0xe8dfc8);
      void r;
    }

    // Main tomb overlook obelisk platform with switchback stairs -> view_z_3
    const oy = c.gy(tx - 26, tz - 34);
    const st = switchbackTower(c, tx - 26, tz - 34, oy, oy + 22, { mat: "sandstone", color: 0xb99a6e, deckMat: "stone" });
    obelisk(c, st.cx - 4.5, st.cz - 3.2, 10);
    placeViewpointSafe(c, "view_z_3", "西方亡灵山碑林高台", st.cx + 3.5, st.cz + 3.2, st.deckY);

    // Desert palm oasis near tombs edge
    for (let i = 0; i < 14; i++) {
      const px = tx + 64 + (i % 5) * 6, pz = tz + 56 + Math.floor(i / 5) * 6;
      palmTree(c, px, pz, 0.9 + (i % 3) * 0.15);
    }

    // Wolf packs prowling outside tombs (avoid spawn & main roads)
    for (let i = 0; i < 11; i++) {
      const wx = tx - 30 + (i % 4) * 24, wz = tz + 55 + Math.floor(i / 4) * 24;
      c.guards.push({
        id: `wolf_${i}`, x: wx, z: wz, archetype: "wolf", kind: "wolf",
        patrol: [[wx - 12, wz - 8], [wx + 12, wz + 10], [wx + 6, wz - 14]],
        name: "陵墓沙狼",
      });
    }
    // Tomb guards near contract 8 perimeter (light)
    c.guards.push({ x: tx + 34, z: tz - 22, archetype: "priest", kind: "elite", patrol: [[tx + 34, tz - 22], [tx + 44, tz - 12]] });
  }

  // -------------------------------------------------------------------------
  // Eastern Dry Riverbed Canyon, Ancient Aqueduct (view_z_6) & Toll Post
  // -------------------------------------------------------------------------
  {
    // Aqueduct across canyon at z = -15: top walkway at y = 24, spanning x from 198 to 338
    const az = -15, deckY = 24;
    // Piers & arches (piers descend into canyon floor)
    for (let px = 210; px <= 330; px += 18) {
      const gy = c.gy(px, az);
      for (const dz of [-2.6, 2.6]) {
        c.batch.boxB("sandstone", px, gy - 2, az + dz, 3.6, deckY - gy, 2.2, 0xc8a16e, 0, 3.0);
        c.obb({ x: px, z: az + dz, w: 3.6, d: 2.2, y0: gy - 2, y1: deckY - 0.5, yaw: 0, climbable: true, kind: "solid", surface: "sand" });
      }
      // Arch lintel band below deck
      c.batch.box("sandstone", px, deckY - 2.5, az, 18.2, 2.2, 7.2, 0xd2ac78, 0, 3.2);
    }
    // Continuous top walkway slab (one unbroken collider so sprinting across never trips!)
    c.batch.box("sandstone", 268, deckY - 0.4, az, 144, 0.8, 8.4, 0xdcb884, 0, 3.2);
    c.obb({ x: 268, z: az, w: 144, d: 8.4, y0: deckY - 0.8, y1: deckY, yaw: 0, climbable: true, kind: "platform", surface: "sand" });
    c.roofRecords.push({ x: 268, y: deckY, z: az, w: 144, d: 8.4 });
    // Low side curbs (vaultable)
    for (const s of [-1, 1]) {
      c.batch.box("stone", 268, deckY + 0.3, az + s * 4.0, 144, 0.6, 0.4, 0xe6c792);
      c.obb({ x: 268, z: az + s * 4.0, w: 144, d: 0.4, y0: deckY, y1: deckY + 0.6, yaw: 0, climbable: true, kind: "parapet", surface: "stone", blocksSight: false });
    }

    // West approach masonry stair ramp from ground (x=180, y=2) up to aqueduct deck (x=198, y=24)
    // Rise 22m over run 18m — build wide stone stairs along X with step boxes
    const xStart = 178, xEnd = 197, runX = xEnd - xStart;
    const nS = 60, riseS = deckY - 2.0;
    for (let i = 0; i < nS; i++) {
      const sx = xStart + (i + 0.5) * (runX / nS);
      const top = 2.0 + (i + 1) * (riseS / nS);
      c.batch.boxB("stone", sx, 1.6, az, runX / nS + 0.04, top - 1.6, 7.6, 0xd0ab78, 0, 3);
      c.obb({ x: sx, z: az, w: runX / nS + 0.06, d: 7.6, y0: 1.6, y1: top, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
    }
    // Bridge overlap from ramp top (x=197) onto aqueduct deck (starts x=196)
    c.batch.box("stone", 197, deckY - 0.3, az, 4.5, 0.6, 8.0, 0xdcb884);
    c.obb({ x: 197, z: az, w: 4.5, d: 8.0, y0: deckY - 0.6, y1: deckY, yaw: 0, climbable: false, kind: "platform", surface: "sand" });

    // Watchtower on aqueduct for view_z_6 (switchback from deck y=24 up to y=34)
    const wt = switchbackTower(c, 272, az, deckY, 34, { mat: "sandstone", color: 0xc9a06c, deckMat: "stone" });
    placeViewpointSafe(c, "view_z_6", "东方干河谷古渡槽望楼", wt.cx, wt.cz, wt.deckY);

    // Canyon toll checkpoint (contract 6 at (238, -14) — ground level beside aqueduct)
    const tx = 238, tz = -8; // slight north of aqueduct ramp so patrol space open
    void tz;
    const ty = c.gy(tx, -14);
    c.batch.box("stone", 242, ty + 0.06, -24, 10, 0.12, 10, 0xc9a674);
    // Toll booth small hut & barrier beam (keep (238,-14) itself open)
    c.batch.box("sandstone", 243, ty + 1.8, -24, 4.2, 3.6, 4.2, 0xd4ae7a);
    c.batch.gableRoof("slate", 243, ty + 3.6, -24, 4.6, 1.2, 4.6, 0x4d3b2e);
    c.obb({ x: 243, z: -24, w: 4.2, d: 4.2, y0: ty, y1: ty + 3.6, yaw: 0, climbable: true, kind: "solid", surface: "sand" });
    addFlame(c, 235, ty, -22, 0.8);
    palmTree(c, 226, -34, 1.0);
    palmTree(c, 232, 4, 1.1);

    // Dry canyon palms & boulders at canyon floor
    for (let i = 0; i < 26; i++) {
      const bz = -150 + i * 12;
      const bcx = canyonCenterX(bz) + (i % 2 ? -5 : 5);
      const by = c.gy(bcx, bz);
      c.batch.sphere("stone", bcx, by + 0.6, bz, 1.4, 1.0, 1.6, 0xa8845c, 8);
      if (i % 4 === 0) palmTree(c, bcx + 4, bz + 3, 0.85);
    }
  }

  // -------------------------------------------------------------------------
  // Southern Desert details: caravan wrecks, obelisks, desert palms, dunes rocks
  // -------------------------------------------------------------------------
  {
    for (let i = 0; i < 70; i++) {
      const dx = (rng() - 0.5) * 600, dz = 214 + rng() * 120;
      if (Math.abs(dx) < 14) continue; // keep south gate road clear
      const gy = c.gy(dx, dz);
      if (rng() < 0.55) {
        c.batch.sphere("sandstone", dx, gy + 0.4, dz, 1.2 + rng() * 2, 0.8 + rng() * 1.2, 1.4 + rng() * 2, 0xb88c5c, 8);
      } else if (rng() < 0.5) {
        palmTree(c, dx, dz, 0.9 + rng() * 0.3);
      } else {
        // Desert scrub / dry grass
        c.batch.cone("foliage", dx, gy, dz, 0.8, 0.9, 0x8c7d44, 6);
      }
    }
    // Ruined desert caravan wagons (hay cart style + crates)
    hayCart(c, 26, 232, 0.4);
    hayCart(c, -34, 248, -0.3);
  }

  // -------------------------------------------------------------------------
  // Additional street guards, priests & patrols across Sakiel-Norn
  // -------------------------------------------------------------------------
  {
    const zGuards: [string, number, number, [number, number][], "guard" | "elite" | "archer"][] = [
      ["sniGuard", -8, 48, [[-8, 48], [-8, 112], [8, 112], [8, 48]], "guard"],
      ["sniGuard", 12, -8, [[12, -8], [12, -32], [-12, -32], [-12, -8]], "guard"],
      ["sniGuard", -58, -32, [[-58, -32], [-28, -32]], "guard"],
      ["sniGuard", 58, -32, [[28, -32], [58, -32]], "guard"],
      ["sniArcher", -32, -38, [[-32, -38], [-32, -38]], "archer"],
      ["sniArcher", 34, -38, [[34, -38], [34, -38]], "archer"],
      ["sniGuard", 74, 8, [[74, 8], [104, 8], [104, 22]], "guard"],
      ["sniGuard", 142, 24, [[142, 24], [142, 56]], "guard"],
      ["sniGuard", -112, 20, [[-134, 20], [-88, 20]], "guard"],
      ["sniGuard", -130, 110, [[-146, 110], [-102, 110]], "guard"],
      ["sniElite", -12, -22, [[-12, -22], [12, -22]], "elite"],
      ["priest", -14, -88, [[-14, -88], [14, -88]], "elite"],
      ["sniGuard", -86, -62, [[-86, -62], [-112, -62], [-112, -120]], "guard"],
      ["sniGuard", 96, -70, [[96, -70], [96, -110], [118, -110]], "guard"],
      ["sniGuard", -66, 120, [[-66, 120], [-66, 156]], "guard"],
      ["overseer", -96, 62, [[-96, 62], [-112, 62]], "elite"],
    ];
    for (const [arch, x, z, pat, kind] of zGuards) {
      c.guards.push({ x, z, archetype: arch, kind, patrol: pat, hasLantern: true });
    }
  }

  // -------------------------------------------------------------------------
  // Collectibles: Remaining 15 Pages (21..35), Buttons 12..23, Clippings 11..17,
  // Chests & Coins
  // -------------------------------------------------------------------------
  const zycPages: [number, number, number, number | null][] = [
    [21, -84, 184, 2.3], // guild hall
    [22, -64, 150, 13.4], // trial perch roof
    [23, -118, 48, null], // loom hall interior ground (floorY+0.1 resolves)
    [24, 118, 24, 8.95], // bazaar arch beam
    [25, 84, 30, null], // contract 0 yard
    [26, 54, -74, 14.1], // ziggurat T1 east terrace
    [27, 12, -66, 26.1], // ziggurat T2 south terrace
    [28, -14, -122, 50.1], // ziggurat T4 summit
    [29, -272, -52, null], // tomb pyramid summit area
    [30, -56, -292, 36.3], // lighthouse gallery
    [31, -4, -314, 2.5], // escape ship deck
    [32, 276, -15, 24.1], // aqueduct walkway
    [33, -272, -40, null], // tombs field
    [34, -95, -95, null], // palace hall interior
    [35, 20, 240, null], // desert dunes south
  ];
  for (const [refId, x, z, yHint] of zycPages) {
    let y = yHint !== null ? yHint : c.gy(x, z) + 0.1;
    const probeY = yHint !== null ? yHint + 2 : c.gy(x, z) + 2.2;
    const g = c.physics.groundHeightAt(x, z, probeY, 3.0, c.mask());
    if (Math.abs(g - y) < 4.5) y = g + 0.1;
    if (c.physics.isBlocked(x, y + 0.05, z, 0.35, 1.3, c.mask())) {
      const fs = c.physics.findFreeSpot(x, y, z, c.mask());
      y = fs.y;
    }
    c.spot({ id: `page_${refId}`, kind: "page", world: 1, x, y, z, label: `手稿残页 · 第 ${refId + 1} 页`, refId, radius: 2.4 });
  }

  const zycButtons: [number, number, number][] = [
    [12, -82, 180], [13, -116, 44], [14, 120, 36], [15, -96, -90],
    [16, 76, -70], [17, -10, -280], [18, -272, -48], [19, -56, -290],
    [20, 262, -15], [21, -64, 152], [22, 4, -44], [23, -30, -114],
  ];
  zycButtons.forEach(([id, x, z]) => {
    const y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 2, 2.5, c.mask());
    const fs = c.physics.isBlocked(x, y + 0.1, z, 0.35, 1.3, c.mask()) ? c.physics.findFreeSpot(x, y, z, c.mask()) : { x, y, z };
    c.spot({ id: `btn_${id}`, kind: "buttonSpecimen", world: 1, x: fs.x, y: fs.y, z: fs.z, label: `纽扣标本 · ${id + 1} 号`, refId: id, radius: 2.4 });
  });

  for (let i = 11; i < 18; i++) {
    const spots: [number, number][] = [[-60, 170], [-114, 62], [102, 36], [-8, -254], [-256, -24], [48, -54], [-90, -70]];
    const [x, z] = spots[i - 11];
    const y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 1, 1.5, c.mask());
    c.spot({ id: `clip_${i}`, kind: "clipping", world: 1, x, y, z, label: `异界墨水染过的剪报 · 第 ${i + 1} 份`, refId: i, radius: 2.4 });
  }

  const zycChests: [number, number][] = [
    [-78, 170], [-116, 36], [-144, 78], [110, 52], [146, 30], [-108, -84],
    [-82, -108], [64, -64], [-16, -56], [44, -118], [-26, -294], [-276, -62],
    [254, 12], [-40, 186], [136, -92], [12, 156],
  ];
  zycChests.forEach(([x, z], i) => {
    const y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 2.5, 3.0, c.mask());
    const fs = c.physics.isBlocked(x, y + 0.05, z, 0.6, 1.4, c.mask()) ? c.physics.findFreeSpot(x, y, z, c.mask()) : { x, y, z };
    c.spot({ id: `chest_z_${i}`, kind: "chest", world: 1, x: fs.x, y: fs.y, z: fs.z, label: "镶铜雪松宝箱", refId: 500 + i, radius: 3.0 });
  });

  for (let i = 0; i < 85; i++) {
    let x: number, y: number, z: number;
    if (i % 3 === 0 && c.roofRecords.length) {
      const rf = c.roofRecords[Math.floor(rng() * c.roofRecords.length)];
      x = rf.x + (rng() - 0.5) * rf.w * 0.4;
      z = rf.z + (rng() - 0.5) * rf.d * 0.4;
      y = c.physics.groundHeightAt(x, z, rf.y + 1, 1.5, c.mask());
    } else {
      x = (rng() - 0.5) * 330;
      z = -220 + rng() * 390;
      y = c.physics.groundHeightAt(x, z, c.gy(x, z) + 1.2, 1.5, c.mask());
    }
    if (c.physics.isBlocked(x, y + 0.1, z, 0.35, 1.2, c.mask())) continue;
    c.spot({ id: `coin_z_${i}`, kind: "coinPouch", world: 1, x, y, z, label: "金砂小钱袋", refId: 100 + i, radius: 1.8 });
  }

  // Hide spots in dry scrub grass across city for stealth
  for (let i = 0; i < 22; i++) {
    const gx = (rng() - 0.5) * 300, gz = -180 + rng() * 340;
    if (Math.abs(gx) < 14) continue;
    if (!canPlaceBox(c, gx, gz, 3, 3, reserved)) continue;
    tallGrassPatch(c, gx, gz, 3.6);
  }
  // Player start cover haycart near guild square (not blocking spawn)
  hayCart(c, ZYC_LM.spawn.x + 10, ZYC_LM.spawn.z + 2, 0);

  finalizeFlames(c, materials);
  return c.finish(materials.mats, { key: "zycron", name: "萨基尔-诺恩 · 织书之城", nameEn: "Sakiel-Norn on Zycron" });
}

/** Helper for placing a mission token on a roof/platform at a guaranteed unblocked position. */
function placeFreeTokenSpot(c: CityContext, id: string, x: number, z: number, topY: number, label: string): void {
  const mask = c.mask();
  for (let r = 0; r <= 7; r += 1.2) {
    const steps = r === 0 ? 1 : 8;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
      const g = c.physics.groundHeightAt(tx, tz, topY + 0.8, 1.0, mask);
      if (Math.abs(g - topY) > 0.4) continue;
      if (c.physics.isBlocked(tx, topY + 0.05, tz, 0.6, 1.6, mask)) continue;
      c.spot({ id, kind: "missionItem", world: 1, x: tx, y: topY, z: tz, label, radius: 3.4 });
      return;
    }
  }
  c.spot({ id, kind: "missionItem", world: 1, x, y: topY, z, label, radius: 3.4 });
}
