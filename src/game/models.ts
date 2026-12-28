import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Entity, InteractableSpot } from "./types";

/**
 * Geometry convention:
 * - Character local forward = +Z, up = +Y, right = +X.
 * - World forward direction of an entity with yaw is (sin(yaw), cos(yaw)).
 * - Camera yaw convention (game.ts): with camYaw = 0, camera sits at +Z looking toward -Z.
 */

class PartGeo {
  private geos: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, colorHex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    g.applyMatrix4(m);
    const c = new THREE.Color(colorHex);
    const cnt = g.attributes.position.count;
    const cols = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    this.geos.push(g);
    return this;
  }
  box(w: number, h: number, d: number, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  cyl(rt: number, rb: number, h: number, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, segs = 10): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, segs), c, x, y, z, rx, ry, rz);
  }
  sph(r: number, c: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): this {
    return this.add(new THREE.SphereGeometry(r, 12, 10), c, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  coneHelper(r: number, h: number, c: number, x: number, y: number, z: number): this {
    return this.add(new THREE.ConeGeometry(r, h, 6), c, x, y, z);
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.geos, false)!;
    for (const x of this.geos) x.dispose();
    this.geos = [];
    g.computeBoundingSphere();
    return g;
  }
}

export interface PoseParams {
  rootPitch: number;
  rootRoll: number;
  rootYOffset: number;
  pelvisY: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  shLX: number; shRX: number;
  shLZ: number; shRZ: number;
  elL: number; elR: number;
  skirtSwing: number;
}

export function makePose(): PoseParams {
  return { rootPitch: 0, rootRoll: 0, rootYOffset: 0, pelvisY: 0, torsoPitch: 0, torsoYaw: 0, torsoRoll: 0, headPitch: 0, headYaw: 0, hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, shLX: 0, shRX: 0, shLZ: 0, shRZ: 0, elL: -0.15, elR: -0.15, skirtSwing: 0 };
}

export function fillPose(anim: string, time: number, speedRatio: number, attackT: number, p: PoseParams): void {
  p.rootPitch = 0; p.rootRoll = 0; p.rootYOffset = 0;
  p.pelvisY = 0; p.torsoPitch = 0; p.torsoYaw = 0; p.torsoRoll = 0;
  p.headPitch = 0; p.headYaw = 0;
  p.hipL = 0; p.hipR = 0; p.kneeL = 0; p.kneeR = 0;
  p.shLX = 0; p.shRX = 0; p.shLZ = 0.08; p.shRZ = -0.08;
  p.elL = -0.15; p.elR = -0.15; p.skirtSwing = 0;

  const s = Math.sin(time), c = Math.cos(time);
  switch (anim) {
    case "walk":
      p.hipL = s * 0.55; p.hipR = -s * 0.55;
      p.kneeL = Math.max(0, -c) * 0.65; p.kneeR = Math.max(0, c) * 0.65;
      p.shLX = -s * 0.42; p.shRX = s * 0.42;
      p.elL = -0.28; p.elR = -0.28;
      p.torsoPitch = 0.06;
      p.rootRoll = s * 0.025;
      break;
    case "run":
      p.hipL = s * 0.88; p.hipR = -s * 0.88;
      p.kneeL = Math.max(0.12, -c) * 1.05; p.kneeR = Math.max(0.12, c) * 1.05;
      p.shLX = -s * 0.78; p.shRX = s * 0.78;
      p.elL = -0.95; p.elR = -0.95;
      p.torsoPitch = 0.2;
      p.pelvisY = Math.abs(s) * 0.05 - 0.04;
      break;
    case "sprint":
      p.hipL = s * 1.08; p.hipR = -s * 1.08;
      p.kneeL = Math.max(0.2, -c) * 1.3; p.kneeR = Math.max(0.2, c) * 1.3;
      p.shLX = -s * 0.95; p.shRX = s * 0.95;
      p.elL = -1.15; p.elR = -1.15;
      p.torsoPitch = 0.3;
      p.rootRoll = s * 0.06;
      p.pelvisY = Math.abs(s) * 0.07 - 0.06;
      break;
    case "crouch":
      p.pelvisY = -0.46;
      p.hipL = -0.95 + s * 0.42 * speedRatio; p.hipR = -0.95 - s * 0.42 * speedRatio;
      p.kneeL = 1.35 + Math.max(0, -c) * 0.3; p.kneeR = 1.35 + Math.max(0, c) * 0.3;
      p.torsoPitch = 0.42;
      p.shLX = -0.4 - s * 0.25; p.shRX = -0.4 + s * 0.25;
      p.elL = -0.85; p.elR = -0.85;
      p.headPitch = -0.25;
      break;
    case "climb": {
      const a = s;
      p.torsoPitch = -0.12;
      p.shLX = -2.75 - a * 0.5; p.shRX = -2.75 + a * 0.5;
      p.shLZ = 0.2; p.shRZ = -0.2;
      p.elL = -0.35; p.elR = -0.35;
      p.hipL = -0.75 + a * 0.45; p.hipR = -0.75 - a * 0.45;
      p.kneeL = 1.1 - a * 0.35; p.kneeR = 1.1 + a * 0.35;
      p.headPitch = -0.25;
      break;
    }
    case "shimmy":
      p.shLX = -2.5; p.shRX = -2.5; p.elL = -0.4; p.elR = -0.4;
      p.hipL = -0.6 + s * 0.4; p.hipR = -0.6 - s * 0.4;
      p.kneeL = 0.9; p.kneeR = 0.9;
      p.torsoRoll = s * 0.12;
      break;
    case "hang":
      p.shLX = -2.85; p.shRX = -2.85; p.elL = -0.15; p.elR = -0.15;
      p.hipL = -0.3 + s * 0.12; p.hipR = -0.25 - s * 0.12;
      p.kneeL = 0.45; p.kneeR = 0.5;
      break;
    case "vault":
      p.rootPitch = -0.45;
      p.hipL = -1.2; p.hipR = -0.4;
      p.kneeL = 1.4; p.kneeR = 1.1;
      p.shLX = -1.2; p.shRX = 0.6; p.elL = -0.6; p.elR = -0.4;
      break;
    case "jump":
      p.torsoPitch = 0.18;
      p.shLX = -0.85 + s * 0.1; p.shRX = -0.95 - s * 0.1;
      p.shLZ = 0.35; p.shRZ = -0.35;
      p.elL = -0.8; p.elR = -0.7;
      p.hipL = -0.65; p.hipR = -0.3; p.kneeL = 1.05; p.kneeR = 0.65;
      break;
    case "leap":
      p.shLX = -1.35; p.shRX = -1.35;
      p.shLZ = 1.25; p.shRZ = -1.25;
      p.elL = -0.15; p.elR = -0.15;
      p.torsoPitch = -0.22;
      p.hipL = 0.25; p.hipR = -0.15;
      p.kneeL = 0.35; p.kneeR = 0.25;
      break;
    case "glide":
      p.rootPitch = 0.55;
      p.shLX = -1.2; p.shRX = -1.2; p.shLZ = 0.95; p.shRZ = -0.95; p.elL = -0.4; p.elR = -0.4;
      p.hipL = -0.2; p.hipR = -0.1; p.kneeL = 0.35; p.kneeR = 0.3;
      break;
    case "wallrun":
      p.torsoPitch = 0.22; p.torsoRoll = 0.25;
      p.hipL = s * 1.0; p.hipR = -s * 1.0; p.kneeL = 0.8; p.kneeR = 0.8;
      p.shLX = -s * 0.85; p.shRX = s * 0.85; p.elL = -1.0; p.elR = -1.0;
      break;
    case "attack":
      {
        const t = attackT; // 0..1 progress
        const swing = Math.sin(t * Math.PI);
        p.torsoYaw = -0.45 + t * 0.95;
        p.torsoPitch = 0.2 * swing;
        p.shRX = -1.55 - swing * 0.35; p.shRZ = -0.3 + t * 0.5; p.elR = -0.25;
        p.shLX = -0.5; p.elL = -0.9;
        p.hipL = -0.35; p.hipR = 0.25; p.kneeL = 0.3; p.kneeR = 0.2;
      }
      break;
    case "assassinate":
      p.shRX = -1.45; p.elR = -0.1; p.shLX = -0.9; p.elL = -1.1;
      p.torsoPitch = 0.48; p.pelvisY = -0.2;
      p.hipL = -0.8; p.hipR = 0.2; p.kneeL = 1.0; p.kneeR = 0.6;
      break;
    case "parry":
      p.shLX = -1.3; p.shRX = -1.5; p.shLZ = -0.35; p.elL = -1.3; p.elR = -0.7;
      p.torsoYaw = 0.3; p.torsoPitch = 0.14;
      p.hipL = -0.45; p.hipR = 0.3; p.kneeL = 0.5; p.kneeR = 0.3;
      break;
    case "hit":
      p.torsoPitch = -0.32; p.headPitch = -0.25;
      p.shLX = -0.4; p.shRX = -0.3;
      break;
    case "dead":
      p.rootPitch = -Math.PI * 0.5;
      p.rootYOffset = 0;
      p.pelvisY = -0.72;
      p.shLZ = 0.65; p.shRZ = -0.6;
      p.shLX = -0.2; p.shRX = 0.15;
      p.hipL = -0.1; p.hipR = 0.08; p.kneeL = 0.12; p.kneeR = 0.05;
      break;
    case "hide":
      p.pelvisY = -0.62;
      p.hipL = -1.1; p.hipR = -1.0; p.kneeL = 1.6; p.kneeR = 1.55;
      p.shLX = -0.5; p.shRX = -0.5; p.elL = -1.2; p.elR = -1.2;
      break;
    case "sit":
      p.pelvisY = -0.44;
      p.hipL = -1.45; p.hipR = -1.45; p.kneeL = 1.45; p.kneeR = 1.45;
      p.elL = -0.9; p.elR = -0.9; p.torsoPitch = 0.08;
      break;
    case "cheer":
      p.shLX = -2.7 + s * 0.25; p.shRX = -2.7 - s * 0.25;
      p.elL = -0.3; p.elR = -0.3;
      p.pelvisY = Math.abs(s) * 0.1;
      break;
    case "pray":
      p.torsoPitch = 0.18;
      p.shLX = -0.7; p.shRX = -0.7; p.elL = -1.4; p.elR = -1.4;
      p.shLZ = 0.1; p.shRZ = -0.1;
      break;
    case "talk":
      p.shRX = -0.6 + s * 0.15; p.elR = -1.1;
      p.headYaw = s * 0.12;
      break;
    default:
      // idle breathing
      p.torsoPitch = 0.02 + s * 0.015;
      p.shLX = -0.04 + s * 0.02; p.shRX = 0.04 - s * 0.02;
      p.headYaw = Math.sin(time * 0.4) * 0.06;
  }
}

