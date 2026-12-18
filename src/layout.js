// Shared geometry & layout specification for けんちゃんピンボール (Gemini Edition)
// Both 3D scene construction (tableBuilder.js) and physics (physics.js) read from here
// so visuals and collisions align to the millimeter.

export const TABLE = {
  width: 24,
  length: 42,
  halfW: 12,
  halfL: 21,
  leftWall: -11.4,
  rightPlayWall: 9.2,   // divider between playfield and plunger lane
  rightOuterWall: 11.4,
  plungerCenterX: 10.3,
  plungerRestZ: 18.2,
  playCenterX: -1.1,    // geometric center of active playfield (-11.4 .. +9.2)
  drainZ: 20.6,
  ballRadius: 0.62,
};

// Smooth top arch curve from right outer wall (+11.4, -10.5) around top (0, -20.6) to left wall (-11.4, -10.5)
export function buildOuterWalls() {
  const segments = [];

  // Left vertical wall
  segments.push({ x1: -11.4, z1: 16.8, x2: -11.4, z2: -10.5, kind: 'wall' });

  // Top arch (24 smooth segments)
  const archSteps = 24;
  const cx = 0;
  const cz = -10.5;
  const rx = 11.4;
  const rz = 10.1;
  for (let i = 0; i < archSteps; i++) {
    const a1 = Math.PI + (i / archSteps) * Math.PI;
    const a2 = Math.PI + ((i + 1) / archSteps) * Math.PI;
    segments.push({
      x1: cx + Math.cos(a1) * rx,
      z1: cz + Math.sin(a1) * rz,
      x2: cx + Math.cos(a2) * rx,
      z2: cz + Math.sin(a2) * rz,
      kind: 'arch',
    });
  }

  // Right outer wall (plunger lane right side)
  segments.push({ x1: 11.4, z1: -10.5, x2: 11.4, z2: 20.4, kind: 'wall' });
  // Plunger lane floor
  segments.push({ x1: 9.2, z1: 20.4, x2: 11.4, z2: 20.4, kind: 'wall' });

  // Divider wall between playfield and plunger lane
  // Stops at z = -12.2 so launched ball smoothly enters top arch into playfield
  segments.push({ x1: 9.2, z1: -12.2, x2: 9.2, z2: 20.4, kind: 'divider' });

  // Lower left drain funnel (from outer wall below kickback toward drain)
  segments.push({ x1: -11.4, z1: 16.8, x2: -4.2, z2: 20.8, kind: 'wall' });
  // Lower right drain funnel
  segments.push({ x1: 9.2, z1: 16.8, x2: 2.0, z2: 20.8, kind: 'wall' });

  // Left inlane colored-pencil rail (vertical guide + diagonal feed to left flipper)
  segments.push({ x1: -9.45, z1: 9.2, x2: -9.45, z2: 13.7, kind: 'pencilRail', colorIndex: 0 });
  segments.push({ x1: -9.45, z1: 13.7, x2: -5.65, z2: 16.4, kind: 'pencilRail', colorIndex: 1 });

  // Right inlane colored-pencil rail (vertical guide + diagonal feed to right flipper)
  segments.push({ x1: 7.25, z1: 9.2, x2: 7.25, z2: 13.7, kind: 'pencilRail', colorIndex: 4 });
  segments.push({ x1: 7.25, z1: 13.7, x2: 3.45, z2: 16.4, kind: 'pencilRail', colorIndex: 5 });

  // Upper Sobu Line lane dividers (3 rollover lanes at top)
  segments.push({ x1: -5.5, z1: -16.8, x2: -5.5, z2: -13.6, kind: 'pencilRail', colorIndex: 2 });
  segments.push({ x1: -2.9, z1: -16.8, x2: -2.9, z2: -13.6, kind: 'pencilRail', colorIndex: 3 });
  segments.push({ x1: -0.3, z1: -16.8, x2: -0.3, z2: -13.6, kind: 'pencilRail', colorIndex: 6 });
  segments.push({ x1: 2.3, z1: -16.8, x2: 2.3, z2: -13.6, kind: 'pencilRail', colorIndex: 0 });

  // Gentle upper-left deflection guide (keeps ball lively into bumpers/numberblocks)
  segments.push({ x1: -11.4, z1: -7.0, x2: -10.2, z2: -4.2, kind: 'pencilRail', colorIndex: 6 });

  // Right Highway ETC entrance side guides (funneling ball cleanly into ETC lane)
  segments.push({ x1: 5.1, z1: 0.4, x2: 5.1, z2: 3.8, kind: 'highwayGuide' });
  segments.push({ x1: 8.2, z1: -1.2, x2: 8.2, z2: 3.8, kind: 'highwayGuide' });

  return segments;
}

