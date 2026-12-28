export type GamePhase = "title" | "playing" | "paused" | "gameover" | "victory";

const ALLOWED: Record<GamePhase, readonly GamePhase[]> = {
  title: ["playing"],
  playing: ["paused", "gameover", "victory", "title"],
  paused: ["playing", "gameover", "title"],
  gameover: ["playing", "title"],
  victory: ["playing", "title"],
};

export class GameStateMachine {
  private _state: GamePhase = "title";
  get state(): GamePhase {
    return this._state;
  }
  is(...s: GamePhase[]): boolean {
    return s.includes(this._state);
  }
  transition(next: GamePhase): void {
    const prev = this._state;
    if (prev === next) return;
    if (!ALLOWED[prev].includes(next)) throw new Error(`illegal transition: ${prev} -> ${next}`);
    this._state = next;
  }
}