// ---------------------------------------------------------------------------
// Crowd Renderer — instanced body parts across all NPCs
// ---------------------------------------------------------------------------

interface PartPool {
  mesh: THREE.InstancedMesh;
  cap: number;
  count: number;
}

const MAX_PER_POOL = 180;
const _mRoot = new THREE.Matrix4();
const _mA = new THREE.Matrix4();
const _mB = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _col = new THREE.Color();
const _scratchM: THREE.Matrix4[] = Array.from({ length: 16 }, () => new THREE.Matrix4());

export class CrowdRenderer {
  private pools = new Map<string, PartPool>();
  readonly group = new THREE.Group();
  private mat: THREE.MeshStandardMaterial;
  private emissiveMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.06 });
    this.emissiveMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.buildPools();
    scene.add(this.group);
  }

  private addPool(key: string, geo: THREE.BufferGeometry, emissive = false): void {
    const m = new THREE.InstancedMesh(geo, emissive ? this.emissiveMat : this.mat, MAX_PER_POOL);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Initialize instanceColor buffer so Three compiles with USE_INSTANCING_COLOR
    for (let i = 0; i < MAX_PER_POOL; i++) m.setColorAt(i, _col.setHex(0xffffff));
    m.count = 0;
    m.frustumCulled = false; // dynamic instances span whole city; distance culled on CPU
    m.castShadow = !emissive;
    m.receiveShadow = !emissive;
    this.pools.set(key, { mesh: m, cap: MAX_PER_POOL, count: 0 });
    this.group.add(m);
  }

  private buildPools(): void {
    // Torsos (grayscale shading so instanceColor tints them)
    this.addPool("torsoCoat", new PartGeo()
      .cyl(0.19, 0.24, 0.62, 0xe8e8e8, 0, 0.31, 0, 0, 0, 0, 10)
      .cyl(0.24, 0.31, 0.26, 0xd0d0d0, 0, 0.0, 0, 0, 0, 0, 10)
      .box(0.38, 0.05, 0.26, 0x6a5a48, 0, 0.12, 0) // belt darker shade
      .box(0.07, 0.06, 0.02, 0xf5d888, 0, 0.12, 0.14) // buckle
      .box(0.06, 0.34, 0.02, 0xf8f8f8, -0.07, 0.42, 0.18, 0, 0, -0.25) // lapel L
      .box(0.06, 0.34, 0.02, 0xf8f8f8, 0.07, 0.42, 0.18, 0, 0, 0.25) // lapel R
      .build());
    this.addPool("torsoArmor", new PartGeo()
      .cyl(0.21, 0.23, 0.58, 0xdadada, 0, 0.31, 0, 0, 0, 0, 10)
      .box(0.4, 0.3, 0.28, 0xffffff, 0, 0.42, 0)
      .box(0.48, 0.08, 0.3, 0xcccccc, 0, 0.58, 0) // shoulder plate
      .box(0.44, 0.07, 0.31, 0x9a8a70, 0, 0.1, 0) // belt
      .cyl(0.23, 0.32, 0.24, 0xb8b8b8, 0, -0.03, 0, 0, 0, 0, 8) // lamellar skirt
      .box(0.14, 0.42, 0.02, 0xffffff, 0, 0.34, 0.155)
      .build());
    this.addPool("torsoRobe", new PartGeo()
      .cyl(0.2, 0.33, 0.66, 0xeaeaea, 0, 0.3, 0, 0, 0, 0, 10)
      .cyl(0.33, 0.42, 0.65, 0xd6d6d6, 0, -0.3, 0, 0, 0, 0, 10)
      .box(0.43, 0.08, 0.32, 0xb8a060, 0, 0.16, 0)
      .box(0.1, 0.56, 0.03, 0xffffff, 0, 0.32, 0.21)
      .build());
    this.addPool("torsoDress", new PartGeo()
      .cyl(0.17, 0.19, 0.48, 0xeeeeee, 0, 0.36, 0, 0, 0, 0, 10)
      .cyl(0.19, 0.38, 0.78, 0xdcdcdc, 0, -0.22, 0, 0, 0, 0, 12)
      .box(0.36, 0.045, 0.25, 0x9e8c70, 0, 0.12, 0)
      .build());
    this.addPool("torsoMaiden", new PartGeo()
      .cyl(0.18, 0.21, 0.52, 0xfafafa, 0, 0.36, 0, 0, 0, 0, 12)
      .cyl(0.21, 0.4, 0.88, 0xffffff, 0, -0.28, 0, 0, 0, 0, 14)
      .box(0.42, 0.06, 0.28, 0xf3c969, 0, 0.1, 0)
      .box(0.22, 0.5, 0.03, 0x3358a8, 0, 0.34, 0.19) // lapis sash
      .box(0.1, 0.55, 0.34, 0xe6c368, 0, 0.34, 0) // shawl band
      .build());

    // Heads (skin tinted via instanceColor)
    this.addPool("headSkin", new PartGeo()
      .cyl(0.07, 0.08, 0.12, 0xeeeeee, 0, 0.02, 0)
      .add(new THREE.SphereGeometry(0.125, 14, 12), 0xffffff, 0, 0.15, 0, 0, 0, 0, 0.92, 1.12, 1.0)
      .add(new THREE.ConeGeometry(0.025, 0.06, 6), 0xf5f5f5, 0, 0.145, 0.125, Math.PI / 2, 0, 0)
      .build());

    // Hats & hair & masks (baked colors, instanceColor white)
    this.addPool("hairShort", new PartGeo()
      .sph(0.128, 0x2d211a, 0, 0.175, -0.02, 0.95, 1.0, 1.0)
      .box(0.22, 0.08, 0.16, 0x2d211a, 0, 0.2, -0.05)
      .build());
    this.addPool("hairWavy", new PartGeo()
      .sph(0.135, 0x5a301b, 0, 0.175, -0.02, 1.0, 1.0, 1.05)
      .sph(0.07, 0x5a301b, -0.11, 0.11, 0.0, 0.8, 1.4, 1.1)
      .sph(0.07, 0x5a301b, 0.11, 0.11, 0.0, 0.8, 1.4, 1.1)
      .build());
    this.addPool("hatFedora", new PartGeo()
      .cyl(0.21, 0.22, 0.025, 0x2c2620, 0, 0.24, 0, 0, 0, 0, 14)
      .cyl(0.115, 0.135, 0.12, 0x3b332b, 0, 0.31, 0, 0, 0, 0, 12)
      .cyl(0.138, 0.138, 0.025, 0x1a1612, 0, 0.26, 0, 0, 0, 0, 12)
      .sph(0.125, 0x2d211a, 0, 0.17, -0.02, 1, 0.8, 1)
      .build());
    this.addPool("hatPolice", new PartGeo()
      .sph(0.132, 0x1b263b, 0, 0.2, -0.01, 1, 0.9, 1)
      .box(0.22, 0.025, 0.12, 0x11151f, 0, 0.235, 0.11)
      .box(0.05, 0.05, 0.015, 0xe6be58, 0, 0.24, 0.13)
      .build());
    this.addPool("hatHelmet", new PartGeo()
      .sph(0.14, 0xb99448, 0, 0.19, 0, 1.0, 1.05, 1.05)
      .box(0.04, 0.1, 0.18, 0x8a6828, 0, 0.31, -0.01) // crest ridge
      .box(0.03, 0.13, 0.08, 0xb99448, -0.12, 0.12, 0.02) // cheek L
      .box(0.03, 0.13, 0.08, 0xb99448, 0.12, 0.12, 0.02) // cheek R
      .build());
    this.addPool("hatBlindfold", new PartGeo()
      // Braided hair + hood cowl + black blindfold band with brass buckle
      .sph(0.136, 0x1d1824, 0, 0.18, -0.03, 1.02, 1.02, 1.08)
      .box(0.08, 0.34, 0.08, 0x231b2b, -0.09, -0.02, -0.11, 0.15, 0, 0.1) // braid L
      .box(0.08, 0.38, 0.08, 0x231b2b, 0.09, -0.04, -0.11, -0.12, 0, -0.1) // braid R
      .cyl(0.131, 0.131, 0.05, 0x0b0b10, 0, 0.17, 0, 0, 0, 0, 14) // blindfold band
      .box(0.04, 0.035, 0.02, 0xd8b15a, 0, 0.17, -0.135) // back knot
      .build());
    this.addPool("hatMaskGold", new PartGeo()
      .box(0.21, 0.25, 0.07, 0xd9b24c, 0, 0.15, 0.1)
      .box(0.05, 0.05, 0.02, 0x14100c, -0.055, 0.19, 0.14)
      .box(0.05, 0.05, 0.02, 0x14100c, 0.055, 0.19, 0.14)
      .box(0.18, 0.1, 0.06, 0x1c2438, 0, 0.28, 0.02)
      .cyl(0.13, 0.135, 0.06, 0xd9b24c, 0, 0.31, 0, 0, 0, 0, 12)
      .build());
    this.addPool("hatCrownPriest", new PartGeo()
      .box(0.2, 0.25, 0.07, 0xcfa23e, 0, 0.15, 0.1)
      .cyl(0.1, 0.15, 0.26, 0xd8ae4c, 0, 0.38, 0, 0, 0, 0, 8)
      .box(0.24, 0.05, 0.2, 0x7a2230, 0, 0.3, 0)
      .build());
    this.addPool("hatOverseer", new PartGeo()
      .sph(0.138, 0x9e5b32, 0, 0.23, -0.01, 1.1, 0.7, 1.1)
      .box(0.18, 0.11, 0.05, 0xa8693a, 0, 0.15, 0.11)
      .build());
    this.addPool("hatDiademVeil", new PartGeo()
      .sph(0.13, 0x1b1518, 0, 0.17, -0.03, 1.0, 1.05, 1.0)
      .cyl(0.128, 0.13, 0.035, 0xe5bf58, 0, 0.23, 0.01, 0, 0, 0, 14)
      .add(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI * 1.4), 0xe5bf58, 0, 0.29, 0.09, 0, 0, -0.5)
      .box(0.28, 0.44, 0.04, 0xf2ece0, 0, -0.05, -0.14) // veil drape back
      .build());
    this.addPool("hatScarf", new PartGeo()
      .sph(0.14, 0x6d4d3a, 0, 0.17, -0.01, 1.0, 1.05, 1.05)
      .sph(0.07, 0x5a3d2d, 0, 0.11, -0.12)
      .build());

    // Limbs (unit lengths pointing DOWN along -Y from joint at origin)
    this.addPool("armU", new PartGeo().cyl(0.058, 0.05, 0.28, 0xe8e8e8, 0, -0.14, 0, 0, 0, 0, 8).sph(0.065, 0xe8e8e8, 0, 0, 0).build());
    this.addPool("armL", new PartGeo()
      .cyl(0.05, 0.044, 0.24, 0xe4e4e4, 0, -0.12, 0, 0, 0, 0, 8)
      .sph(0.046, 0x8f5d44, 0, -0.27, 0) // hand darker tint
      .build());
    this.addPool("legT", new PartGeo().cyl(0.082, 0.065, 0.42, 0xe0e0e0, 0, -0.21, 0, 0, 0, 0, 8).build());
    this.addPool("legS", new PartGeo()
      .cyl(0.062, 0.052, 0.38, 0xb4b4b4, 0, -0.19, 0, 0, 0, 0, 8)
      .box(0.12, 0.09, 0.23, 0x2c221c, 0, -0.4, 0.045) // boot
      .build());

    // Weapons in right hand (local forward +Z)
    this.addPool("weaponBlade", new PartGeo()
      .box(0.035, 0.03, 0.14, 0x3c2b1e, 0, -0.27, 0.05)
      .box(0.12, 0.025, 0.035, 0xc59b45, 0, -0.27, 0.13)
      .add(new THREE.ConeGeometry(0.025, 0.56, 4), 0xd9dfe8, 0, -0.26, 0.42, Math.PI / 2, 0, Math.PI / 4)
      .build());
    this.addPool("weaponSpear", new PartGeo()
      .cyl(0.016, 0.018, 1.9, 0x5a3c22, 0, -0.27, 0.45, Math.PI / 2, 0, 0, 6)
      .add(new THREE.ConeGeometry(0.04, 0.26, 4), 0xd4b668, 0, -0.27, 1.5, Math.PI / 2, 0, Math.PI / 4)
      .build());
    this.addPool("weaponBaton", new PartGeo().cyl(0.022, 0.026, 0.48, 0x3b2617, 0, -0.25, 0.16, Math.PI / 2, 0, 0, 8).build());
    this.addPool("crossbow", new PartGeo()
      .box(0.05, 0.06, 0.52, 0x5c3d24, 0, -0.27, 0.2)
      .box(0.5, 0.03, 0.04, 0x3d2a1a, 0, -0.25, 0.38)
      .box(0.03, 0.03, 0.34, 0xc9a75a, 0, -0.23, 0.32)
      .build());
    this.addPool("lantern", new PartGeo()
      .box(0.14, 0.18, 0.14, 0xffd27a, 0, -0.33, 0.04)
      .box(0.16, 0.03, 0.16, 0x2b241c, 0, -0.23, 0.04)
      .box(0.16, 0.03, 0.16, 0x2b241c, 0, -0.43, 0.04)
      .build(), true);

    // Wolves (separate pool geometry)
    this.addPool("wolfBody", new PartGeo()
      .add(new THREE.SphereGeometry(0.25, 10, 8), 0x8b7b6d, 0, 0.55, 0, 0, 0, 0, 0.85, 0.85, 1.9)
      .add(new THREE.SphereGeometry(0.19, 10, 8), 0x9b8c7d, 0, 0.72, 0.42, 0, 0, 0, 0.85, 0.95, 1.1)
      .box(0.13, 0.12, 0.24, 0x7b6d5f, 0, 0.68, 0.6)
      .coneHelper(0.06, 0.14, 0x4b4038, -0.09, 0.92, 0.38)
      .coneHelper(0.06, 0.14, 0x4b4038, 0.09, 0.92, 0.38)
      .cyl(0.035, 0.05, 0.38, 0x6b5e52, 0, 0.62, -0.52, -0.9, 0, 0, 6)
      .box(0.04, 0.03, 0.02, 0xffc857, -0.07, 0.75, 0.58)
      .box(0.04, 0.03, 0.02, 0xffc857, 0.07, 0.75, 0.58)
      .build());
    this.addPool("wolfLeg", new PartGeo().cyl(0.045, 0.032, 0.52, 0x7d7064, 0, -0.26, 0, 0, 0, 0, 6).build());
  }

  private push(key: string, m: THREE.Matrix4, colorHex: number): void {
    const p = this.pools.get(key);
    if (!p || p.count >= p.cap) return;
    const i = p.count++;
    p.mesh.setMatrixAt(i, m);
    p.mesh.setColorAt(i, _col.setHex(colorHex));
  }

  private partFrom(root: THREE.Matrix4, tx: number, ty: number, tz: number, rx: number, ry: number, rz: number): THREE.Matrix4 {
    _e.set(rx, ry, rz, "YXZ");
    _q.setFromEuler(_e);
    _v.set(tx, ty, tz);
    _s.set(1, 1, 1);
    _mA.compose(_v, _q, _s);
    return _mB.multiplyMatrices(root, _mA); // returns _mB! (consumed immediately in push)
  }

  render(entities: Entity[], activeWorld: number, crowdCap: number, viewDist: number, playerX: number, playerZ: number, senseMode: boolean, time: number, carriedEntity?: Entity | null): void {
    for (const p of this.pools.values()) p.count = 0;

    // Pre-sort priority: nearest within viewDist (iterate with stride — entities array compact)
    const viewSq = viewDist * viewDist;
    let drawn = 0;
    // First pass: guards, story, targets, wolves within range (always draw first)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        if (e.carriedByPlayer) continue;
        if (e.world !== activeWorld) continue;
        const dx = e.x - playerX, dz = e.z - playerZ;
        const d2 = dx * dx + dz * dz;
        if (d2 > viewSq) continue;
        const isPriority = e.kind !== "civilian";
        if ((pass === 0) !== isPriority) continue;
        if (pass === 1 && drawn >= crowdCap) continue;
        drawn++;
        if (e.kind === "wolf") { this.pushWolf(e); continue; }
        this.pushHumanoid(e, time);
        void senseMode;
      }
    }

    // Carried body over player's shoulder
    if (carriedEntity && !carriedEntity.carriedByPlayer) void carriedEntity;

    for (const p of this.pools.values()) {
      p.mesh.count = p.count;
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
  }

  private pushWolf(e: Entity): void {
    const ph = e.animTime;
    const moving = e.anim === "walk" || e.anim === "run" || e.anim === "sprint";
    const swing = moving ? Math.sin(ph) * 0.65 : 0;
    const pitch = e.state === "dead" ? 1.45 : (e.anim === "attack" ? -0.2 : 0);
    _e.set(pitch, e.yaw, 0, "YXZ");
    _q.setFromEuler(_e);
    _v.set(e.x, e.y + (e.state === "dead" ? 0.2 : 0), e.z);
    _s.set(1, 1, 1);
    _mRoot.compose(_v, _q, _s);
    this.push("wolfBody", _mRoot, 0xffffff);
    const lx = [-0.13, 0.13, -0.13, 0.13], lz = [0.32, 0.32, -0.32, -0.32];
    const swings = [swing, -swing, -swing, swing];
    for (let k = 0; k < 4; k++) {
      _e.set(swings[k], 0, 0);
      _q.setFromEuler(_e);
      _v.set(lx[k], 0.52, lz[k]);
      _s.set(1, 1, 1);
      _mA.compose(_v, _q, _s);
      _mB.multiplyMatrices(_mRoot, _mA);
      this.push("wolfLeg", _mB, 0xffffff);
    }
  }

  private childMat(slot: number, parent: THREE.Matrix4, tx: number, ty: number, tz: number, rx: number, ry: number, rz: number): THREE.Matrix4 {
    _e.set(rx, ry, rz, "YXZ");
    _q.setFromEuler(_e);
    _v.set(tx, ty, tz);
    _s.set(1, 1, 1);
    _mA.compose(_v, _q, _s);
    _scratchM[slot].multiplyMatrices(parent, _mA);
    return _scratchM[slot];
  }

  private pushHumanoid(e: Entity, globalTime: number): void {
    const p = _poseScratch;
    const atkT = e.attackCd > 0 ? Math.max(0, 1 - e.attackCd / 0.4) : 0.5;
    fillPose(e.anim, e.animTime, e.speedRatio, atkT, p);

    _e.set(p.rootPitch, e.yaw, p.rootRoll, "YXZ");
    _q.setFromEuler(_e);
    _v.set(e.x, e.y + 0.88 + p.rootYOffset + p.pelvisY, e.z);
    _s.set(1, 1, 1);
    _mRoot.compose(_v, _q, _s);
    const baseRoot = this.childMat(0, _mRoot, 0, 0, 0, 0, 0, 0);
    const mTorsoWorld = this.childMat(1, baseRoot, 0, 0, 0, p.torsoPitch, p.torsoYaw, p.torsoRoll);
    const mHeadWorld = this.childMat(2, mTorsoWorld, 0, 0.62, 0, p.headPitch, p.headYaw, 0);

    const a = e.archetype;
    let torsoKey = "torsoCoat", hatKey = "hairShort";
    let torsoColor = e.clothColor, legColor = e.accentColor;

    switch (a) {
      case "police": torsoKey = "torsoCoat"; hatKey = "hatPolice"; legColor = 0x1d273a; break;
      case "detective": torsoKey = "torsoCoat"; hatKey = "hatFedora"; break;
      case "detectiveElite": torsoKey = "torsoCoat"; hatKey = "hatFedora"; break;
      case "bruiser": torsoKey = "torsoCoat"; hatKey = "hairShort"; legColor = 0x332b26; break;
      case "sniGuard": torsoKey = "torsoArmor"; hatKey = "hatHelmet"; legColor = 0x8b3a2e; break;
      case "sniElite": torsoKey = "torsoArmor"; hatKey = "hatHelmet"; torsoColor = 0x6d1f2a; legColor = 0x4a141c; break;
      case "sniArcher": torsoKey = "torsoArmor"; hatKey = "hatBlindfold"; legColor = 0x5b2630; break;
      case "overseer": torsoKey = "torsoArmor"; hatKey = "hatOverseer"; torsoColor = 0x6e5234; legColor = 0x4b3622; break;
      case "priest": torsoKey = "torsoRobe"; hatKey = "hatCrownPriest"; legColor = torsoColor; break;
      case "noble": torsoKey = "torsoRobe"; hatKey = "hatMaskGold"; legColor = torsoColor; break;
      case "weaver": torsoKey = "torsoDress"; hatKey = "hatScarf"; legColor = 0x6f604d; break;
      case "maiden": torsoKey = "torsoMaiden"; hatKey = "hatDiademVeil"; torsoColor = 0xf4efe4; legColor = 0xf4efe4; break;
      case "civilianF": torsoKey = "torsoDress"; hatKey = "hairWavy"; break;
      case "assassinNpc": torsoKey = "torsoArmor"; hatKey = "hatBlindfold"; legColor = 0x1c1d28; break;
      default:
        if (a === "civilianM") hatKey = "hatFedora";
        break;
    }

    this.push(torsoKey, mTorsoWorld, torsoColor);
    this.push("headSkin", mHeadWorld, e.skinColor);
    this.push(hatKey, mHeadWorld, 0xffffff);

    const mUL = this.childMat(3, mTorsoWorld, -0.25, 0.52, 0, p.shLX, 0, p.shLZ);
    this.push("armU", mUL, torsoColor);
    const mFL = this.childMat(4, mUL, 0, -0.28, 0, p.elL, 0, 0);
    this.push("armL", mFL, torsoColor);

    const mUR = this.childMat(5, mTorsoWorld, 0.25, 0.52, 0, p.shRX, 0, p.shRZ);
    this.push("armU", mUR, torsoColor);
    const mFR = this.childMat(6, mUR, 0, -0.28, 0, p.elR, 0, 0);
    this.push("armL", mFR, torsoColor);

    if (e.kind === "guard" || e.kind === "elite" || e.kind === "target") {
      if (a === "sniGuard" || a === "sniElite") this.push("weaponSpear", mFR, 0xffffff);
      else if (a === "police" || a === "bruiser" || a === "overseer") this.push("weaponBaton", mFR, 0xffffff);
      else this.push("weaponBlade", mFR, 0xffffff);
      if (e.hasLantern) this.push("lantern", mFR, 0xffffff);
    } else if (e.kind === "archer") {
      this.push("crossbow", mFR, 0xffffff);
    }

    // Legs from un-bent root hip origin (restore pure root without pelvis double shift)
    const mTL = this.childMat(7, baseRoot, -0.11, 0, 0, p.hipL, 0, 0.03);
    this.push("legT", mTL, legColor);
    const mSL = this.childMat(8, mTL, 0, -0.42, 0, p.kneeL, 0, 0);
    this.push("legS", mSL, legColor);

    const mTR = this.childMat(9, baseRoot, 0.11, 0, 0, p.hipR, 0, -0.03);
    this.push("legT", mTR, legColor);
    const mSR = this.childMat(10, mTR, 0, -0.42, 0, p.kneeR, 0, 0);
    this.push("legS", mSR, legColor);

    void globalTime;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const p of this.pools.values()) {
      p.mesh.geometry.dispose();
      p.mesh.dispose();
    }
    this.mat.dispose();
    this.emissiveMat.dispose();
    this.pools.clear();
  }
}