// One-way gate at top of plunger divider: allows ball moving left (vx < 0) to enter playfield,
// blocks ball from re-entering plunger lane (vx > 0)
export const ONE_WAY_GATE = {
  x: 9.2,
  zMin: -17.5,
  zMax: -12.0,
};

// Flippers (generous, responsive, slightly easier gap for high exhilaration)
export const FLIPPERS = [
  {
    id: 'left',
    side: 'left',
    pivotX: -5.65,
    pivotZ: 16.4,
    length: 3.65,
    baseRadius: 0.52,
    tipRadius: 0.34,
    restAngle: 0.44,    // pointing down-right
    activeAngle: -0.54, // swinging up-right
    dir: 1,
  },
  {
    id: 'right',
    side: 'right',
    pivotX: 3.45,
    pivotZ: 16.4,
    length: 3.65,
    baseRadius: 0.52,
    tipRadius: 0.34,
    restAngle: Math.PI - 0.44,   // pointing down-left
    activeAngle: Math.PI + 0.54, // swinging up-left
    dir: -1,
  },
];

// Colored-Pencil Slingshot Triangles (bouncy inner diagonal edge!)
export const SLINGSHOTS = [
  {
    id: 'leftSling',
    side: 'left',
    colorIndex: 0,
    // vertices in order; edge 0->1 is the high-bounce slingshot kicker edge!
    v0: { x: -7.55, z: 9.6 },
    v1: { x: -5.55, z: 13.55 },
    v2: { x: -7.55, z: 12.75 },
  },
  {
    id: 'rightSling',
    side: 'right',
    colorIndex: 4,
    v0: { x: 5.35, z: 9.6 },
    v1: { x: 3.35, z: 13.55 },
    v2: { x: 5.35, z: 12.75 },
  },
];

// Pop Bumpers (3 Minecraft voxel bumpers + 1 giant Corn Soup mug bumper)
export const BUMPERS = [
  {
    id: 'mc_diamond',
    motif: 'minecraft',
    kind: 'diamond',
    label: 'ダイヤ鉱石',
    x: -4.8,
    z: -8.6,
    radius: 1.42,
    bounce: 26,
    points: 1500,
    color: 0x38bdf8,
  },
  {
    id: 'mc_tnt',
    motif: 'minecraft',
    kind: 'tnt',
    label: 'TNTドカン!',
    x: -0.2,
    z: -9.8,
    radius: 1.48,
    bounce: 32,
    points: 2500,
    color: 0xef4444,
  },
  {
    id: 'mc_creeper',
    motif: 'minecraft',
    kind: 'creeper',
    label: 'マイクラブロック',
    x: -2.5,
    z: -4.2,
    radius: 1.38,
    bounce: 25,
    points: 1500,
    color: 0x4ade80,
  },
  {
    id: 'corn_soup',
    motif: 'cornsoup',
    kind: 'cornsoup',
    label: 'あったかコーンスープ',
    x: 2.45,
    z: -3.7,
    radius: 1.82,
    bounce: 24,
    points: 3000,
    color: 0xfacc15,
  },
];

// Numberblocks 1..5 Stand-up Targets flush against the left bank (zero ball-trap gap!)
export const NUMBERBLOCKS = [
  { id: 'nb_1', num: 1, x: -10.62, z: -1.8, radius: 0.78, color: '#ef4444', hex: 0xef4444 },
  { id: 'nb_2', num: 2, x: -10.62, z:  0.0, radius: 0.78, color: '#f97316', hex: 0xf97316 },
  { id: 'nb_3', num: 3, x: -10.62, z:  1.8, radius: 0.78, color: '#facc15', hex: 0xfacc15 },
  { id: 'nb_4', num: 4, x: -10.62, z:  3.6, radius: 0.78, color: '#22c55e', hex: 0x22c55e },
  { id: 'nb_5', num: 5, x: -10.62, z:  5.4, radius: 0.78, color: '#3b82f6', hex: 0x3b82f6 },
];

