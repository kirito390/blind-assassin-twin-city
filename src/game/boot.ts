import { BlindAssassinGame } from "./game";
import { ART } from "./config";

let instance: BlindAssassinGame | null = null;
let bootTimer: number | null = null;
let bootCover: HTMLElement | null = null;

function removeBootCover(): void {
  if (bootCover) {
    bootCover.remove();
    bootCover = null;
  }
}

function mountBootCover(): void {
  removeBootCover();
  const host = document.getElementById("game-root") || document.body;
  const el = document.createElement("div");
  el.className = "ba-boot-cover";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.innerHTML = `
    <div class="title-screen">
      <div class="title-bg" style="background-image: linear-gradient(90deg, rgba(10,9,16,0.92) 0%, rgba(12,10,20,0.72) 38%, rgba(10,10,18,0.12) 72%, rgba(10,10,18,0.45) 100%), url('${ART.keyArt}')"></div>
      <div class="title-grain"></div>
      <div class="title-content">
        <div class="title-eyebrow">套层叙事开放世界 · 双重相潜行史诗</div>
        <h1 class="game-logo">盲刺客</h1>
        <div class="game-logo-en">THE BLIND ASSASSIN <span>·</span> 双生之城</div>
        <div class="title-quote">「被夺去舌头的人，一旦握住笔，就再没有人替她结尾。」</div>
        <div class="title-buttons">
          <div class="ba-btn ba-btn-primary ba-btn-xl ba-boot-status">正在铺展双生之城 · 装订两相世界…</div>
          <div class="ba-boot-progress" aria-hidden="true"><span></span></div>
          <div class="title-sub-btns">
            <span class="ba-boot-note">首次进入需生成双城几何与材质，进度条流动期间请稍候</span>
          </div>
        </div>
      </div>
    </div>
  `;
  host.appendChild(el);
  bootCover = el;
}

export function startGame(canvas: HTMLCanvasElement): void {
  if (bootTimer !== null) {
    window.clearTimeout(bootTimer);
    bootTimer = null;
  }
  if (instance) {
    if (instance.canvas === canvas && !instance.isDisposed) {
      instance.resumeLoop();
      return;
    }
    instance.dispose();
    instance = null;
  }
  mountBootCover();
  // Yield to the browser first so the title art & compositor progress bar paint before synchronous world generation.
  bootTimer = window.setTimeout(() => {
    bootTimer = null;
    if (!canvas.isConnected) {
      removeBootCover();
      return;
    }
    instance = new BlindAssassinGame(canvas);
    removeBootCover();
  }, 50);
}

export function stopGame(): void {
  if (bootTimer !== null) {
    window.clearTimeout(bootTimer);
    bootTimer = null;
    removeBootCover();
    return;
  }
  if (!instance) return;
  // React StrictMode double-invoke: canvas is still connected on simulated unmount.
  if (instance.canvas.isConnected && document.getElementById("game-canvas") === instance.canvas) {
    instance.pauseLoop();
  } else {
    instance.dispose();
    instance = null;
  }
}