const _poseScratch = makePose();



// ---------------------------------------------------------------------------
// Detailed Hero Rigs (Earth Iris & Zycron Blind Assassin)
// ---------------------------------------------------------------------------

interface HeroRigParts {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armUL: THREE.Group; armLL: THREE.Group;
  armUR: THREE.Group; armLR: THREE.Group;
  legL: THREE.Group; shinL: THREE.Group;
  legR: THREE.Group; shinR: THREE.Group;
  blade: THREE.Group;
  cape: THREE.Object3D;
}

const _heroMatte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.05 });
const _heroMetal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85 });

function mergeDirectMeshesByMaterialClass(group: THREE.Group, exclude: Set<THREE.Object3D>): void {
  const direct = group.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !exclude.has(c));
  if (direct.length < 2) return;
  const matteGeos: THREE.BufferGeometry[] = [];
  const metalGeos: THREE.BufferGeometry[] = [];
  for (const m of direct) {
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    const mat = m.material as THREE.MeshStandardMaterial;
    const col = mat.color ? mat.color.clone() : new THREE.Color(0xffffff);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (mat.metalness >= 0.45) metalGeos.push(g); else matteGeos.push(g);
  }
  for (const m of direct) { group.remove(m); m.geometry.dispose(); }
  for (const [arr, mat] of [[matteGeos, _heroMatte], [metalGeos, _heroMetal]] as [THREE.BufferGeometry[], THREE.Material][]) {
    if (!arr.length) continue;
    const merged = mergeGeometries(arr, false);
    for (const g of arr) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mm = new THREE.Mesh(merged, mat);
    mm.castShadow = true; mm.receiveShadow = true;
    group.add(mm);
  }
}