// Sobu Line Top Rollover Station Lanes (3 lanes at top)
export const SOBU_LANES = [
  { id: 'sobu_1', label: '総', x: -4.2, z: -15.2, radius: 0.95 },
  { id: 'sobu_2', label: '武', x: -1.6, z: -15.2, radius: 0.95 },
  { id: 'sobu_3', label: '線', x: 1.0,  z: -15.2, radius: 0.95 },
];

// Colored Pencil Rollover Stars (rainbow collection across the board)
export const PENCIL_ROLLOVERS = [
  { id: 'pen_0', colorIndex: 0, name: 'あか',   color: 0xef4444, x: -7.9, z: -11.4, radius: 0.88 },
  { id: 'pen_1', colorIndex: 1, name: 'だいだい', color: 0xf97316, x: -8.8, z: -7.2,  radius: 0.88 },
  { id: 'pen_2', colorIndex: 2, name: 'きいろ', color: 0xfacc15, x: -6.2, z: 0.5,   radius: 0.88 },
  { id: 'pen_3', colorIndex: 3, name: 'みどり', color: 0x22c55e, x: -1.1, z: 1.8,   radius: 0.88 },
  { id: 'pen_4', colorIndex: 4, name: 'みずいろ', color: 0x38bdf8, x: 3.2,  z: 4.4,   radius: 0.88 },
  { id: 'pen_5', colorIndex: 5, name: 'むらさき', color: 0xa855f7, x: -8.5, z: 11.4,  radius: 0.82 },
  { id: 'pen_6', colorIndex: 6, name: 'ピンク', color: 0xec4899, x: 6.3,  z: 11.4,  radius: 0.82 },
];

// Highway ETC Ramp Entrance Trigger & 3D Elevated Spline Path
export const HIGHWAY_RAMP = {
  entryX: 6.65,
  entryZ: 1.8,
  entryHalfW: 1.35,
  entryHalfZ: 1.3,
  minUpwardSpeed: 5.0,
  // 3D waypoints (x, y, z) for elevated expressway loop -> returns right to left inlane!
  waypoints: [
    { x: 6.65, y: 0.62, z: 1.6 },
    { x: 7.05, y: 1.55, z: -3.2 },
    { x: 6.9,  y: 2.75, z: -10.0 },
    { x: 5.5,  y: 3.15, z: -14.8 },
    { x: 1.2,  y: 3.15, z: -17.1 },
    { x: -4.8, y: 2.95, z: -16.6 },
    { x: -8.6, y: 2.45, z: -12.6 },
    { x: -9.9, y: 1.85, z: -5.5 },
    { x: -9.6, y: 1.25, z: 2.8 },
    { x: -8.5, y: 0.62, z: 9.8 }, // cleanly lands into left inlane!
  ],
};

// Outlane Kickbacks (generous auto-save boosters on both left and right outlanes!)
export const KICKBACKS = [
  { id: 'kb_left',  side: 'left',  x: -10.42, z: 15.8, radius: 0.92, label: 'TNTセーブ!' },
  { id: 'kb_right', side: 'right', x: 8.22,   z: 15.8, radius: 0.92, label: 'ETCセーブ!' },
];

// Center Pop-up Save Post (rises during Ball Save, Fever, or High Combo!)
export const SAVE_POST = {
  x: -1.1,
  z: 18.0,
  radius: 0.56,
};

// Moving Minecraft Gold Minecart Target patrolling the open center zone!
export const MOVING_MINECART = {
  id: 'mc_minecart',
  centerX: -1.1,
  amplitude: 3.2,
  z: 4.8,
  radius: 0.88,
  speed: 1.25,
  bounce: 24.5,
  points: 6000,
};

// Rainbow Colored-Pencil Spinner along the upper-left orbit lane!
export const PENCIL_SPINNER = {
  id: 'pencil_spinner',
  x: -7.8,
  z: -5.2,
  radius: 1.2,
};

export const PENCIL_PALETTE = [
  0xef4444, // red
  0xf97316, // orange
  0xfacc15, // yellow
  0x22c55e, // green
  0x38bdf8, // sky blue
  0x8b5cf6, // violet
  0xec4899, // pink
];
