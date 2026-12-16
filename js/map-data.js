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

// Randomized, deterministic layout: every participant regenerates the same arena
// from the host's mapSeed, without a database or external room service.
export const WORLD_LIMIT = 34;

function makeRng(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const WORLD_LAYOUT_CACHE = new Map();

export function generateWorldLayout(mapId = 'neon', seed = 1) {
  const cacheKey = `${mapId}:${Number(seed) >>> 0}`;
  if (WORLD_LAYOUT_CACHE.has(cacheKey)) return WORLD_LAYOUT_CACHE.get(cacheKey);
  const random = makeRng((Number(seed) >>> 0) ^ (Object.keys(MAPS).indexOf(mapId) + 1) * 0x45d9f3b);
  const obstacles = [];
  const obstacleSets = {
    neon: ['wall','crystal','pillar','crate','ramp','obelisk'],
    toxic: ['pillar','crystal','ramp','crate','obelisk'],
    candy: ['crate','ramp','pillar','wall','obelisk'],
    crystal: ['crystal','pillar','wall','ramp','obelisk']
  };
  const types = obstacleSets[mapId] || obstacleSets.neon;
  let attempts = 0;
  while (obstacles.length < 34 && attempts++ < 1800) {
    const x = -29 + random() * 58;
    const z = -29 + random() * 58;
    const w = 2.0 + random() * 4.4;
    const d = 1.15 + random() * 3.2;
    const h = 1.35 + random() * 4.1;
    // Preserve a clear route from the spawn balcony and a central crossroads.
    if (Math.hypot(x, z) < 7.2) continue;
    if (z > 23 && Math.abs(x) < 10.5) continue;
    if (obstacles.some(item => Math.abs(item.x - x) < (item.w + w) * .5 + 2.1 && Math.abs(item.z - z) < (item.d + d) * .5 + 2.1)) continue;
    obstacles.push({ x, z, w, d, h, type: types[Math.floor(random() * types.length)], spin: random() * Math.PI * 2, tilt: (random() > .5 ? 1 : -1) * (.16 + random() * .24) });
  }

  // Twelve rare shards per round. They spawn around the outer map, well away
  // from the spawn balcony, with long gaps and positions near cover/choke points.
  const shards = [];
  attempts = 0;
  while (shards.length < 12 && attempts++ < 8000) {
    const angle = random() * Math.PI * 2;
    const radius = 22.5 + random() * 9.4;
    const x = Math.max(-32, Math.min(32, Math.cos(angle) * radius));
    const z = Math.max(-32, Math.min(32, Math.sin(angle) * radius));
    if (Math.hypot(x, z - 27) < 19.5) continue;
    if (shards.some(point => Math.hypot(point.x - x, point.z - z) < 8.1)) continue;
    const clearance = Math.min(...obstacles.map(item => {
      const dx = Math.max(0, Math.abs(x - item.x) - item.w * .5);
      const dz = Math.max(0, Math.abs(z - item.z) - item.d * .5);
      return Math.hypot(dx, dz);
    }));
    // Most points sit close to obstacles, forcing players to navigate around them.
    if (clearance < 1.65 || clearance > 8.5) continue;
    const raised = shards.length % 4 === 1;
    shards.push({ x: Number(x.toFixed(2)), z: Number(z.toFixed(2)), y: raised ? .58 : 0 });
  }
  // A deterministic grid fallback guarantees twelve reachable but remote items.
  for (let ring = 24; shards.length < 12 && ring <= 31; ring += 1.25) {
    for (let index = 0; index < 48 && shards.length < 12; index++) {
      const angle = index / 48 * Math.PI * 2 + .137;
      const x = Number((Math.cos(angle) * ring).toFixed(2));
      const z = Number((Math.sin(angle) * ring).toFixed(2));
      if (Math.hypot(x, z - 27) < 19.5) continue;
      if (shards.some(point => Math.hypot(point.x - x, point.z - z) < 7.2)) continue;
      if (obstacles.some(item => Math.abs(x-item.x) < item.w*.5+1.3 && Math.abs(z-item.z) < item.d*.5+1.3)) continue;
      shards.push({ x, z, y: shards.length % 4 === 1 ? .58 : 0 });
    }
  }
  const layout = { mapId, seed: Number(seed) >>> 0, obstacles, shards };
  WORLD_LAYOUT_CACHE.set(cacheKey, layout);
  if (WORLD_LAYOUT_CACHE.size > 36) WORLD_LAYOUT_CACHE.delete(WORLD_LAYOUT_CACHE.keys().next().value);
  return layout;
}

export function isLayoutBlocked(x, z, mapId, seed, playerY = 0) {
  if (Math.abs(x) > WORLD_LIMIT - .8 || Math.abs(z) > WORLD_LIMIT - .8) return true;
  return generateWorldLayout(mapId, seed).obstacles.some(item => {
    if (playerY > item.h + .15) return false;
    return Math.abs(x - item.x) < item.w * .5 + .46 && Math.abs(z - item.z) < item.d * .5 + .46;
  });
}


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
  CORRUPTION_WALLS: [
    { x: -10, z: 0, w: 1.1, d: 13, h: 3.2 }, { x: 10, z: 0, w: 1.1, d: 13, h: 3.2 },
    { x: 0, z: -10, w: 13, d: 1.1, h: 3.2 }, { x: 0, z: 10, w: 13, d: 1.1, h: 3.2 }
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

export function getShardPosition(baseX, baseZ, eventName, eventSeed = 0, mapId = null, mapSeed = 0) {
  let candidate = { x: baseX, z: baseZ };
  if (eventName === 'CRYSTAL_SHIFT') {
    candidate = eventSeed & 1 ? { x: baseZ, z: -baseX } : { x: -baseZ, z: baseX };
  } else if (eventName === 'PIXEL_STORM') {
    const wobble = ((eventSeed >>> 4) % 100) / 100;
    candidate = {
      x: Math.max(-WORLD_LIMIT + 2, Math.min(WORLD_LIMIT - 2, baseX + Math.sin(wobble * 6.28 + baseZ) * 1.4)),
      z: Math.max(-WORLD_LIMIT + 2, Math.min(WORLD_LIMIT - 2, baseZ + Math.cos(wobble * 6.28 + baseX) * 1.4))
    };
  } else if (eventName === 'CRYSTAL_ORBIT') {
    const angle = ((eventSeed >>> 3) % 628) / 100;
    const c = Math.cos(angle), s = Math.sin(angle);
    candidate = { x: baseX * c - baseZ * s, z: baseX * s + baseZ * c };
  }

  // A bug event may move an item, but it must never bury it inside a wall or
  // send it outside the arena. Try small angular alternatives before fallback.
  if (mapId && isLayoutBlocked(candidate.x, candidate.z, mapId, mapSeed, 0)) {
    const baseAngle = Math.atan2(baseZ, baseX);
    const radius = Math.hypot(baseX, baseZ);
    const offsets = [0.12, -0.12, 0.24, -0.24, 0.38, -0.38, 0.55, -0.55, 0.8, -0.8];
    for (const offset of offsets) {
      const x = Math.cos(baseAngle + offset) * radius;
      const z = Math.sin(baseAngle + offset) * radius;
      if (!isLayoutBlocked(x, z, mapId, mapSeed, 0)) { candidate = { x, z }; break; }
    }
    if (isLayoutBlocked(candidate.x, candidate.z, mapId, mapSeed, 0)) candidate = { x: baseX, z: baseZ };
  }
  return candidate;
}
