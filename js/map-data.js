// Shared world definitions. Host and clients use the same seeded transformations.
export const MAPS = {
  neon: {
    label: 'NEXUS NEON',
    subtitle: 'Plataformas suspensas e energia instável',
    background: 0x080c1a,
    fog: 0x080c1a,
    floor: 0x151d38,
    inset: 0x1b2746,
    accent: 0x43edda,
    accent2: 0xff579d,
    shard: 0x9bfff0
  },
  toxic: {
    label: 'JARDIM TÓXICO',
    subtitle: 'Ruínas cobertas por energia verde',
    background: 0x071713,
    fog: 0x0b2019,
    floor: 0x172d2a,
    inset: 0x24473a,
    accent: 0x8cff70,
    accent2: 0xffd166,
    shard: 0xb8ff76
  },
  candy: {
    label: 'FÁBRICA DOCE',
    subtitle: 'Engrenagens, tubos e plataformas coloridas',
    background: 0x17102b,
    fog: 0x1d1634,
    floor: 0x2b2448,
    inset: 0x3a315d,
    accent: 0x78dfff,
    accent2: 0xff7fb5,
    shard: 0xffe8a6
  },
  crystal: {
    label: 'VALE DE CRISTAL',
    subtitle: 'Monólitos brilhantes e pontes quebradas',
    background: 0x0b1028,
    fog: 0x151d3e,
    floor: 0x202c50,
    inset: 0x2c3c69,
    accent: 0x9b8dff,
    accent2: 0x64f1df,
    shard: 0xd0c8ff
  }
};
export const MAP_IDS = Object.keys(MAPS);

export const SHARD_POSITIONS = [
  [-14,-8],[-11,-13],[-7,-12],[-3,-14],[2,-13],[7,-13],[12,-10],[14,-4],
  [-14,-2],[-10,-5],[-6,-7],[-2,-9],[3,-8],[8,-7],[13,-1],
  [-13,4],[-9,2],[-5,1],[-1,4],[4,2],[9,4],[14,7],
  [-13,10],[-9,12],[-4,13],[1,12],[6,13],[11,12],
  [-12,7],[-7,8],[-3,9],[3,8],[7,9],[12,9],
  [-10,-14],[0,-4],[5,-3],[10,-12],[-5,-13],[0,0],[5,12],[14,11]
];

// x/z are arena coordinates; w/d are footprints and h is height.
export const EVENT_BOXES = {
  WALLS_RISE: [
    { x: 0, z: -6.3, w: 9.4, d: .8, h: 2.7 }, { x: 0, z: 6.3, w: 9.4, d: .8, h: 2.7 },
    { x: -6.3, z: 0, w: .8, d: 7.5, h: 2.7 }, { x: 6.3, z: 0, w: .8, d: 7.5, h: 2.7 }
  ],
  SLIDING_GATES: [
    { x: -5.2, z: 0, w: 1, d: 9.2, h: 2.8, motion: 'x', amplitude: 4.1, speed: 1.25, phase: 0 },
    { x: 5.2, z: 0, w: 1, d: 9.2, h: 2.8, motion: 'x', amplitude: 4.1, speed: 1.25, phase: Math.PI }
  ],
  POPUP_PLATFORMS: [
    { x: -8.2, z: -8.2, w: 3.2, d: 3.2, h: 1.9, rise: true }, { x: 8.2, z: -8.2, w: 3.2, d: 3.2, h: 1.9, rise: true },
    { x: -8.2, z: 8.2, w: 3.2, d: 3.2, h: 1.9, rise: true }, { x: 8.2, z: 8.2, w: 3.2, d: 3.2, h: 1.9, rise: true }
  ],
  DARK_MAZE: [
    { x: -5.7, z: -2.6, w: .85, d: 9.5, h: 2.65 }, { x: 5.7, z: 2.6, w: .85, d: 9.5, h: 2.65 },
    { x: -1.5, z: 7.2, w: 7.2, d: .85, h: 2.65 }, { x: 1.5, z: -7.2, w: 7.2, d: .85, h: 2.65 }
  ],
  MOVING_ISLANDS: [
    { x: -8, z: -4, w: 3.3, d: 3.3, h: 1.6, motion: 'x', amplitude: 2.3, speed: .9, phase: 0 },
    { x: 8, z: 4, w: 3.3, d: 3.3, h: 1.6, motion: 'x', amplitude: 2.3, speed: .9, phase: Math.PI },
    { x: -4, z: 9, w: 3, d: 3, h: 1.3, motion: 'z', amplitude: 2.2, speed: 1.05, phase: 1 },
    { x: 4, z: -9, w: 3, d: 3, h: 1.3, motion: 'z', amplitude: 2.2, speed: 1.05, phase: 2 }
  ],
  LASER_SWEEP: [
    { x: 0, z: -5.2, w: 27, d: .32, h: 1.5, motion: 'z', amplitude: 7, speed: 1.45, phase: 0 },
    { x: 0, z: 5.2, w: 27, d: .32, h: 1.5, motion: 'z', amplitude: 7, speed: 1.45, phase: Math.PI }
  ],
  PULSE_PILLARS: [
    { x: -8, z: -8, w: 1.8, d: 1.8, h: 3.4, pulse: true, phase: 0 }, { x: 8, z: -8, w: 1.8, d: 1.8, h: 3.4, pulse: true, phase: 1.4 },
    { x: -8, z: 8, w: 1.8, d: 1.8, h: 3.4, pulse: true, phase: 2.8 }, { x: 8, z: 8, w: 1.8, d: 1.8, h: 3.4, pulse: true, phase: 4.2 }
  ],
  RING_CLOSING: [
    { x: 0, z: -12, w: 22, d: .7, h: 2.4, inward: 'north' }, { x: 0, z: 12, w: 22, d: .7, h: 2.4, inward: 'south' },
    { x: -12, z: 0, w: .7, d: 22, h: 2.4, inward: 'west' }, { x: 12, z: 0, w: .7, d: 22, h: 2.4, inward: 'east' }
  ],
  FALLING_BLOCKS: [
    { x: -10, z: -3, w: 2.5, d: 2.5, h: 2.7, drop: true, phase: 0 }, { x: 10, z: -3, w: 2.5, d: 2.5, h: 2.7, drop: true, phase: 1.3 },
    { x: -10, z: 3, w: 2.5, d: 2.5, h: 2.7, drop: true, phase: 2.6 }, { x: 10, z: 3, w: 2.5, d: 2.5, h: 2.7, drop: true, phase: 3.9 }
  ]
};

