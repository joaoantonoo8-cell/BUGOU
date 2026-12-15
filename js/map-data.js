// Shared arena data: the host and every client use the same layouts and collision rules.
export const SHARD_POSITIONS = [
  [-14,-8],[-11,-13],[-7,-12],[-3,-14],[2,-13],[7,-13],[12,-10],[14,-4],
  [-14,-2],[-10,-5],[-6,-7],[-2,-9],[3,-8],[8,-7],[13,-1],
  [-13,4],[-9,2],[-5,1],[-1,4],[4,2],[9,4],[14,7],
  [-13,10],[-9,12],[-4,13],[1,12],[6,13],[11,12],
  [-12,7],[-7,8],[-3,9],[3,8],[7,9],[12,9],
  [-10,-14],[0,-4],[5,-3],[10,-12],[-5,-13],[0,0],[5,12],[14,11]
];

// x/z are arena coordinates; w/d are footprint dimensions and h is wall height.
export const EVENT_BOXES = {
  WALLS_RISE: [
    { x: 0, z: -6.3, w: 9.4, d: .8, h: 2.7 },
    { x: 0, z: 6.3, w: 9.4, d: .8, h: 2.7 },
    { x: -6.3, z: 0, w: .8, d: 7.5, h: 2.7 },
    { x: 6.3, z: 0, w: .8, d: 7.5, h: 2.7 }
  ],
  SLIDING_GATES: [
    { x: -5.2, z: 0, w: 1, d: 9.2, h: 2.8, motion: 'x', amplitude: 4.1, speed: 1.25, phase: 0 },
    { x: 5.2, z: 0, w: 1, d: 9.2, h: 2.8, motion: 'x', amplitude: 4.1, speed: 1.25, phase: Math.PI }
  ],
  POPUP_PLATFORMS: [
    { x: -8.2, z: -8.2, w: 3.2, d: 3.2, h: 1.9, rise: true },
    { x: 8.2, z: -8.2, w: 3.2, d: 3.2, h: 1.9, rise: true },
    { x: -8.2, z: 8.2, w: 3.2, d: 3.2, h: 1.9, rise: true },
    { x: 8.2, z: 8.2, w: 3.2, d: 3.2, h: 1.9, rise: true }
  ],
  DARK_MAZE: [
    { x: -5.7, z: -2.6, w: .85, d: 9.5, h: 2.65 },
    { x: 5.7, z: 2.6, w: .85, d: 9.5, h: 2.65 },
    { x: -1.5, z: 7.2, w: 7.2, d: .85, h: 2.65 },
    { x: 1.5, z: -7.2, w: 7.2, d: .85, h: 2.65 }
  ]
};

export const HOLE_POSITIONS = [
  { x: -10.5, z: -6.5, radius: 1.45 },
  { x: 10.5, z: -6.5, radius: 1.45 },
  { x: -10.5, z: 6.5, radius: 1.45 },
  { x: 10.5, z: 6.5, radius: 1.45 }
];

const smoothStep = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function getEventBoxes(eventName, elapsedSeconds = 0, eventSeed = 0) {
  const definitions = EVENT_BOXES[eventName];
  if (!definitions) return [];
  return definitions.map((definition, index) => {
    const box = { ...definition };
    if (definition.motion === 'x') {
      const direction = eventSeed & 1 ? 1 : -1;
      const seedPhase = ((eventSeed >>> 2) % 628) / 100;
      box.x += Math.sin(elapsedSeconds * definition.speed * direction + definition.phase + seedPhase) * definition.amplitude;
    }
    if (definition.rise) {
      const stagger = index * .17;
      box.h *= smoothStep((elapsedSeconds - stagger) / .75);
    }
    return box;
  });
}

export function isMapBlocked(x, z, eventName, elapsedSeconds = 0, playerY = 0, eventSeed = 0) {
  return getEventBoxes(eventName, elapsedSeconds, eventSeed).some(box => {
    if (box.h < .35 || playerY > box.h + .18) return false;
    return Math.abs(x - box.x) < box.w / 2 + .48 && Math.abs(z - box.z) < box.d / 2 + .48;
  });
}

export function isInMapHazard(x, z, eventName) {
  if (eventName !== 'FLOOR_HOLES') return false;
  return HOLE_POSITIONS.some(hole => {
    const dx = x - hole.x;
    const dz = z - hole.z;
    return dx * dx + dz * dz < hole.radius * hole.radius;
  });
}

export function getShardPosition(baseX, baseZ, eventName, eventSeed = 0) {
  // The crystal field rotates a quarter-turn; the seed chooses its direction.
  if (eventName === 'CRYSTAL_SHIFT') return eventSeed & 1 ? { x: baseZ, z: -baseX } : { x: -baseZ, z: baseX };
  return { x: baseX, z: baseZ };
}