/** Merge descendant meshes under root (excluding subtrees in excludeRoots) grouped by shared material reference. */
function compactMeshesRelative(root: THREE.Object3D, excludeRoots: Set<THREE.Object3D>): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D) => {
    if (o !== root && excludeRoots.has(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      const rel = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
      g.applyMatrix4(rel);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      const arr = byMat.get(mesh.material as THREE.Material) || [];
      arr.push(g);
      byMat.set(mesh.material as THREE.Material, arr);
      toRemove.push(mesh);
    }
    for (const c of [...o.children]) visit(c);
  };
  visit(root);
  for (const m of toRemove) m.parent?.remove(m);
  for (const [mat, arr] of byMat) {
    const merged = arr.length === 1 ? arr[0] : mergeGeometries(arr, false);
    if (arr.length > 1) for (const g of arr) g.dispose();
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, mat);
    mm.castShadow = true; mm.receiveShadow = true;
    root.add(mm);
  }
}

export class HeroRig {
  readonly group = new THREE.Group();
  readonly earth: HeroRigParts;
  readonly zycron: HeroRigParts;
  private skinMat: THREE.MeshStandardMaterial;
  private hairAuburn: THREE.MeshStandardMaterial;
  private hairDark: THREE.MeshStandardMaterial;
  private coatGreen: THREE.MeshStandardMaterial;
  private burgundy: THREE.MeshStandardMaterial;
  private assassinCloth: THREE.MeshStandardMaterial;
  private leather: THREE.MeshStandardMaterial;
  private bronze: THREE.MeshStandardMaterial;
  private steel: THREE.MeshStandardMaterial;
  private darkCloth: THREE.MeshStandardMaterial;
  private capeMat: THREE.Material;