export const HOLE_POSITIONS = [
  { x: -10.5, z: -6.5, radius: 1.45 }, { x: 10.5, z: -6.5, radius: 1.45 },
  { x: -10.5, z: 6.5, radius: 1.45 }, { x: 10.5, z: 6.5, radius: 1.45 }
];
export const TELEPORT_PADS = [
  { x: -12.5, z: 0, pair: 1 }, { x: 12.5, z: 0, pair: 0 }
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
    const seedPhase = ((eventSeed >>> 2) % 628) / 100;
    if (definition.motion === 'x') box.x += Math.sin(elapsedSeconds * definition.speed + definition.phase + seedPhase) * definition.amplitude;
    if (definition.motion === 'z') box.z += Math.sin(elapsedSeconds * definition.speed + definition.phase + seedPhase) * definition.amplitude;
    if (definition.rise) box.h *= smoothStep((elapsedSeconds - index * .17) / .75);
    if (definition.pulse) box.h *= .2 + .8 * Math.max(0, Math.sin(elapsedSeconds * 2.3 + definition.phase));
    if (definition.drop) box.h *= smoothStep(1 - Math.max(0, Math.sin(elapsedSeconds * 2.1 + definition.phase)));
    if (definition.inward) {
      const step = Math.min(1, elapsedSeconds / 7.5);
      const distance = 12 - step * 7.8;
      if (definition.inward === 'north') box.z = -distance;
      if (definition.inward === 'south') box.z = distance;
      if (definition.inward === 'west') box.x = -distance;
      if (definition.inward === 'east') box.x = distance;
    }
    return box;
  });
}

export function isMapBlocked(x, z, eventName, elapsedSeconds = 0, playerY = 0, eventSeed = 0) {
  return getEventBoxes(eventName, elapsedSeconds, eventSeed).some(box => {
    if (box.h < .35 || playerY > box.h + .2) return false;
    return Math.abs(x - box.x) < box.w / 2 + .48 && Math.abs(z - box.z) < box.d / 2 + .48;
  });
}

export function isInMapHazard(x, z, eventName) {
  if (eventName !== 'FLOOR_HOLES') return false;
  return HOLE_POSITIONS.some(hole => {
    const dx = x - hole.x, dz = z - hole.z;
    return dx * dx + dz * dz < hole.radius * hole.radius;
  });
}

export function getShardPosition(baseX, baseZ, eventName, eventSeed = 0) {
  if (eventName === 'CRYSTAL_SHIFT') return eventSeed & 1 ? { x: baseZ, z: -baseX } : { x: -baseZ, z: baseX };
  if (eventName === 'CRYSTAL_ORBIT') {
    const angle = ((eventSeed >>> 3) % 628) / 100;
    const c = Math.cos(angle), s = Math.sin(angle);
    return { x: baseX * c - baseZ * s, z: baseX * s + baseZ * c };
  }
  return { x: baseX, z: baseZ };
}
