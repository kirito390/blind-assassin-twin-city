export type QualityLevel = "low" | "medium" | "high";

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowSize: number;
  bloom: boolean;
  crowdCap: number;
  viewDistance: number;
  particleScale: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: { pixelRatio: 0.75, shadows: false, shadowSize: 512, bloom: false, crowdCap: 34, viewDistance: 250, particleScale: 0.55 },
  medium: { pixelRatio: 1.0, shadows: true, shadowSize: 1024, bloom: true, crowdCap: 56, viewDistance: 340, particleScale: 1.0 },
  high: { pixelRatio: 1.2, shadows: true, shadowSize: 2048, bloom: true, crowdCap: 72, viewDistance: 460, particleScale: 1.35 },
};

export const CONFIG = {
  seed: 19340518,
  worldHalf: 370,
  player: {
    radius: 0.42,
    height: 1.76,
    crouchHeight: 1.12,
    walkSpeed: 4.5,
    runSpeed: 7.4,
    sprintSpeed: 10.2,
    crouchSpeed: 2.35,
    swimSpeed: 3.6,
    climbSpeed: 4.4,
    climbSprintSpeed: 6.0,
    shimmySpeed: 2.7,
    gravity: 24.0,
    jumpVel: 9.2,
    wallJumpUp: 9.0,
    wallJumpOut: 8.4,
    stepUp: 0.74,
    interactRange: 3.4,
    assassinateRange: 3.1,
    doubleAssassinateRange: 5.2,
    maxHealthBase: 150,
    jumpReachDist: 1.65,
  },
  camera: {
    distNormal: 6.8,
    distSprint: 8.4,
    distCombat: 6.2,
    distPhoto: 2.2,
    fovNormal: 58,
    fovSprint: 66,
    fovPhoto: 32,
    minPitch: -0.52, // negative = looking up from below
    maxPitch: 1.12, // positive = looking down from above
    photoMinPitch: -0.7,
    photoMaxPitch: 0.85,
  },
  phaseSwitchCooldown: 1.0,
  sonarCooldown: 5.0,
  sonarDuration: 11.0,
  eagleDuration: 13.0,
  parryWindow: 0.24,
  guardRespawnDelay: 24,
  tools: {
    dartMaxBase: 8,
    smokeMaxBase: 3,
    medkitMaxBase: 2,
    lureMaxBase: 6,
  },
} as const;

export const INPUT_CONFIG = {
  MOUSE_SENS: 0.0025,
  INVERT_Y_DEFAULT: false,
} as const;

export const ART = {
  keyArt: "./art/key-art.webp",
  assassin: "./art/char-assassin.webp",
  iris: "./art/char-iris.webp",
  laura: "./art/char-laura.webp",
  maiden: "./art/char-maiden.webp",
  alex: "./art/char-alex.webp",
  reenie: "./art/char-reenie.webp",
  myra: "./art/char-myra.webp",
  norval: "./art/char-norval.webp",
  regent: "./art/boss-regent.webp",
} as const;
