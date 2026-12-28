import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mulberry32 } from "./random";

/**
 * MaterialLibrary builds procedural PBR textures (albedo + bump + roughness)
 * and shared materials. All UVs on GeoBatch geometry are in tile units so
 * RepeatWrapping applies true-to-scale brick/stone courses on every box.
 */
export class MaterialLibrary {
  mats: Record<string, THREE.Material> = {};
  windUniform = { value: 0 };
  private textures: Record<string, THREE.CanvasTexture> = {};
  envMap: THREE.Texture | null = null;
  glowTex: THREE.Texture | null = null;

  init(renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      const env = new RoomEnvironment();
      this.envMap = pmrem.fromScene(env, 0.04).texture;
      env.dispose();
    } catch {
      this.envMap = null;
    }
    pmrem.dispose();

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const makePair = (key: string, size: number, drawAlbedo: (ctx: CanvasRenderingContext2D, s: number) => void, drawBump?: (ctx: CanvasRenderingContext2D, s: number) => void, srgb = true) => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      drawAlbedo(ctx, size);
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      this.textures[key] = t;

      const bc = document.createElement("canvas");
      bc.width = bc.height = size;
      const bctx = bc.getContext("2d", { willReadFrequently: true })!;
      if (drawBump) drawBump(bctx, size);
      else bctx.drawImage(c, 0, 0);
      const bt = new THREE.CanvasTexture(bc);
      bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
      bt.anisotropy = maxAniso;
      this.textures[key + "_bump"] = bt;
      return { map: t, bumpMap: bt };
    };

    // 1. Victorian red brick
    const brick = makePair("brick", 512, (ctx, s) => {
      const rng = mulberry32(11);
      ctx.fillStyle = "#5d4d44"; ctx.fillRect(0, 0, s, s);
      const rows = 16, cols = 8;
      const bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * bw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off, y = r * bh;
          const hue = 8 + rng() * 10, sat = 32 + rng() * 18, lit = 24 + rng() * 15;
          ctx.fillStyle = `hsl(${hue},${sat}%,${lit}%)`;
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          ctx.fillStyle = "rgba(0,0,0,0.12)";
          for (let k = 0; k < 14; k++) ctx.fillRect(x + 3 + rng() * (bw - 6), y + 3 + rng() * (bh - 6), 2 + rng() * 4, 1.5);
          ctx.fillStyle = "rgba(255,235,210,0.08)";
          ctx.fillRect(x + 3, y + 3, bw - 6, 2);
        }
      }
    }, (ctx, s) => {
      ctx.fillStyle = "#303030"; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#d0d0d0";
      const rows = 16, cols = 8, bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * bw * 0.5;
        for (let c = -1; c <= cols; c++) ctx.fillRect(c * bw + off + 2.5, r * bh + 2.5, bw - 5, bh - 5);
      }
    });

    // 2. Ashlar limestone
    const stone = makePair("stone", 512, (ctx, s) => {
      const rng = mulberry32(22);
      ctx.fillStyle = "#6c655a"; ctx.fillRect(0, 0, s, s);
      const rows = 8, cols = 4, bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * bw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off, y = r * bh;
          const g = 145 + Math.floor(rng() * 34);
          ctx.fillStyle = `rgb(${g},${g - 6},${g - 18})`;
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          const img = ctx.getImageData(x + 3, y + 3, Math.max(1, bw - 6), Math.max(1, bh - 6));
          for (let i = 0; i < img.data.length; i += 4) {
            const n = (rng() - 0.5) * 16;
            img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
          }
          ctx.putImageData(img, x + 3, y + 3);
        }
      }
    });

    // 3. Sumerian adobe / sandstone brick
    const sand = makePair("sandstone", 512, (ctx, s) => {
      const rng = mulberry32(33);
      ctx.fillStyle = "#8f6c45"; ctx.fillRect(0, 0, s, s);
      const rows = 12, cols = 6, bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * bw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const l = 42 + rng() * 14;
          ctx.fillStyle = `hsl(33,${34 + rng() * 12}%,${l}%)`;
          ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
          ctx.strokeStyle = "rgba(80,50,20,0.28)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
        }
      }
      ctx.fillStyle = "rgba(255,235,190,0.3)";
      for (let i = 0; i < 900; i++) ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 4, 1);
    });

    // 4. Lapis-blue glazed Sumerian tiles with gold rosettes
    const lapis = makePair("lapis", 512, (ctx, s) => {
      const rng = mulberry32(44);
      ctx.fillStyle = "#0e2d63"; ctx.fillRect(0, 0, s, s);
      const n = 8, cs = s / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = i * cs, y = j * cs;
          const b = 32 + Math.floor(rng() * 24);
          ctx.fillStyle = `rgb(${14 + b * 0.2},${52 + b * 0.7},${120 + b * 1.8})`;
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
          ctx.fillStyle = "rgba(120,210,255,0.18)";
          ctx.fillRect(x + 4, y + 4, cs - 8, 4);
        }
      }
      // Gold frieze band across middle third
      ctx.fillStyle = "#c89b3c";
      ctx.fillRect(0, s * 0.41, s, s * 0.18);
      ctx.fillStyle = "#14284e";
      for (let i = 0; i < 16; i++) {
        const cx = (i + 0.5) * (s / 16), cy = s * 0.5;
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.025, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "#f3d27a";
      ctx.lineWidth = 3;
      ctx.strokeRect(2, s * 0.415, s - 4, s * 0.17);
    });

    // 5. Cobblestone (wet street)
    const cobble = makePair("cobble", 512, (ctx, s) => {
      const rng = mulberry32(55);
      ctx.fillStyle = "#1f2329"; ctx.fillRect(0, 0, s, s);
      const rows = 14, cols = 10, bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * bw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off, y = r * bh;
          const g = 58 + Math.floor(rng() * 34);
          ctx.fillStyle = `rgb(${g},${g + 3},${g + 9})`;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 2, bw - 4, bh - 4, 6);
          ctx.fill();
          ctx.fillStyle = "rgba(190,210,235,0.1)";
          ctx.beginPath();
          ctx.roundRect(x + 4, y + 3, bw - 10, bh * 0.35, 4);
          ctx.fill();
        }
      }
    });

    // 6. Slate roof tiles
    const slate = makePair("slate", 256, (ctx, s) => {
      const rng = mulberry32(66);
      ctx.fillStyle = "#1d232d"; ctx.fillRect(0, 0, s, s);
      const rows = 10, cols = 8, bh = s / rows, bw = s / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = -1; c <= cols; c++) {
          const off = (r % 2) * bw * 0.5;
          const g = 42 + Math.floor(rng() * 26);
          ctx.fillStyle = `rgb(${g - 4},${g + 2},${g + 12})`;
          ctx.fillRect(c * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.fillRect(c * bw + off + 1, (r + 1) * bh - 3, bw - 2, 2);
        }
      }
    });

    // 7. Wood planks
    const wood = makePair("wood", 256, (ctx, s) => {
      const rng = mulberry32(77);
      ctx.fillStyle = "#5b3f27"; ctx.fillRect(0, 0, s, s);
      for (let p = 0; p < 8; p++) {
        const y = p * (s / 8);
        ctx.fillStyle = `hsl(27,${32 + rng() * 12}%,${22 + rng() * 11}%)`;
        ctx.fillRect(0, y + 1, s, s / 8 - 2);
        ctx.strokeStyle = "rgba(30,18,8,0.35)";
        for (let k = 0; k < 6; k++) {
          ctx.beginPath();
          ctx.moveTo(0, y + 4 + k * 4 + rng() * 2);
          ctx.bezierCurveTo(s * 0.3, y + k * 4, s * 0.6, y + k * 4 + 4, s, y + k * 4 + 1);
          ctx.stroke();
        }
      }
    });

    // 8. Plaster / stucco
    const plaster = makePair("plaster", 256, (ctx, s) => {
      const rng = mulberry32(88);
      ctx.fillStyle = "#b8ad99"; ctx.fillRect(0, 0, s, s);
      const img = ctx.getImageData(0, 0, s, s);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (rng() - 0.5) * 24;
        img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
      }
      ctx.putImageData(img, 0, 0);
    });

    // 9-12. Woven carpets (4 intricate Sumerian/Persian geometric patterns)
    for (let variant = 0; variant < 4; variant++) {
      makePair("carpet" + variant, 512, (ctx, s) => drawCarpet(ctx, s, variant));
    }

    // Glowing window texture (warm interior with mullions & curtains)
    const winCanvas = document.createElement("canvas");
    winCanvas.width = winCanvas.height = 128;
    {
      const c = winCanvas.getContext("2d", { willReadFrequently: true })!;
      const grad = c.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, "#ffd994");
      grad.addColorStop(1, "#d98232");
      c.fillStyle = grad; c.fillRect(0, 0, 128, 128);
      c.fillStyle = "rgba(70,25,8,0.35)";
      c.fillRect(0, 0, 24, 128); c.fillRect(104, 0, 24, 128);
      c.fillStyle = "#2a2018";
      c.fillRect(60, 0, 8, 128); c.fillRect(0, 58, 128, 8);
      c.strokeStyle = "#2a2018"; c.lineWidth = 8; c.strokeRect(0, 0, 128, 128);
    }
    const winTex = new THREE.CanvasTexture(winCanvas);
    winTex.colorSpace = THREE.SRGBColorSpace;

    // Materials (shared, vertexColors where merged)
    const std = (key: string, params: THREE.MeshStandardMaterialParameters, shadows = true) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.7, ...params });
      this.mats[key] = m;
      void shadows;
      return m;
    };

    std("brick", { map: brick.map, bumpMap: brick.bumpMap, bumpScale: 0.06, roughness: 0.86, metalness: 0.02 });
    std("stone", { map: stone.map, bumpMap: stone.bumpMap, bumpScale: 0.07, roughness: 0.8, metalness: 0.03 });
    std("sandstone", { map: sand.map, bumpMap: sand.bumpMap, bumpScale: 0.08, roughness: 0.9, metalness: 0.0 });
    std("lapis", { map: lapis.map, bumpMap: lapis.bumpMap, bumpScale: 0.04, roughness: 0.26, metalness: 0.12 });
    std("cobble", { map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.1, roughness: 0.28, metalness: 0.08 });
    std("slate", { map: slate.map, bumpMap: slate.bumpMap, bumpScale: 0.06, roughness: 0.62, metalness: 0.08 });
    std("wood", { map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.05, roughness: 0.82, metalness: 0.02 });
    std("plaster", { map: plaster.map, bumpMap: plaster.bumpMap, bumpScale: 0.04, roughness: 0.9, metalness: 0.0 });
    for (let i = 0; i < 4; i++) {
      const t = this.textures["carpet" + i];
      std("carpet" + i, { map: t, bumpMap: this.textures["carpet" + i + "_bump"], bumpScale: 0.04, roughness: 0.92, metalness: 0.02 });
    }

    std("metal", { color: 0xffffff, roughness: 0.45, metalness: 0.78 });
    std("darkIron", { color: 0xffffff, roughness: 0.5, metalness: 0.65 });
    std("gold", { color: 0xffffff, roughness: 0.24, metalness: 0.9 });
    std("foliage", { color: 0xffffff, roughness: 0.88, metalness: 0.0 });
    std("trim", { color: 0xffffff, roughness: 0.72, metalness: 0.04 });
    const carPaint = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.24, metalness: 0.35,
      clearcoat: 0.95, clearcoatRoughness: 0.16, envMapIntensity: 1.15,
    });
    this.mats.carPaint = carPaint;

    // Window material (emissive glow controlled per world by uniform-like material property)
    this.mats.windowGlow = new THREE.MeshStandardMaterial({
      map: winTex, emissiveMap: winTex, emissive: new THREE.Color(0xffb865), emissiveIntensity: 0.75,
      roughness: 0.2, metalness: 0.2, vertexColors: true,
    });
    this.mats.windowDark = new THREE.MeshStandardMaterial({
      color: 0x1c2838, roughness: 0.12, metalness: 0.6, envMapIntensity: 1.2, vertexColors: true,
    });
    this.mats.glass = new THREE.MeshStandardMaterial({
      color: 0x9fc4d8, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.4, depthWrite: false, vertexColors: true,
    });
    this.mats.lampGlow = new THREE.MeshBasicMaterial({ color: 0xffd28a, vertexColors: true });

    // Wind-swaying cloth material (uses uv.y: top 1 = pinned to rod, bottom 0 = free hem)
    this.mats.cloth = this.makeWindMaterial();
    this.mats.clothPlain = this.makeWindMaterial(0xc8b596, false);
    this.mats.playerCape = this.makeCapeMaterial();
    if (!this.glowTex) {
      const gc = document.createElement("canvas"); gc.width = gc.height = 64;
      const gx = gc.getContext("2d", { willReadFrequently: true })!;
      const gr = gx.createRadialGradient(32, 32, 1, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.25, "rgba(255,255,255,0.35)");
      gr.addColorStop(0.6, "rgba(255,255,255,0.08)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
      this.glowTex = new THREE.CanvasTexture(gc);
    }

    // Water shader material (returns separate instances for earth river/harbor vs Zycron violet sea)
    this.mats.waterEarth = this.makeWaterMaterial(new THREE.Color(0x102433), new THREE.Color(0x24465c), new THREE.Color(0xffd9a0), 0.96);
    this.mats.waterZycron = this.makeWaterMaterial(new THREE.Color(0x1b0a3c), new THREE.Color(0x472070), new THREE.Color(0xf0b8ff), 0.97);
    this.mats.flame = this.makeFlameMaterial();
    this.mats.ghostFlame = this.makeFlameMaterial(new THREE.Color(0x58d8ff), new THREE.Color(0x2255ff));

    // Plain dyed cloth variants for sails, awnings and banners (wind-animated)
    const clothVariants: [string, number][] = [
      ["sailBlack", 0x262233],
      ["sailCream", 0xe8dfc8],
      ["clothRed", 0x9e2b30],
      ["clothTeal", 0x23635c],
      ["clothOchre", 0xb88432],
      ["clothIndigo", 0x2c3f78],
      ["clothWhite", 0xf2ece0],
      ["clothPurple", 0x5a3274],
    ];
    for (const [key, hex] of clothVariants) this.mats[key] = this.makeWindMaterial(hex, false);
  }

  private makeWindMaterial(plainColor?: number, textured = true): THREE.MeshStandardMaterial {
    const windUniform = this.windUniform;
    const params: THREE.MeshStandardMaterialParameters = {
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    };
    if (textured) params.map = this.textures.carpet0;
    else params.color = plainColor ?? 0xffffff;
    const m = new THREE.MeshStandardMaterial(params);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniform;
      shader.vertexShader = "uniform float uTime;\nvarying vec2 vWindUv;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vWindUv = uv;
        float wPin = 1.0 - uv.y;
        float ph = position.x * 0.37 + position.z * 0.29;
        float gust = sin(uTime * 2.1 + ph) * 0.55 + sin(uTime * 3.7 + ph * 1.7) * 0.28;
        transformed.z += gust * wPin * wPin * 0.55;
        transformed.x += sin(uTime * 1.5 + position.y * 1.3 + ph) * wPin * 0.12;`
      );
    };
    m.customProgramCacheKey = () => "windcloth_" + (textured ? "tex" : "plain");
    return m;
  }

  private makeCapeMaterial(): THREE.MeshStandardMaterial {
    const windUniform = this.windUniform;
    const cc = document.createElement("canvas");
    cc.width = 128; cc.height = 256;
    const cx2 = cc.getContext("2d", { willReadFrequently: true })!;
    cx2.fillStyle = "#232942";
    cx2.fillRect(0, 0, 128, 256);
    cx2.strokeStyle = "rgba(255,255,255,0.045)";
    cx2.lineWidth = 1;
    for (let i = 0; i < 256; i += 3) { cx2.beginPath(); cx2.moveTo(0, i); cx2.lineTo(128, i); cx2.stroke(); }
    cx2.strokeStyle = "rgba(0,0,0,0.16)";
    for (let i = 0; i < 128; i += 3) { cx2.beginPath(); cx2.moveTo(i, 0); cx2.lineTo(i, 256); cx2.stroke(); }
    cx2.strokeStyle = "rgba(154,122,64,0.22)";
    for (let y = 24; y < 236; y += 28) {
      for (let x = 24; x < 108; x += 28) {
        cx2.beginPath(); cx2.moveTo(x, y - 8); cx2.lineTo(x + 8, y); cx2.lineTo(x, y + 8); cx2.lineTo(x - 8, y); cx2.closePath(); cx2.stroke();
      }
    }
    cx2.fillStyle = "#8d6d34";
    cx2.fillRect(6, 0, 3, 256); cx2.fillRect(119, 0, 3, 256);
    cx2.fillRect(0, 236, 128, 4); cx2.fillRect(0, 244, 128, 2);
    cx2.fillStyle = "#c9a256";
    for (let x = 12; x < 118; x += 10) { cx2.beginPath(); cx2.moveTo(x, 239); cx2.lineTo(x + 4, 233); cx2.lineTo(x + 8, 239); cx2.fill(); }
    const cloakTex = new THREE.CanvasTexture(cc);
    cloakTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.cloakWeave = cloakTex;
    const m = new THREE.MeshStandardMaterial({
      map: cloakTex,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniform;
      shader.vertexShader = "uniform float uTime;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float down = clamp((0.6 - position.y) / 1.2, 0.0, 1.0);
        transformed.z -= down * down * 0.28 + sin(uTime * 6.0 + position.x * 3.0) * down * 0.08;
        transformed.x += sin(uTime * 4.0 + position.y * 4.0) * down * 0.07;`
      );
    };
    m.customProgramCacheKey = () => "playercape";
    return m;
  }

  private makeWaterMaterial(deep: THREE.Color, shallow: THREE.Color, glint: THREE.Color, opacity: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: opacity < 0.99,
      opacity,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTime: { value: 0 },
        uDeep: { value: deep },
        uShallow: { value: shallow },
        uGlint: { value: glint },
        uOpacity: { value: opacity },
        uCamPos: { value: new THREE.Vector3() },
      },
      vertexShader: `
        #include <fog_pars_vertex>
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uGlint;
        uniform float uOpacity;
        uniform vec3 uCamPos;
        varying vec3 vWorld;
        float wave(vec2 p, float t) {
          return sin(p.x * 0.7 + t * 1.3) * 0.35 + sin(p.y * 0.9 - t * 1.1) * 0.3
            + sin((p.x + p.y) * 1.7 + t * 2.1) * 0.18 + sin(p.x * 3.1 - p.y * 2.3 + t * 2.8) * 0.09;
        }
        void main() {
          vec2 p = vWorld.xz * 0.35;
          float e = 0.08;
          float h = wave(p, uTime);
          float hx = wave(p + vec2(e, 0.0), uTime) - h;
          float hz = wave(p + vec2(0.0, e), uTime) - h;
          vec3 n = normalize(vec3(-hx * 1.45, 1.0, -hz * 1.45));
          vec3 viewDir = normalize(uCamPos - vWorld);
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
          vec3 col = mix(uDeep, uShallow, clamp(fresnel * 0.9 + h * 0.15 + 0.15, 0.0, 1.0));
          vec3 lightDir = normalize(vec3(0.45, 0.65, -0.5));
          vec3 halfV = normalize(lightDir + viewDir);
          float spec = pow(max(dot(n, halfV), 0.0), 90.0);
          col += uGlint * spec * 1.4;
          float foam = smoothstep(0.9, 1.0, sin(h * 4.2 + uTime * 0.5) * 0.5 + 0.5) * 0.022;
          col += vec3(foam);
          gl_FragColor = vec4(col, uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
  }

  private makeFlameMaterial(inner = new THREE.Color(0xffe28a), outer = new THREE.Color(0xe83b12)): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: inner },
        uOuter: { value: outer },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vSeed = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.17;
          #else
            vSeed = 0.0;
          #endif
          wp.x += sin(uTime * 9.0 + vSeed) * position.y * 0.08;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uInner;
        uniform vec3 uOuter;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vec2 p = vUv - vec2(0.5, 0.0);
          float y = vUv.y;
          float flick = sin(uTime * 13.0 + vSeed + y * 9.0) * 0.06 * y;
          float width = (1.0 - y) * 0.36 + 0.03;
          float d = abs(p.x + flick) / width;
          float body = clamp(1.0 - d, 0.0, 1.0) * smoothstep(1.0, 0.75, y) * smoothstep(0.0, 0.12, y);
          float core = pow(body, 2.6);
          vec3 col = mix(uOuter, uInner, core);
          gl_FragColor = vec4(col * 1.8, body * 0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  update(time: number, cameraPos: THREE.Vector3): void {
    this.windUniform.value = time;
    for (const k of ["waterEarth", "waterZycron", "flame", "ghostFlame"]) {
      const m = this.mats[k] as THREE.ShaderMaterial | undefined;
      if (m && m.uniforms) {
        if (m.uniforms.uTime) m.uniforms.uTime.value = time;
        if (m.uniforms.uCamPos) m.uniforms.uCamPos.value.copy(cameraPos);
      }
    }
  }

  dispose(): void {
    for (const m of Object.values(this.mats)) m.dispose();
    for (const t of Object.values(this.textures)) t.dispose();
    this.envMap?.dispose();
    this.glowTex?.dispose();
  }
}

function drawCarpet(ctx: CanvasRenderingContext2D, s: number, variant: number): void {
  const palettes = [
    ["#7a1c26", "#1e2c4e", "#d8a648", "#e8dcc2", "#355f52"],
    ["#1c3f5c", "#a8322d", "#d6ae54", "#efe5cf", "#5a2d5e"],
    ["#5a2449", "#b8822c", "#283b2f", "#e6d4b0", "#8e2b2b"],
    ["#223c35", "#8c2528", "#d6b05a", "#ece2ca", "#253358"],
  ];
  const p = palettes[variant % 4];
  ctx.fillStyle = p[0]; ctx.fillRect(0, 0, s, s);
  // Multi-layered borders
  const bw = s * 0.09;
  ctx.fillStyle = p[2]; ctx.fillRect(0, 0, s, bw); ctx.fillRect(0, s - bw, s, bw); ctx.fillRect(0, 0, bw, s); ctx.fillRect(s - bw, 0, bw, s);
  ctx.fillStyle = p[1]; ctx.fillRect(bw * 0.25, bw * 0.25, s - bw * 0.5, s - bw * 0.5);
  ctx.strokeStyle = p[3]; ctx.lineWidth = 4; ctx.strokeRect(bw, bw, s - 2 * bw, s - 2 * bw);
  ctx.strokeStyle = p[2]; ctx.lineWidth = 3; ctx.strokeRect(bw * 1.3, bw * 1.3, s - 2.6 * bw, s - 2.6 * bw);

  // Border rosettes
  ctx.fillStyle = p[3];
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) * (s / 12);
    for (const [x, y] of [[t, bw * 0.5], [t, s - bw * 0.5], [bw * 0.5, t], [s - bw * 0.5, t]]) {
      ctx.beginPath(); ctx.arc(x, y, bw * 0.18, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Stepped diamond medallions
  const drawStepDiamond = (cx: number, cy: number, r: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    const steps = 7;
    const pts: [number, number][] = [];
    // stepped octagon outline
    for (let i = 0; i < steps; i++) {
      const u = i / steps;
      pts.push([cx - r + u * r, cy - r * (1 - u) + 0]);
    }
    // simpler crisp rotated square + stepped cross
    ctx.moveTo(cx, cy - r);
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + (k + 1) * (Math.PI / 4);
      const rad = k % 2 === 0 ? r : r * 0.72;
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  };

  const inner = s - 2 * bw * 1.5;
  // Corner quarter medallions
  for (const [qx, qy] of [[bw * 1.5, bw * 1.5], [s - bw * 1.5, bw * 1.5], [bw * 1.5, s - bw * 1.5], [s - bw * 1.5, s - bw * 1.5]]) {
    drawStepDiamond(qx, qy, inner * 0.16, p[2]);
    drawStepDiamond(qx, qy, inner * 0.1, p[4]);
  }
  drawStepDiamond(s / 2, s / 2, inner * 0.34, p[2]);
  drawStepDiamond(s / 2, s / 2, inner * 0.27, p[1]);
  drawStepDiamond(s / 2, s / 2, inner * 0.17, p[3]);
  drawStepDiamond(s / 2, s / 2, inner * 0.09, p[4]);

  // Small geometric Herati-like motifs in field
  ctx.fillStyle = p[3];
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const x = bw * 2 + (gx + 0.5) * ((s - bw * 4) / 8);
      const y = bw * 2 + (gy + 0.5) * ((s - bw * 4) / 8);
      if (Math.hypot(x - s / 2, y - s / 2) < inner * 0.35) continue;
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  // Subtle woven thread noise
  const rng = mulberry32(100 + variant);
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  for (let i = 0; i < 6000; i++) ctx.fillRect(rng() * s, rng() * s, 1, 2);
}