  constructor(scene: THREE.Scene, capeMat: THREE.Material) {
    this.capeMat = capeMat;
    this.skinMat = new THREE.MeshStandardMaterial({ color: 0xe7bfa4, roughness: 0.62 });
    this.hairAuburn = new THREE.MeshStandardMaterial({ color: 0x5a2b18, roughness: 0.72 });
    this.hairDark = new THREE.MeshStandardMaterial({ color: 0x1d161b, roughness: 0.7 });
    this.coatGreen = new THREE.MeshStandardMaterial({ color: 0x1f3f35, roughness: 0.85 });
    this.burgundy = new THREE.MeshStandardMaterial({ color: 0x6e1d2b, roughness: 0.8 });
    this.assassinCloth = new THREE.MeshStandardMaterial({ color: 0x1d2638, roughness: 0.82 });
    this.leather = new THREE.MeshStandardMaterial({ color: 0x3d281c, roughness: 0.62, metalness: 0.08 });
    this.bronze = new THREE.MeshStandardMaterial({ color: 0xc59446, roughness: 0.3, metalness: 0.85 });
    this.steel = new THREE.MeshStandardMaterial({ color: 0xd4dce6, roughness: 0.22, metalness: 0.92 });
    this.darkCloth = new THREE.MeshStandardMaterial({ color: 0x0d0d12, roughness: 0.9 });

    this.earth = this.buildBody("earth");
    this.zycron = this.buildBody("zycron");
    this.group.add(this.earth.root, this.zycron.root);
    scene.add(this.group);
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private buildBody(kind: "earth" | "zycron"): HeroRigParts {
    const isEarth = kind === "earth";
    const root = new THREE.Group();
    const torso = new THREE.Group();
    torso.position.set(0, 0.9, 0);
    root.add(torso);

    const mainMat = isEarth ? this.coatGreen : this.assassinCloth;
    // Torso with tailored coat / tunic armor, lapels, belt, brass buckles
    this.mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.56, 14), mainMat, torso, 0, 0.3, 0);
    this.mesh(new THREE.CylinderGeometry(0.22, 0.29, 0.32, 14), mainMat, torso, 0, -0.05, 0); // coat skirt
    // Lapels & collar
    this.mesh(new THREE.BoxGeometry(0.07, 0.32, 0.025), isEarth ? this.burgundy : this.leather, torso, -0.075, 0.4, 0.19, 0, 0, -0.26);
    this.mesh(new THREE.BoxGeometry(0.07, 0.32, 0.025), isEarth ? this.burgundy : this.leather, torso, 0.075, 0.4, 0.19, 0, 0, 0.26);
    // Belt & buckle & pouches
    this.mesh(new THREE.CylinderGeometry(0.232, 0.232, 0.055, 14), this.leather, torso, 0, 0.11, 0);
    this.mesh(new THREE.BoxGeometry(0.08, 0.07, 0.03), this.bronze, torso, 0, 0.11, 0.235);
    this.mesh(new THREE.BoxGeometry(0.1, 0.13, 0.08), this.leather, torso, -0.21, 0.06, 0.08);
    this.mesh(new THREE.BoxGeometry(0.09, 0.12, 0.07), this.leather, torso, 0.22, 0.05, 0.06);

