import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * GeoBatch collects static geometry into (56m city cell, materialKey) buckets
 * and merges them into meshes so draw calls stay low while frustum culling still works.
 * Every vertex carries a color (tint * baked AO) and world-scaled UVs.
 */
const NON_SHADOW_MATS = new Set(["windowGlow", "windowDark", "glass", "lampGlow", "cloth", "clothPlain", "carpet0", "carpet1", "carpet2", "carpet3", "waterEarth", "waterZycron", "flame", "ghostFlame"]);

export class GeoBatch {
  private buckets = new Map<string, THREE.BufferGeometry[]>();
  private chunkSize: number;

  constructor(chunkSize = 56) {
    this.chunkSize = chunkSize;
  }

  add(matKey: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0, color = 0xffffff, pitch = 0, roll = 0, aoBottom = 0.72): void {
    // Ensure non-indexed with position, normal, uv
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    // Strip any attributes except position, normal, uv
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const pos = g.attributes.position;
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    }

    // Apply local scale via matrix if geo was created unit-sized — caller supplies sized geo directly.
    const m = new THREE.Matrix4();
    const e = new THREE.Euler(pitch, yaw, roll, "YXZ");
    m.makeRotationFromEuler(e);
    m.setPosition(x, y, z);
    g.applyMatrix4(m);

