import { BlindAssassinGame } from "./game";

let instance: BlindAssassinGame | null = null;

export function startGame(canvas: HTMLCanvasElement): void {
  if (instance) {
    if (instance.canvas === canvas && !instance.isDisposed) {
      instance.resumeLoop();
      return;
    }
    instance.dispose();
    instance = null;
  }
  instance = new BlindAssassinGame(canvas);
}

export function stopGame(): void {
  if (!instance) return;
  // React StrictMode double-invoke: canvas is still connected on simulated unmount.
  if (instance.canvas.isConnected && document.getElementById("game-canvas") === instance.canvas) {
    instance.pauseLoop();
  } else {
    instance.dispose();
    instance = null;
  }
}