    if (isEarth) {
      // Scarf & cross-body satchel strap & camera bag on hip
      this.mesh(new THREE.TorusGeometry(0.15, 0.045, 8, 18), this.burgundy, torso, 0, 0.58, 0, Math.PI / 2);
      this.mesh(new THREE.BoxGeometry(0.06, 0.25, 0.04), this.burgundy, torso, 0.08, 0.44, 0.2, 0, 0, 0.18);
      this.mesh(new THREE.BoxGeometry(0.07, 0.68, 0.03), this.leather, torso, 0, 0.3, 0.205, 0, 0, -0.55);
      this.mesh(new THREE.BoxGeometry(0.18, 0.21, 0.14), this.leather, torso, -0.27, -0.04, 0.04);
      this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), this.bronze, torso, -0.27, 0.0, 0.13, Math.PI / 2); // camera lens in bag top
      // Tailored trench-coat back details: shoulder yoke, belt strap with back buckle, center vent seam
      this.mesh(new THREE.BoxGeometry(0.36, 0.035, 0.025), this.burgundy, torso, 0, 0.47, -0.192);
      this.mesh(new THREE.BoxGeometry(0.42, 0.055, 0.03), this.leather, torso, 0, 0.11, -0.224);
      this.mesh(new THREE.BoxGeometry(0.055, 0.06, 0.035), this.bronze, torso, 0, 0.11, -0.232);
      this.mesh(new THREE.BoxGeometry(0.018, 0.26, 0.02), this.leather, torso, 0, -0.07, -0.268);
    } else {
      // Armored chest plate & carpet-pattern shoulder mantle & copper rings
      this.mesh(new THREE.CylinderGeometry(0.205, 0.23, 0.34, 12), this.leather, torso, 0, 0.4, 0);
      this.mesh(new THREE.BoxGeometry(0.52, 0.08, 0.32), this.leather, torso, 0, 0.56, 0);
      for (let i = -2; i <= 2; i++) this.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), this.bronze, torso, i * 0.07, 0.5, 0.17);
    }

    // Head
    const head = new THREE.Group();
    head.position.set(0, 0.62, 0);
    torso.add(head);
    this.mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), this.skinMat, head, 0, 0.03, 0);
    this.mesh(new THREE.SphereGeometry(0.125, 18, 14), this.skinMat, head, 0, 0.16, 0).scale.set(0.93, 1.1, 1.0);
    this.mesh(new THREE.ConeGeometry(0.022, 0.06, 6), this.skinMat, head, 0, 0.15, 0.128, Math.PI / 2);
    if (isEarth) {
      // Wavy auburn 1930s bob + side rolls + small hat optional hair clip
      this.mesh(new THREE.SphereGeometry(0.134, 16, 12), this.hairAuburn, head, 0, 0.19, -0.025).scale.set(1.02, 1.02, 1.05);
      this.mesh(new THREE.SphereGeometry(0.075, 12, 10), this.hairAuburn, head, -0.105, 0.1, 0.01).scale.set(0.85, 1.5, 1.1);
      this.mesh(new THREE.SphereGeometry(0.075, 12, 10), this.hairAuburn, head, 0.105, 0.1, 0.01).scale.set(0.85, 1.5, 1.1);
      // Subtle eyes/brows (dark spheres slightly proud of skin)
      this.mesh(new THREE.SphereGeometry(0.014, 8, 6), this.darkCloth, head, -0.045, 0.17, 0.112);
      this.mesh(new THREE.SphereGeometry(0.014, 8, 6), this.darkCloth, head, 0.045, 0.17, 0.112);
    } else {
      // Black blindfold band + dark braided hair + copper braid rings + cowl collar
      this.mesh(new THREE.SphereGeometry(0.135, 16, 12), this.hairDark, head, 0, 0.19, -0.03);
      this.mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.052, 18), this.darkCloth, head, 0, 0.175, 0);
      this.mesh(new THREE.BoxGeometry(0.035, 0.03, 0.02), this.bronze, head, 0, 0.175, -0.135);
      this.mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), this.hairDark, head, -0.09, 0.0, -0.11, 0.18);
      this.mesh(new THREE.BoxGeometry(0.07, 0.38, 0.07), this.hairDark, head, 0.09, -0.02, -0.11, -0.14);
      this.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 10), this.bronze, head, -0.09, -0.12, -0.09, Math.PI / 2);
      this.mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 16), this.assassinCloth, head, 0, -0.02, 0, Math.PI / 2);
    }

    // Carpet cloak (special wind material) hanging from shoulders behind
    const capeGeo = new THREE.PlaneGeometry(0.72, 1.22, 10, 12);
    // Drape naturally around upper back with cylindrical wrap, pleat ripples and curved hem
    const posAttr = capeGeo.attributes.position;
    const uvAttr = capeGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const t = (0.61 - y) / 1.22; // 0 at top to 1 at bottom
      const x0 = posAttr.getX(i) * (0.92 + t * 0.55);
      const curveBack = Math.pow(Math.abs(x0) / 0.42, 1.7) * 0.11;
      const pleat = Math.sin(x0 * 34) * 0.014 * t;
      const z = -0.04 - curveBack - t * 0.08 + pleat;
      const hemCurve = t > 0.85 ? Math.pow(Math.abs(x0) / 0.4, 2) * 0.07 : 0;
      posAttr.setXYZ(i, x0, y - 0.61 + hemCurve, z);
      uvAttr.setXY(i, uvAttr.getX(i), Math.min(1, Math.max(0, 1 - t)));
    }
    capeGeo.computeVertexNormals();
    const cape = new THREE.Mesh(capeGeo, isEarth ? mainMat : this.capeMat);
    cape.position.set(0, 0.57, -0.185);
    cape.castShadow = true;
    torso.add(cape);

    // Arms (upper + forearm + hand + weapon)
    const mkArm = (side: -1 | 1) => {
      const armU = new THREE.Group();
      armU.position.set(side * 0.25, 0.53, 0);
      torso.add(armU);
      this.mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.28, 10), mainMat, armU, 0, -0.14, 0);
      this.mesh(new THREE.SphereGeometry(0.064, 10, 8), mainMat, armU, 0, 0, 0);
      const armL = new THREE.Group();
      armL.position.set(0, -0.28, 0);
      armU.add(armL);
      this.mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 10), isEarth ? mainMat : this.leather, armL, 0, -0.12, 0);
      this.mesh(new THREE.SphereGeometry(0.045, 10, 8), this.skinMat, armL, 0, -0.26, 0);
      return { armU, armL };
    };
    const L = mkArm(-1), R = mkArm(1);

    // Pop-out hidden wrist blade on right forearm
    const blade = new THREE.Group();
    blade.position.set(0, -0.24, 0.03);
    R.armL.add(blade);
    this.mesh(new THREE.BoxGeometry(0.035, 0.05, 0.16), this.bronze, blade, 0, 0, 0.04);
    this.mesh(new THREE.ConeGeometry(0.024, 0.5, 4), this.steel, blade, 0, 0.005, 0.33, Math.PI / 2, 0, Math.PI / 4);
    // Add a second main-hand blade group (sheathed at hip when idle, drawn in hand during attacks — simply scale wrist blade & hip blade)
    blade.scale.setScalar(0.01);

    // Legs
    const mkLeg = (side: -1 | 1) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.11, 0.9, 0);
      root.add(leg);
      const trouserMat = isEarth ? this.burgundy : this.darkCloth;
      this.mesh(new THREE.CylinderGeometry(0.082, 0.064, 0.42, 10), trouserMat, leg, 0, -0.21, 0);
      const shin = new THREE.Group();
      shin.position.set(0, -0.42, 0);
      leg.add(shin);
      this.mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.36, 10), this.leather, shin, 0, -0.18, 0);
      this.mesh(new THREE.BoxGeometry(0.12, 0.095, 0.24), this.leather, shin, 0, -0.4, 0.05);
      return { leg, shin };
    };
    const legL = mkLeg(-1), legR = mkLeg(1);

    const parts: HeroRigParts = { root, torso, head, armUL: L.armU, armLL: L.armL, armUR: R.armU, armLR: R.armL, legL: legL.leg, shinL: legL.shin, legR: legR.leg, shinR: legR.shin, blade, cape };
    // Merge static direct mesh children of each moving limb group into <=2 meshes (matte & metallic) for low draw calls
    for (const grp of [parts.torso, parts.head, parts.armUL, parts.armLL, parts.armUR, parts.armLR, parts.legL, parts.shinL, parts.legR, parts.shinR]) {
      mergeDirectMeshesByMaterialClass(grp, new Set([cape]));
    }
    return parts;
  }

  updatePose(world: number, x: number, y: number, z: number, yaw: number, anim: string, time: number, speedRatio: number, attackT: number, bladeOut: number, capeBillow: number, visible = true): void {
    this.group.visible = visible;
    if (!visible) return;
    this.earth.root.visible = world === 0;
    this.zycron.root.visible = world === 1;

    const p = _poseScratch;
    fillPose(anim, time, speedRatio, attackT, p);
    const parts = world === 0 ? this.earth : this.zycron;
    const r = parts.root;
    r.position.set(x, y + p.rootYOffset, z);
    r.rotation.set(p.rootPitch, yaw, p.rootRoll, "YXZ");

    parts.torso.position.set(0, 0.9 + p.pelvisY, 0);
    parts.torso.rotation.set(p.torsoPitch, p.torsoYaw, p.torsoRoll);
    parts.head.rotation.set(p.headPitch, p.headYaw, 0);
    parts.armUL.rotation.set(p.shLX, 0, p.shLZ);
    parts.armLL.rotation.set(p.elL, 0, 0);
    parts.armUR.rotation.set(p.shRX, 0, p.shRZ);
    parts.armLR.rotation.set(p.elR, 0, 0);
    parts.legL.position.set(-0.11, 0.9 + p.pelvisY, 0);
    parts.legR.position.set(0.11, 0.9 + p.pelvisY, 0);
    parts.legL.rotation.set(p.hipL, 0, 0.03);
    parts.shinL.rotation.set(p.kneeL, 0, 0);
    parts.legR.rotation.set(p.hipR, 0, -0.03);
    parts.shinR.rotation.set(p.kneeR, 0, 0);

    // Legs relative to ground: if pelvis drops, feet stay near ground by bending knees — handled by fillPose
    parts.blade.scale.setScalar(Math.max(0.01, bladeOut));
    // Cape billows with speed and leans out on glide/climb
    parts.cape.rotation.x = Math.min(1.15, capeBillow) - 0.04;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of [this.skinMat, this.hairAuburn, this.hairDark, this.coatGreen, this.burgundy, this.assassinCloth, this.leather, this.bronze, this.steel, this.darkCloth]) m.dispose();
  }
}