    const pos = g.attributes.position as THREE.BufferAttribute;
    const nrm = g.attributes.normal as THREE.BufferAttribute;
    const col = new THREE.Color(color);
    const colors = new Float32Array(pos.count * 3);
    // approximate local bbox for vertical AO
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const yy = pos.getY(i);
      if (yy < minY) minY = yy;
      if (yy > maxY) maxY = yy;
    }
    const span = Math.max(0.5, maxY - minY);
    for (let i = 0; i < pos.count; i++) {
      const yy = pos.getY(i);
      const t = Math.max(0, Math.min(1, (yy - minY) / span));
      // ambient occlusion strongest near ground and facing slightly down
      const downFacing = nrm.getY(i) < -0.4 ? 0.84 : 1;
      const ao = (aoBottom + (1 - aoBottom) * Math.sqrt(t)) * downFacing;
      colors[i * 3] = col.r * ao;
      colors[i * 3 + 1] = col.g * ao;
      colors[i * 3 + 2] = col.b * ao;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const cx = Math.floor(x / this.chunkSize), cz = Math.floor(z / this.chunkSize);
    const key = `${cx},${cz}|${matKey}`;
    let arr = this.buckets.get(key);
    if (!arr) { arr = []; this.buckets.set(key, arr); }
    arr.push(g);
  }

  /**
   * Box with true-world-scale UVs (no stretched bricks). (x,y,z) is center of box.
   */
  box(matKey: string, x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff, yaw = 0, tileScale = 3.0, aoBottom = 0.72): void {
    const g = new THREE.BoxGeometry(w, h, d);
    applyBoxUVs(g, w, h, d, tileScale);
    this.add(matKey, g, x, y, z, yaw, color, 0, 0, aoBottom);
  }

  /** Box specified by bottom y. */
  boxB(matKey: string, x: number, yBottom: number, z: number, w: number, h: number, d: number, color = 0xffffff, yaw = 0, tileScale = 3.0, aoBottom = 0.72): void {
    this.box(matKey, x, yBottom + h * 0.5, z, w, h, d, color, yaw, tileScale, aoBottom);
  }

  cyl(matKey: string, x: number, yBottom: number, z: number, rTop: number, rBot: number, h: number, color = 0xffffff, segs = 12, yaw = 0, pitch = 0, roll = 0, tileScale = 3.0): void {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, false);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const circ = Math.PI * (rTop + rBot);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ / tileScale, uv.getY(i) * h / tileScale);
    this.add(matKey, g, x, yBottom + h * 0.5, z, yaw, color, pitch, roll);
  }

  sphere(matKey: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, color = 0xffffff, segs = 10): void {
    const g = new THREE.SphereGeometry(1, segs, Math.max(6, segs - 2));
    g.scale(rx, ry, rz);
    this.add(matKey, g, x, y, z, 0, color);
  }

  cone(matKey: string, x: number, yBottom: number, z: number, r: number, h: number, color = 0xffffff, segs = 10, yaw = 0): void {
    const g = new THREE.ConeGeometry(r, h, segs, 1, false);
    this.add(matKey, g, x, yBottom + h * 0.5, z, yaw, color);
  }

  /** Gable roof prism: ridge runs along local Z by default; yaw rotates around Y. Base at yBottom. */
  gableRoof(matKey: string, x: number, yBottom: number, z: number, w: number, h: number, d: number, color = 0xffffff, yaw = 0, overhang = 0.55): void {
    const hw = w * 0.5 + overhang, hd = d * 0.5 + overhang;
    // Cross-section in (x, y): (-hw,0) -> (0,h) -> (hw,0)
    const positions: number[] = [];
    const uvs: number[] = [];
    const pushTri = (a: number[], b: number[], c: number[], uA: number[], uB: number[], uC: number[]) => {
      positions.push(...a, ...b, ...c);
      uvs.push(...uA, ...uB, ...uC);
    };
    const slopeLen = Math.hypot(hw, h);
    // Left slope (faces -X, +Y)
    pushTri([-hw, 0, -hd], [-hw, 0, hd], [0, h, hd], [0, 0], [d * 2 / 3, 0], [slopeLen / 2, 0]);
    pushTri([-hw, 0, -hd], [0, h, hd], [0, h, -hd], [0, 0], [slopeLen / 2, 0], [slopeLen / 2, 0]);
    // Right slope
    pushTri([hw, 0, hd], [hw, 0, -hd], [0, h, -hd], [0, 0], [d / 3, 0], [slopeLen / 2, 0]);
    pushTri([hw, 0, hd], [0, h, -hd], [0, h, hd], [0, 0], [slopeLen / 2, 0], [slopeLen / 2, 0]);
    // Gable end triangles (front +Z and back -Z)
    pushTri([-hw, 0, hd], [hw, 0, hd], [0, h, hd], [0, 0], [w / 3, 0], [w / 6, h / 3]);
    pushTri([hw, 0, -hd], [-hw, 0, -hd], [0, h, -hd], [0, 0], [w / 3, 0], [w / 6, h / 3]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    this.add(matKey, g, x, yBottom, z, yaw, color, 0, 0, 0.9);
  }

  /** Mansard roof: steep lower skirt (h1) + shallow top hip/frustum (h2). */
  mansardRoof(matKey: string, x: number, yBottom: number, z: number, w: number, h: number, d: number, color = 0xffffff, yaw = 0): void {
    const lowerH = h * 0.7;
    const inset = Math.min(w, d) * 0.16;
    const topW = w - inset * 2, topD = d - inset * 2;
    // Build frustum via 4-sided cylinder (diamond rotated pi/4) — scale so square corners align!
    const frustum = new THREE.CylinderGeometry(1, 1, lowerH, 4, 1, false);
    frustum.rotateY(Math.PI / 4);
    // Top square half-side topW/2 vs bottom half-side w/2: cylinder radius for half-side s is s*sqrt(2)
    // Can't scale top and bottom differently via scale, so make custom frustum manually:
    frustum.dispose();
    const hw = w * 0.5 + 0.4, hd = d * 0.5 + 0.4;
    const thw = topW * 0.5, thd = topD * 0.5;
    const b = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const t = [[-thw, -thd], [thw, -thd], [thw, thd], [-thw, thd]];
    const pos: number[] = [], uv: number[] = [];
    const quad = (a: number[], bb: number[], c: number[], dd: number[], us: number[]) => {
      pos.push(...a, ...bb, ...c, ...a, ...c, ...dd);
      uv.push(us[0], us[1], us[2], us[3], us[4], us[5], us[0], us[1], us[4], us[5], us[6], us[7]);
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const len = Math.hypot(b[j][0] - b[i][0], b[j][1] - b[i][1]);
      quad([b[i][0], 0, b[i][1]], [b[j][0], 0, b[j][1]], [t[j][0], lowerH, t[j][1]], [t[i][0], lowerH, t[i][1]], [0, 0, len / 2.5, 0, len / 2.5, lowerH / 2.5, 0, lowerH / 2.5]);
    }
    const g1 = new THREE.BufferGeometry();
    g1.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g1.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g1.computeVertexNormals();
    this.add(matKey, g1, x, yBottom, z, yaw, color, 0, 0, 0.92);
    // Upper hip cap
    this.hipRoof(matKey, x, yBottom + lowerH, z, topW, h - lowerH, topD, color, yaw, 0.15);
  }

  /** Hipped pyramid/frustum roof with rectangular base (4-sided sloped to small top square). */
  hipRoof(matKey: string, x: number, yBottom: number, z: number, w: number, h: number, d: number, color = 0xffffff, yaw = 0, overhang = 0.4): void {
    const hw = w * 0.5 + overhang, hd = d * 0.5 + overhang;
    const th = Math.min(hw, hd) * 0.22;
    const b = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const t = [[-th, -th], [th, -th], [th, th], [-th, th]];
    const pos: number[] = [], uv: number[] = [];
    const quad = (a: number[], bb: number[], c: number[], dd: number[]) => {
      pos.push(...a, ...bb, ...c, ...a, ...c, ...dd);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad([b[i][0], 0, b[i][1]], [b[j][0], 0, b[j][1]], [t[j][0], h, t[j][1]], [t[i][0], h, t[i][1]]);
    }
    pos.push(t[0][0], h, t[0][1], t[2][0], h, t[2][1], t[1][0], h, t[1][1], t[0][0], h, t[0][1], t[3][0], h, t[3][1], t[2][0], h, t[2][1]);
    uv.push(0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    this.add(matKey, g, x, yBottom, z, yaw, color, 0, 0, 0.92);
  }

  /** Extruded 2D profile in (x, y) extruded along local Z from -d/2 to d/2 (for sawtooth factory roofs). */
  extrudeProfile(matKey: string, profile: [number, number][], x: number, yBottom: number, z: number, depth: number, color = 0xffffff, yaw = 0): void {
    const shape = new THREE.Shape();
    shape.moveTo(profile[0][0], profile[0][1]);
    for (let i = 1; i < profile.length; i++) shape.lineTo(profile[i][0], profile[i][1]);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
    g.translate(0, 0, -depth * 0.5);
    // scale UVs down to tile scale
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.35, uv.getY(i) * 0.35);
    this.add(matKey, g, x, yBottom, z, yaw, color, 0, 0, 0.92);
  }

  /** Waving banner / hanging carpet plane pinned along top edge (uv.y=1 at top). */
  clothPanel(x: number, yTop: number, z: number, w: number, h: number, color: number, yaw = 0, carpetVariant = 0): void {
    const g = new THREE.PlaneGeometry(w, h, 4, 6);
    // plane local center y=0 -> shift so top edge at local 0, hangs downward
    g.translate(0, -h * 0.5, 0);
    this.add("cloth", g, x, yTop, z, yaw, color, 0, 0, 1);
    void carpetVariant;
  }

  build(materials: Record<string, THREE.Material>, parent: THREE.Group, opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Mesh[] {
    const created: THREE.Mesh[] = [];
    for (const [key, geos] of this.buckets) {
      const matKey = key.split("|")[1];
      const mat = materials[matKey];
      if (!mat || geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, mat);
      const noShadow = NON_SHADOW_MATS.has(matKey);
      mesh.castShadow = (opts.castShadow ?? true) && !noShadow;
      mesh.receiveShadow = (opts.receiveShadow ?? true) && matKey !== "windowGlow" && matKey !== "lampGlow";
      if (matKey === "glass") mesh.renderOrder = 2;
      parent.add(mesh);
      created.push(mesh);
    }
    this.buckets.clear();
    return created;
  }
}

function applyBoxUVs(g: THREE.BoxGeometry, w: number, h: number, d: number, tile: number): void {
  // BoxGeometry faces order: +x, -x, +y, -y, +z, -z — each 4 vertices (24 total)
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [uw, vh] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * (uw / tile), uv.getY(i) * (vh / tile));
    }
  }
}