// ---------------------------------------------------------------------------
// Dynamic Pickup & Landmark Visual Pool (real 3D buttons, pages, chests, typewriters)
// ---------------------------------------------------------------------------

export function makeButtonGeometry(): THREE.BufferGeometry {
  // Lathe-turned classic four-hole button with rounded rim & recessed face
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -0.07),
    new THREE.Vector2(0.33, -0.07),
    new THREE.Vector2(0.42, -0.03),
    new THREE.Vector2(0.44, 0.03),
    new THREE.Vector2(0.39, 0.07),
    new THREE.Vector2(0.31, 0.06),
    new THREE.Vector2(0.29, 0.035),
    new THREE.Vector2(0.12, 0.035),
    new THREE.Vector2(0.11, 0.03),
    new THREE.Vector2(0, 0.03),
  ];
  const g = new THREE.LatheGeometry(pts, 24);
  return g;
}

interface PooledVisual {
  group: THREE.Group;
  kind: string;
  used: boolean;
  lid?: THREE.Object3D;
  spinner: THREE.Object3D;
}

export class PickupVisuals {
  private scene: THREE.Scene;
  private pool: PooledVisual[] = [];
  private geoButton = makeButtonGeometry();
  private matButton = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.25, metalness: 0.35, emissive: 0x332408, emissiveIntensity: 0.3 });
  private matButtonGold = new THREE.MeshStandardMaterial({ color: 0xd8a744, roughness: 0.25, metalness: 0.85, emissive: 0x4a3208, emissiveIntensity: 0.45 });
  private matPaper = new THREE.MeshStandardMaterial({ color: 0xe2d4b4, roughness: 0.85, emissive: 0x4a3b18, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  private matNewsprint = new THREE.MeshStandardMaterial({ color: 0xcfc2a5, roughness: 0.92, side: THREE.DoubleSide });
  private matInk = new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.9 });
  private matLeather = new THREE.MeshStandardMaterial({ color: 0x6e4728, roughness: 0.78 });
  private matWood = new THREE.MeshStandardMaterial({ color: 0x5a3c24, roughness: 0.8 });
  private matDarkWood = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.78 });
  private matIron = new THREE.MeshStandardMaterial({ color: 0x333944, roughness: 0.42, metalness: 0.75 });
  private matGold = new THREE.MeshStandardMaterial({ color: 0xe6b94c, roughness: 0.26, metalness: 0.88, emissive: 0x3a2606, emissiveIntensity: 0.4 });
  private matBeaconGold = new THREE.MeshBasicMaterial({ color: 0xffd56a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  private matBeaconRed = new THREE.MeshBasicMaterial({ color: 0xe44848, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  private matHaloGold = new THREE.MeshBasicMaterial({ color: 0xffcc55, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private createVisual(kind: string): PooledVisual {
    const group = new THREE.Group();
    const spinner = new THREE.Group();
    group.add(spinner);
    let lid: THREE.Object3D | undefined;

    if (kind === "buttonSpecimen") {
      const holder = new THREE.Group();
      holder.rotation.x = 0.28;
      const btn = new THREE.Mesh(this.geoButton, this.matButtonGold);
      btn.scale.setScalar(0.85);
      btn.castShadow = true;
      holder.add(btn);
      for (const [hx, hz] of [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]]) {
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), this.matDarkWood);
        h.position.set(hx, 0.056, hz);
        holder.add(h);
      }
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.52, 28), this.matHaloGold);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.32;
      group.add(halo);
      spinner.add(holder);
    } else if (kind === "coinPouch") {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), this.matLeather);
      bag.scale.set(1, 1.15, 0.88);
      spinner.add(bag);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.12, 10), this.matLeather);
      neck.position.y = 0.25;
      spinner.add(neck);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), this.matGold);
      tie.rotation.x = Math.PI / 2;
      tie.position.y = 0.22;
      spinner.add(tie);
      for (let c = 0; c < 4; c++) {
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.022, 12), this.matGold);
        coin.position.set(Math.cos(c * 1.8) * 0.28, -0.24 + (c % 2) * 0.024, Math.sin(c * 1.8) * 0.24);
        group.add(coin);
      }
      const phalo = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.43, 24), this.matHaloGold);
      phalo.rotation.x = -Math.PI / 2;
      phalo.position.y = -0.28;
      group.add(phalo);
      spinner.position.y = 0.48;
    } else if (kind === "page" || kind === "missionItem") {
      // Layered manuscript pages with glowing edge & seal
      for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.84), this.matPaper);
        p.position.set((i % 2) * 0.03, i * 0.03, i * 0.02);
        p.rotation.y = (i - 1.5) * 0.12;
        spinner.add(p);
      }
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xa3222a, roughness: 0.4 }));
      wax.position.set(0, 0.13, 0.18);
      spinner.add(wax);
      spinner.position.y = 0.4;
    } else if (kind === "clipping") {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.1, 8), this.matDarkWood);
      post.position.set(0, 0.55, -0.06);
      post.castShadow = true;
      group.add(post);
      const boardG = new THREE.Group();
      boardG.position.set(0, 1.32, 0);
      boardG.rotation.x = -0.12;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.92, 0.045), this.matDarkWood);
      boardG.add(frame);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.8, 0.02), this.matNewsprint);
      paper.position.z = 0.028;
      boardG.add(paper);
      for (let k = 0; k < 6; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(k === 0 ? 0.5 : 0.44, k === 0 ? 0.055 : 0.028, 0.01), this.matInk);
        bar.position.set(0, 0.26 - k * 0.1, 0.042);
        boardG.add(bar);
      }
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), this.matButtonGold);
      pin.position.set(0, 0.37, 0.05);
      boardG.add(pin);
      group.add(boardG);
      spinner.position.y = 0.5;
    } else if (kind === "chest") {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.72), this.matWood);
      base.position.y = 0.3; base.castShadow = true;
      group.add(base);
      for (const bx of [-0.45, 0.45]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.75), this.matIron);
        band.position.set(bx, 0.3, 0);
        group.add(band);
      }
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.6, -0.36);
      const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.2, 0.76), this.matDarkWood);
      lidMesh.position.set(0, 0.1, 0.36);
      lidPivot.add(lidMesh);
      group.add(lidPivot);
      lid = lidPivot;
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), this.matGold);
      lock.position.set(0, 0.55, 0.38);
      group.add(lock);
      spinner.position.y = 1.2;
      // golden glint above chest
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), this.matBeaconGold);
      spinner.add(gem);
    } else if (kind === "cage") {
      // Cage door visual shown while locked (opened cages get lid rotated open via state in game)
      const door = new THREE.Group();
      for (let i = -3; i <= 3; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), this.matIron);
        bar.position.set(i * 0.32, 1.1, 0);
        door.add(bar);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), this.matIron);
      top.position.y = 2.2; door.add(top);
      group.add(door);
      lid = door; // game slides/rotates door open by userData.open
    } else if (kind === "shop") {
      // Hanging merchant sign: brass-rimmed board with a big mother-of-pearl button emblem
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 0.08), this.matDarkWood);
      spinner.add(board);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.03, 0.05), this.matGold);
      rim.position.z = -0.02;
      spinner.add(rim);
      const btn = new THREE.Mesh(this.geoButton, this.matButton);
      btn.scale.setScalar(1.25);
      btn.position.set(0, 0, 0.06);
      spinner.add(btn);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 32), this.matHaloGold);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.85;
      group.add(halo);
      spinner.position.y = 1.95;
    } else {
      // Subtle ground halo ring only (no tall opaque-looking cylinder)
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.8, 32), kind === "bell" ? this.matBeaconRed : this.matHaloGold);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.1;
      group.add(ring);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), this.matGold);
      gem.position.y = 1.3;
      spinner.add(gem);
      spinner.position.y = 1.3;
    }

    const excl = new Set<THREE.Object3D>([spinner]);
    if (lid) excl.add(lid);
    compactMeshesRelative(group, excl);
    compactMeshesRelative(spinner, new Set());
    group.visible = false;
    this.scene.add(group);
    const v: PooledVisual = { group, kind, used: false, lid, spinner };
    this.pool.push(v);
    return v;
  }

  update(spots: InteractableSpot[], activeWorld: number, px: number, pz: number, playerY: number, time: number, isCompleted: (s: InteractableSpot) => boolean, highlightOnly?: (s: InteractableSpot) => boolean): void {
    for (const v of this.pool) v.used = false;
    // Pick up to 30 nearest visible spots within 72m
    const candidates: { s: InteractableSpot; d2: number }[] = [];
    for (const s of spots) {
      if (s.world !== activeWorld) continue;
      if (isCompleted(s) && s.kind !== "chest") continue; // chests remain as open boxes
      const dx = s.x - px, dz = s.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 > 72 * 72) continue;
      if (Math.abs(s.y - playerY) > 55) continue;
      candidates.push({ s, d2 });
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    const limit = Math.min(30, candidates.length);
    for (let i = 0; i < limit; i++) {
      const s = candidates[i].s;
      // Skip permanent 3D mesh kinds (they are already built in world geometry)
      if (s.kind === "viewpoint" || s.kind === "typewriter" || s.kind === "loomShrine" || s.kind === "cage" || s.kind === "bell") continue;

      let v = this.pool.find((it) => !it.used && it.kind === s.kind);
      if (!v && this.pool.length < 80) v = this.createVisual(s.kind);
      if (!v) continue;
      v.used = true;
      v.group.visible = true;
      v.group.position.set(s.x, s.y, s.z);
      const done = isCompleted(s);
      if (done) v.group.scale.setScalar(0.92);
      else v.group.scale.setScalar(1);

      if (s.kind === "page" || s.kind === "buttonSpecimen" || s.kind === "coinPouch" || s.kind === "missionItem") {
        v.spinner.rotation.y = time * 1.4 + s.x;
        v.spinner.position.y = (s.kind === "page" || s.kind === "missionItem" ? 0.85 : 0.5) + Math.sin(time * 2.5 + s.x) * 0.15;
      } else if (s.kind === "shop") {
        v.spinner.rotation.y = Math.sin(time * 0.9 + s.x) * 0.35 + Math.PI * 0.25;
      } else if (s.kind === "chest") {
        v.spinner.position.y = 1.25 + Math.sin(time * 3) * 0.12;
        v.spinner.rotation.y = time * 2;
        if (v.lid) v.lid.rotation.x = done ? -1.6 : 0;
      }
    }
    for (const v of this.pool) if (!v.used) v.group.visible = false;
  }

  dispose(): void {
    for (const v of this.pool) {
      v.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      this.scene.remove(v.group);
    }
    this.pool = [];
    this.geoButton.dispose();
  }
}
