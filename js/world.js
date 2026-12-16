import { SHARD_POSITIONS, EVENT_BOXES, HOLE_POSITIONS, TELEPORT_PADS, MAPS, generateWorldLayout, getEventBoxes, getShardPosition } from './map-data.js?v=2.6.0';

const THREE = await (async () => {
  try { return await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'); }
  catch { return await import('https://unpkg.com/three@0.160.0/build/three.module.js'); }
})();

let GLTFLoaderClass = null;
try {
  ({ GLTFLoader: GLTFLoaderClass } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'));
} catch (firstError) {
  try { ({ GLTFLoader: GLTFLoaderClass } = await import('https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js')); }
  catch (secondError) { console.warn('BUGOU?!: GLTFLoader indisponível; usando avatares procedurais.', secondError); }
}

const AVATAR_META = {
  bot: { label: 'Bot', color: 0x62eadc },
  slime: { label: 'Geleca', color: 0x8dec6e },
  cat: { label: 'Gato', color: 0xffad73 },
  ghost: { label: 'Fantasma', color: 0xc7d5ff },
  alien: { label: 'Alien', color: 0xb99bff },
  cube: { label: 'Cubo', color: 0x77baff },
  fox: { label: 'Raposa', color: 0xff835e },
  orb: { label: 'Orbe', color: 0xed8dff }
};

const mat = (color, roughness = .55, metalness = .12, emissive = 0x000000, intensity = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });

export class BugouWorld {
  constructor(canvas, mapId = 'neon', mapSeed = 0) {
    this.canvas = canvas;
    this.mapId = 'neon';
    this.mapSeed = 0;
    this.layout = generateWorldLayout(mapId, Number(mapSeed) >>> 0);
    this.themeGroup = null;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080c1a);
    this.scene.fog = new THREE.Fog(0x080c1a, 48, 138);
    this.camera = new THREE.PerspectiveCamera(this.isMobile() ? 64 : 54, 1, .1, 220);
    this.camera.position.set(0, 11, 15);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.isMobile(), alpha: false, powerPreference: this.isMobile() ? 'low-power' : 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile() ? 1 : 1.6));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isMobile();
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.players = new Map();
    this.avatarTemplates = new Map();
    this.avatarLoader = GLTFLoaderClass ? new GLTFLoaderClass() : null;
    this.shards = [];
    this.shardState = [];
    this.eventGroups = new Map();
    this.eventDecorations = new Map();
    this.decorations = [];
    this.cameraLook = new THREE.Vector3();
    this.localTarget = new THREE.Vector3();
    this.clock = new THREE.Clock();
    this.eventName = '';
    this.buildLights();
    this.buildArena();
    this.setMap(mapId, mapSeed);
    this.buildEventVisuals();
    this.buildShards();
    this.buildAtmosphere();
    this.loadAvatarTemplates();
    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler, { passive: true });
    window.addEventListener('orientationchange', this.resizeHandler, { passive: true });
    window.visualViewport?.addEventListener('resize', this.resizeHandler, { passive: true });
    if ('ResizeObserver' in window) {
      this.resizeObserver = new ResizeObserver(this.resizeHandler);
      this.resizeObserver.observe(canvas.parentElement || canvas);
    }
  }

  isMobile() {
    return matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x9db7ff, 0x15182b, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-10, 19, 11);
    key.castShadow = this.renderer.shadowMap.enabled;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -24; key.shadow.camera.right = 24;
    key.shadow.camera.top = 24; key.shadow.camera.bottom = -24;
    this.scene.add(key);
    const cyan = new THREE.PointLight(0x36f2dc, 46, 42); cyan.position.set(-13, 5, -9); this.scene.add(cyan);
    const pink = new THREE.PointLight(0xff4c9b, 39, 40); pink.position.set(14, 6, 10); this.scene.add(pink);
    const violet = new THREE.PointLight(0x7a74ff, 22, 33); violet.position.set(0, 10, -16); this.scene.add(violet);
  }

  buildArena() {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(72, .8, 72), mat(0x151d38, .68, .34));
    floor.position.y = -.55; floor.receiveShadow = true; this.scene.add(floor); this.floorMesh = floor;
    const inset = new THREE.Mesh(new THREE.BoxGeometry(68.2, .05, 68.2), mat(0x1b2746, .45, .4));
    inset.position.y = -.1; this.scene.add(inset); this.insetMesh = inset;

    const grid = new THREE.GridHelper(68, 68, 0x54e8dd, 0x303d62);
    grid.position.y = -.055; grid.material.transparent = true; grid.material.opacity = .36; this.scene.add(grid);

    const edgeCyan = mat(0x43edda, .25, .55, 0x0d776d, 1.8);
    const edgePink = mat(0xff579d, .28, .48, 0x7b1742, 1.7);
    for (const [x, z, sx, sz, material] of [
      [0, -35.5, 72, .24, edgeCyan], [0, 35.5, 72, .24, edgePink],
      [-35.5, 0, .24, 72, edgePink], [35.5, 0, .24, 72, edgeCyan]
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, .22, sz), material);
      rail.position.set(x, -.04, z); this.scene.add(rail);
    }

    // Raised center dais and short ramps give the arena a readable silhouette.
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.55, .72, 8), mat(0x26345c, .48, .36));
    dais.position.set(0, -.12, 0); dais.rotation.y = Math.PI / 8; dais.receiveShadow = true; dais.castShadow = true; this.scene.add(dais);
    const daisRing = new THREE.Mesh(new THREE.TorusGeometry(5.28, .1, 10, 64), new THREE.MeshBasicMaterial({ color: 0x64f1df }));
    daisRing.rotation.x = Math.PI / 2; daisRing.position.y = .27; this.scene.add(daisRing);

    const pillarMat = mat(0x28345a, .4, .46, 0x18214a, .55);
    const positions = [[-13,-13],[13,-13],[-13,13],[13,13],[-15,0],[15,0],[0,-15],[0,15],[-8,0],[8,0]];
    positions.forEach(([x,z], i) => {
      const h = 2.9 + (i % 3) * .6;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.72,.86,.28,8), mat(0x38466f,.4,.55));
      base.position.set(x,.06,z); this.scene.add(base);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(.85,h,.85), pillarMat);
      pillar.position.set(x,h/2+.12,z); pillar.castShadow = true; pillar.receiveShadow = true; this.scene.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.08,.12,1.08), i % 2 ? edgePink : edgeCyan);
      cap.position.set(x,h+.12,z); this.scene.add(cap);
      const band = new THREE.Mesh(new THREE.TorusGeometry(.66,.045,8,24), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff5b9b : 0x63f1dc }));
      band.rotation.x = Math.PI/2; band.position.set(x,.31,z); this.scene.add(band);
    });

    // Floating gate structures in the distance.
    const archMat = mat(0x53618e, .35, .52, 0x303f75, .8);
    for (const x of [-8, 8]) {
      const postA = new THREE.Mesh(new THREE.BoxGeometry(.35,5.6,.35), archMat); postA.position.set(x,2.7,-16.1); this.scene.add(postA);
      const postB = postA.clone(); postB.position.x = x + 3; this.scene.add(postB);
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.6,.35,.35), x < 0 ? edgeCyan : edgePink); top.position.set(x+1.5,5.5,-16.1); this.scene.add(top);
    }

    const centreMarker = new THREE.Mesh(new THREE.TorusGeometry(1.65,.035,8,64), new THREE.MeshBasicMaterial({ color: 0xffe17b }));
    centreMarker.rotation.x = Math.PI/2; centreMarker.position.y = .34; this.scene.add(centreMarker);
    const centreDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.38,1.38,.08,48), mat(0x1b2949,.32,.5,0x111f48,.5));
    centreDisc.position.y = .28; this.scene.add(centreDisc);
    this.decorations.push({ mesh: centreMarker, spin: .16 });

    // Small light pylons add scale and depth without external model files.
    for (let i=0;i<18;i++) {
      const a = i / 18 * Math.PI * 2;
      const x = Math.cos(a) * 18.5, z = Math.sin(a) * 18.5;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(.13,.2,1.5,6), mat(0x425178,.45,.34,0x273f77,.55));
      pylon.position.set(x,.3,z); this.scene.add(pylon);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.19,10,8), new THREE.MeshBasicMaterial({ color: i%2 ? 0xff579d : 0x63f1dc }));
      bulb.position.set(x,1.12,z); this.scene.add(bulb);
    }
  }

  setMap(mapId = 'neon', mapSeed = 0) {
    const selected = MAPS[mapId] ? mapId : 'neon';
    const normalizedSeed = Number(mapSeed) >>> 0;
    if (this.mapId === selected && this.mapSeed === normalizedSeed && this.themeGroup) return;
    if (this.themeGroup) {
      this.decorations = this.decorations.filter(item => item.mesh?.parent !== this.themeGroup);
      this.scene.remove(this.themeGroup);
      this.themeGroup.traverse(object => {
        object.geometry?.dispose();
        if (object.material) {
          if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
          else object.material.dispose();
        }
      });
    }
    this.mapId = selected;
    this.mapSeed = normalizedSeed;
    this.layout = generateWorldLayout(selected, normalizedSeed);
    const theme = MAPS[selected];
    this.scene.background.setHex(theme.background);
    this.scene.fog.color.setHex(theme.fog);
    this.floorMesh.material.color.setHex(theme.floor);
    this.insetMesh.material.color.setHex(theme.inset);
    this.themeGroup = new THREE.Group();
    const solid = color => mat(color, .38, .32, color, .42);
    const glow = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.35, roughness: .22, metalness: .28 });
    const addMesh = (geometry, material, x, y, z, scale = null, rotation = null) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x,y,z);
      if (scale) mesh.scale.set(...scale);
      if (rotation) mesh.rotation.set(...rotation);
      mesh.castShadow = this.renderer.shadowMap.enabled;
      mesh.receiveShadow = true;
      this.themeGroup.add(mesh);
      return mesh;
    };
    if (selected === 'toxic') {
      const trunk = solid(0x66523e), cap = solid(0x68b951), capGlow = glow(theme.accent);
      for (let i=0;i<8;i++) {
        const a = i / 8 * Math.PI * 2;
        const x = Math.cos(a) * 13.2, z = Math.sin(a) * 13.2;
        addMesh(new THREE.CylinderGeometry(.2,.33,1.65,7), trunk, x,.78,z);
        addMesh(new THREE.SphereGeometry(.95,10,8), i%2 ? cap : capGlow, x,1.85,z,[1,.6,1]);
        addMesh(new THREE.SphereGeometry(.18,8,6), glow(0xc7ff76), x-.34,1.88,z-.38);
      }
      for (const [x,z] of [[-5,-11],[6,-10],[-11,5],[10,7]]) {
        const pool = addMesh(new THREE.CylinderGeometry(2.05,2.05,.035,32), new THREE.MeshBasicMaterial({ color:0x6afc8c, transparent:true, opacity:.36 }), x,.015,z);
        pool.rotation.y = .2;
        addMesh(new THREE.TorusGeometry(2.05,.06,7,36), glow(0x91ff78),x,.04,z,[1,1,.82]);
      }
    } else if (selected === 'candy') {
      const stripeA = solid(0xff79b5), stripeB = solid(0x77dcff), white = solid(0xfff1d9);
      for (let i=0;i<10;i++) {
        const a=i/10*Math.PI*2, x=Math.cos(a)*14.3, z=Math.sin(a)*14.3;
        addMesh(new THREE.CylinderGeometry(.24,.3,3.6,10), i%2?stripeA:stripeB,x,1.8,z);
        addMesh(new THREE.TorusGeometry(.42,.085,8,24), white,x,2.15,z,[1,1,1],[Math.PI/2,0,0]);
        addMesh(new THREE.SphereGeometry(.35,10,8), glow(i%2?theme.accent:theme.accent2),x,3.72,z);
      }
      for (const x of [-9,9]) {
        const gear = addMesh(new THREE.TorusGeometry(2.05,.18,8,12), glow(theme.accent),x,1.8,-11,[1,1,1],[Math.PI/2,0,0]);
        gear.name='factory-gear';
        for (let i=0;i<8;i++) {
          const a=i/8*Math.PI*2;
          addMesh(new THREE.BoxGeometry(.4,.55,.55),white,x+Math.cos(a)*2.1,1.8+Math.sin(a)*2.1,-11);
        }
      }
    } else if (selected === 'crystal') {
      const crystalA=glow(theme.accent), crystalB=glow(theme.accent2), base=solid(0x34466d);
      for (let i=0;i<12;i++) {
        const a=i/12*Math.PI*2, x=Math.cos(a)*13.6,z=Math.sin(a)*13.6,h=2.2+(i%4)*.55;
        addMesh(new THREE.CylinderGeometry(.12,.72,h,6,1),base,x,h/2,z,[1,1,1],[0,a,0]);
        addMesh(new THREE.ConeGeometry(.72,h,6),i%2?crystalA:crystalB,x,h+.2,z,[.8,1,.8],[0,a,0]);
      }
      for (const [x,z] of [[-7,-7],[7,-7],[-7,7],[7,7]]) {
        addMesh(new THREE.CylinderGeometry(1.25,1.55,.5,6),base,x,.18,z,[1,1,1],[0,.3,0]);
        addMesh(new THREE.OctahedronGeometry(1.12,1),glow(theme.accent2),x,1.15,z,[.85,1.7,.85],[.2,.4,.1]);
      }
    } else {
      const trim=glow(theme.accent), trim2=glow(theme.accent2);
      for (let i=0;i<6;i++) {
        const a=i/6*Math.PI*2, x=Math.cos(a)*13.6, z=Math.sin(a)*13.6;
        addMesh(new THREE.TorusGeometry(1.25,.075,8,32),i%2?trim:trim2,x,2.3,z,[1,1,1],[Math.PI/2,0,0]);
        addMesh(new THREE.BoxGeometry(.65,.65,.65),solid(0x293a61),x,1.05,z,[1,1,1],[.35,.35,.35]);
      }
    }

    // Seeded obstacle course: a different, larger route layout every round.
    const obstacleBody = solid(selected === 'toxic' ? 0x435d45 : selected === 'candy' ? 0x625177 : selected === 'crystal' ? 0x40507b : 0x344467);
    const obstacleGlow = glow(theme.accent);
    const obstacleAccent = glow(theme.accent2);
    for (const [index, obstacle] of this.layout.obstacles.entries()) {
      let geometry;
      if (obstacle.type === 'crystal') geometry = new THREE.OctahedronGeometry(Math.max(obstacle.w, obstacle.d) * .58, 1);
      else if (obstacle.type === 'pillar') geometry = new THREE.CylinderGeometry(obstacle.w * .42, obstacle.w * .62, obstacle.h, 7);
      else if (obstacle.type === 'obelisk') geometry = new THREE.ConeGeometry(Math.max(obstacle.w, obstacle.d) * .58, obstacle.h, 5);
      else if (obstacle.type === 'ramp') geometry = new THREE.BoxGeometry(obstacle.w, obstacle.h, obstacle.d);
      else geometry = new THREE.BoxGeometry(obstacle.w, obstacle.h, obstacle.d);
      const body = new THREE.Mesh(geometry, obstacle.type === 'crystal' ? obstacleGlow : obstacleBody);
      body.position.set(obstacle.x, obstacle.h * .5 - .06, obstacle.z);
      body.rotation.y = obstacle.spin;
      if (obstacle.type === 'ramp') body.rotation.z = obstacle.tilt || .18;
      if (obstacle.type === 'obelisk') body.rotation.x = .08;
      body.castShadow = this.renderer.shadowMap.enabled;
      body.receiveShadow = true;
      this.themeGroup.add(body);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(Math.max(.5, obstacle.w * .76), .09, Math.max(.18, obstacle.d * .76)), obstacleAccent);
      stripe.position.set(obstacle.x, obstacle.h + .01, obstacle.z);
      stripe.rotation.y = obstacle.spin;
      this.themeGroup.add(stripe);
      if (index % 3 === 0) {
        const beacon = new THREE.Mesh(new THREE.TorusGeometry(.42, .045, 7, 20), obstacleAccent);
        beacon.position.set(obstacle.x, obstacle.h + .18, obstacle.z);
        beacon.rotation.x = Math.PI / 2;
        this.themeGroup.add(beacon);
        this.decorations.push({ mesh: beacon, spin: (index % 2 ? -1 : 1) * .24 });
      }
    }
    this.scene.add(this.themeGroup);

    // Rebuild collectibles when the host selects a new seeded map.
    if (this.shards?.length) {
      const sharedShardMaterials = this.shards[0];
      for (const shard of this.shards) {
        this.scene.remove(shard.gem, shard.halo, shard.glow);
        if (shard.perch) { this.scene.remove(shard.perch); shard.perch.geometry.dispose(); shard.perch.material.dispose(); }
        shard.gem.geometry.dispose(); shard.halo.geometry.dispose(); shard.glow.geometry.dispose();
      }
      sharedShardMaterials?.gem.material.dispose();
      sharedShardMaterials?.halo.material.dispose();
      sharedShardMaterials?.glow.material.dispose();
      this.shards = [];
      this.buildShards();
    }
    const shardColor = theme.shard;
    for (const shard of this.shards || []) {
      if (shard.gem.material?.color) shard.gem.material.color.setHex(shardColor);
      if (shard.gem.material?.emissive) shard.gem.material.emissive.setHex(shardColor);
      shard.halo.material.color.setHex(shardColor);
      shard.glow.material.color.setHex(shardColor);
    }
  }

  buildShards() {
    // One shared material and lightweight mesh accents keep the reduced collectible set mobile-friendly.
    const shardColor = MAPS[this.mapId]?.shard || 0x9bfff0;
    const shardMaterial = new THREE.MeshStandardMaterial({ color: shardColor, roughness: .18, metalness: .4, emissive: shardColor, emissiveIntensity: 1.6 });
    const haloMaterial = new THREE.MeshBasicMaterial({ color: shardColor, transparent: true, opacity: .7 });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: shardColor, transparent: true, opacity: .28 });
    (this.layout?.shards || SHARD_POSITIONS.map(([x,z]) => ({x,z,y:0}))).forEach(({x,z,y=0}, index) => {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.4, 1), shardMaterial);
      gem.position.set(x, .95 + y, z); gem.castShadow = this.renderer.shadowMap.enabled;
      this.scene.add(gem);
      let perch = null;
      if (y > .1) {
        perch = new THREE.Mesh(new THREE.CylinderGeometry(.62,.78,.18,7), new THREE.MeshStandardMaterial({color:shardColor,emissive:shardColor,emissiveIntensity:.42,metalness:.48,roughness:.28}));
        perch.position.set(x,.08,z); perch.castShadow = this.renderer.shadowMap.enabled; this.scene.add(perch);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.56,.023,6,24), haloMaterial);
      halo.rotation.x = Math.PI/2; halo.position.set(x,.15 + y,z); this.scene.add(halo);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.2,8,6), glowMaterial);
      glow.position.set(x,.78 + y,z); this.scene.add(glow);
      this.shards.push({ gem, halo, glow, perch, baseX:x, baseZ:z, baseY:y, x, z, y, index });
    });
  }

  buildEventVisuals() {
    const palette = {
      WALLS_RISE: 0xff5f9f,
      SLIDING_GATES: 0x69e9ff,
      POPUP_PLATFORMS: 0xa48cff,
      DARK_MAZE: 0x596aa6, MOVING_ISLANDS: 0x9bceff, LASER_SWEEP: 0x5df7ff,
      PULSE_PILLARS: 0xffc66d, RING_CLOSING: 0xff719d, FALLING_BLOCKS: 0xb48cff, CORRUPTION_WALLS: 0xf34cff
    };
    for (const [eventName, definitions] of Object.entries(EVENT_BOXES)) {
      const group = new THREE.Group();
      const color = palette[eventName] || 0x69e9ff;
      const material = mat(color, .34, .38, color, 1.1);
      definitions.forEach(definition => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(definition.w, definition.h, definition.d), material);
        mesh.castShadow = this.renderer.shadowMap.enabled;
        mesh.receiveShadow = true;
        mesh.userData.definition = definition;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(.12, definition.w * .86), .07, Math.max(.12, definition.d * .86)),
          new THREE.MeshBasicMaterial({ color: 0xe9fbff })
        );
        stripe.position.y = definition.h / 2 + .02;
        mesh.add(stripe);
        group.add(mesh);
      });
      group.visible = false;
      this.scene.add(group);
      this.eventGroups.set(eventName, group);
    }

    const holes = new THREE.Group();
    HOLE_POSITIONS.forEach((hole, index) => {
      const disk = new THREE.Mesh(new THREE.CircleGeometry(hole.radius, 32), new THREE.MeshBasicMaterial({ color: 0x02050d, side: THREE.DoubleSide }));
      disk.rotation.x = -Math.PI / 2;
      disk.position.set(hole.x, -.045, hole.z);
      holes.add(disk);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(hole.radius, .09, 8, 40), new THREE.MeshBasicMaterial({ color: index % 2 ? 0xff528d : 0x8c78ff, emissive: index % 2 ? 0x66102f : 0x302477 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(hole.x, -.01, hole.z);
      holes.add(rim);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(hole.radius * .62, .025, 6, 32), new THREE.MeshBasicMaterial({ color: 0x34405c, transparent: true, opacity: .8 }));
      inner.rotation.x = Math.PI / 2; inner.position.set(hole.x, -.005, hole.z); holes.add(inner);
    });
    holes.visible = false; this.scene.add(holes); this.eventDecorations.set('FLOOR_HOLES', holes);

    const ice = new THREE.Group();
    for (let i = -1; i <= 1; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(31, .025, 1.15), new THREE.MeshStandardMaterial({ color: 0x75eaff, transparent: true, opacity: .22, roughness: .16, metalness: .65, emissive: 0x1a8baf, emissiveIntensity: .7 }));
      strip.position.set(0, -.045, i * 5.2); ice.add(strip);
    }
    ice.visible = false; this.scene.add(ice); this.eventDecorations.set('ICE_FLOOR', ice);

    const wind = new THREE.Group();
    for (const x of [-12, 12]) {
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05 + i * .22, .055, 8, 32), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x86f7ff : 0xb69bff, transparent: true, opacity: .72 - i * .12 }));
        ring.position.set(x, 1.1, 0); ring.rotation.y = Math.PI / 2; ring.rotation.z = i * .4; wind.add(ring);
      }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.7, .95, .55, 12), mat(0x293b68,.4,.55,0x2752a0,.7));
      base.position.set(x,.24,0); wind.add(base);
    }
    wind.visible = false; this.scene.add(wind); this.eventDecorations.set('WIND_TUNNEL', wind);

    const portals = new THREE.Group();
    TELEPORT_PADS.forEach((pad, index) => {
      const padColor = index ? 0xff79b5 : 0x65f4df;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18,.12,10,40), new THREE.MeshStandardMaterial({ color:padColor, emissive:padColor, emissiveIntensity:1.7, metalness:.45, roughness:.2 }));
      ring.rotation.x=Math.PI/2; ring.position.set(pad.x,.25,pad.z); portals.add(ring);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.92,.92,.055,32), new THREE.MeshBasicMaterial({ color:padColor, transparent:true, opacity:.23 }));
      disc.position.set(pad.x,.05,pad.z); portals.add(disc);
      for (let i=0;i<3;i++) {
        const orbit = new THREE.Mesh(new THREE.TorusGeometry(.52+i*.18,.025,6,28), new THREE.MeshBasicMaterial({ color:padColor, transparent:true, opacity:.8-i*.16 }));
        orbit.rotation.x=Math.PI/2; orbit.position.set(pad.x,.3+i*.12,pad.z); portals.add(orbit);
      }
    });
    portals.visible=false; this.scene.add(portals); this.eventDecorations.set('TELEPORT_PADS',portals);

    // Visible data-corruption rifts: scan bands, wireframe fragments and pixel sparks.
    const glitch = new THREE.Group();
    const glitchMats = [0xff4b87, 0x61f2ff, 0xc17dff].map(color => new THREE.MeshBasicMaterial({ color, transparent:true, opacity:.72, side:THREE.DoubleSide }));
    for (let i=0;i<28;i++) {
      const width = .45 + ((i * 17) % 9) * .19;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(width, .035 + (i % 4) * .025), glitchMats[i % glitchMats.length]);
      bar.position.set(-27 + ((i * 13) % 54), .25 + (i % 7) * .42, -27 + ((i * 19) % 54));
      bar.rotation.y = (i % 2 ? .18 : -.18);
      glitch.add(bar);
    }
    for (let i=0;i<12;i++) {
      const shard = new THREE.Mesh(new THREE.BoxGeometry(.28,.28,.28), glitchMats[i%glitchMats.length]);
      shard.position.set(-24 + ((i * 29) % 48), .5 + (i%5)*.65, -24 + ((i * 11) % 48));
      shard.rotation.set(i*.7,i*.31,i*.53);
      glitch.add(shard);
    }
    glitch.visible = false;
    this.scene.add(glitch);
    this.eventDecorations.set('SCREEN_GLITCH', glitch);
    this.eventDecorations.set('PIXEL_STORM', glitch.clone());
    this.scene.add(this.eventDecorations.get('PIXEL_STORM'));
  }

  updateMapEvent(eventName, elapsedSeconds, eventSeed = 0) {
    for (const [name, group] of this.eventGroups) group.visible = name === eventName;
    const activeBoxes = getEventBoxes(eventName, elapsedSeconds, eventSeed);
    const activeGroup = this.eventGroups.get(eventName);
    if (activeGroup) {
      activeBoxes.forEach((box, index) => {
        const mesh = activeGroup.children[index];
        if (!mesh) return;
        const definition = mesh.userData.definition;
        const ratio = definition.h > 0 ? box.h / definition.h : 1;
        mesh.position.set(box.x, box.h / 2 - .055, box.z);
        mesh.scale.y = Math.max(.001, ratio);
      });
    }
    for (const [name, group] of this.eventDecorations) group.visible = name === eventName;
    const holeGroup = this.eventDecorations.get('FLOOR_HOLES');
    if (holeGroup?.visible) holeGroup.children.forEach((mesh, index) => {
      if (mesh.geometry.type === 'TorusGeometry') mesh.rotation.z = Math.sin(performance.now() * .0015 + index) * .08;
    });
    const windGroup = this.eventDecorations.get('WIND_TUNNEL');
    if (windGroup?.visible) windGroup.children.forEach((mesh, index) => { if (mesh.geometry.type === 'TorusGeometry') mesh.rotation.x += .018 * (index % 2 ? -1 : 1); });
    const portalGroup=this.eventDecorations.get('TELEPORT_PADS');
    if (portalGroup?.visible) portalGroup.children.forEach((mesh,index)=>{ if(mesh.geometry.type==='TorusGeometry') mesh.rotation.z += .012 * (index%2 ? -1 : 1); });
    for (const glitchName of ['SCREEN_GLITCH','PIXEL_STORM']) {
      const glitchGroup = this.eventDecorations.get(glitchName);
      if (glitchGroup?.visible) glitchGroup.children.forEach((mesh,index) => {
        mesh.position.x += Math.sin(performance.now() * .009 + index * 2.1) * .018;
        mesh.position.y += Math.cos(performance.now() * .007 + index) * .012;
        mesh.rotation.z += Math.sin(performance.now() * .006 + index) * .0018;
      });
    }
    if (eventName === 'DARK_MAZE') {
      this.scene.fog.color.set(0x030611); this.scene.fog.near = 7; this.scene.fog.far = 39;
    } else if (eventName === 'SCREEN_GLITCH' || eventName === 'PIXEL_STORM' || eventName === 'CORRUPTION_WALLS') {
      this.scene.fog.color.setHSL((performance.now() * .00025) % 1, .68, .14); this.scene.fog.near = 18; this.scene.fog.far = 82;
    } else {
      this.scene.fog.color.setHex(MAPS[this.mapId]?.fog || 0x080c1a); this.scene.fog.near = 38; this.scene.fog.far = 108;
    }
  }

  buildAtmosphere() {
    const starGeometry = new THREE.BufferGeometry();
    const positions = [];
    for (let i=0;i<650;i++) positions.push((Math.random()-.5)*125, Math.random()*42+4, (Math.random()-.5)*125);
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xb8c9ff, size: .11, transparent: true, opacity: .66 }));
    this.scene.add(stars); this.decorations.push({ mesh: stars, spin: .003 });
    const clouds = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x4156a2, transparent: true, opacity: .1, side: THREE.DoubleSide });
    for (let i=0;i<9;i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(12+i*1.4,.018,4,100), cloudMat);
      ring.rotation.x = Math.PI/2 + i*.015; ring.position.y = 8 + i*.55; clouds.add(ring);
    }
    this.scene.add(clouds); this.decorations.push({ mesh: clouds, spin: -.002 });
  }

  loadAvatarTemplates() {
    if (!this.avatarLoader) return;
    for (const avatarId of Object.keys(AVATAR_META)) {
      const url = new URL(`../assets/avatars/${avatarId}.glb`, import.meta.url).href;
      this.avatarLoader.load(url, gltf => {
        const template = gltf.scene;
        template.name = `BUGOU_${avatarId.toUpperCase()}_TEMPLATE`;
        template.traverse(object => {
          if (object.isMesh) {
            object.castShadow = this.renderer.shadowMap.enabled;
            object.receiveShadow = true;
            if (object.material) object.material.side = THREE.FrontSide;
          }
        });
        this.avatarTemplates.set(avatarId, { scene: template, animations: gltf.animations || [] });
        // Upgrade players who spawned while their model was still downloading.
        for (const group of this.players.values()) {
          if (group.userData.avatar === avatarId && !group.userData.usesGLB) this.attachAvatarTemplate(group, avatarId);
        }
      }, undefined, error => console.warn(`BUGOU?!: não foi possível carregar ${avatarId}.glb; usando modelo de reserva.`, error));
    }
  }

  attachAvatarTemplate(group, avatarId) {
    const templateData = this.avatarTemplates.get(avatarId);
    if (!templateData || !group?.userData?.modelGroup || group.userData.usesGLB) return false;
    const model = templateData.scene.clone(true);
    model.name = `Avatar_${avatarId}`;
    // Each player gets independent resources so removing one cannot dispose another player's model.
    model.traverse(object => {
      if (!object.isMesh) return;
      object.geometry = object.geometry?.clone();
      if (Array.isArray(object.material)) object.material = object.material.map(material => material.clone());
      else if (object.material) object.material = object.material.clone();
      object.castShadow = this.renderer.shadowMap.enabled;
      object.receiveShadow = true;
    });
    group.userData.proceduralGroup.visible = false;
    group.userData.modelGroup.add(model);
    const find = name => model.getObjectByName(name);
    group.userData.armPivots = [find('Arm_L'), find('Arm_R')].filter(Boolean);
    group.userData.legPivots = [find('Leg_L'), find('Leg_R')].filter(Boolean);
    group.userData.modelParts = {
      head: find('Head'), tail: find('Tail'), slime: find('Slime_Blob'),
      botLight: find('Bot_Antenna_Light'), alienLight: find('Alien_AntennaOrb'),
      ghostHalo: find('Ghost_Halo'), orbRing: find('Orb_Ring_Outer'),
      orbRingInner: find('Orb_Ring_Inner'),
      foxTail: find('Tail_Fluff') || find('Fox_Tail'),
      catTail: find('Tail_Fluff') || find('Cat_Tail')
    };
    group.userData.mixer = templateData.animations.length ? new THREE.AnimationMixer(model) : null;
    group.userData.animationClips = templateData.animations || [];
    group.userData.currentClipName = '';
    group.userData.currentClipAction = null;
    group.userData.usesGLB = true;
    return true;
  }

  createAvatar(player) {
    const avatarId = AVATAR_META[player.avatar] ? player.avatar : 'bot';
    const baseColor = Number(player.color) || AVATAR_META[avatarId].color;
    const bodyMaterial = mat(baseColor, .34, .18, baseColor, .12);
    const darkMaterial = mat(0x12182a, .24, .18, 0x080d18, .1);
    const whiteMaterial = mat(0xf7fbff, .25, .05, 0x8aaaff, .3);
    const group = new THREE.Group();
    const proceduralGroup = new THREE.Group();
    proceduralGroup.name = 'Procedural_Fallback_Avatar';
    group.add(proceduralGroup);
    const modelGroup = new THREE.Group();
    modelGroup.name = 'Imported_GLB_Avatar';
    group.add(modelGroup);
    const specialParts = {};
    const add = (geometry, material, position, scale, rotation) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      if (scale) mesh.scale.set(...scale);
      if (rotation) mesh.rotation.set(...rotation);
      mesh.castShadow = this.renderer.shadowMap.enabled;
      mesh.receiveShadow = false;
      proceduralGroup.add(mesh);
      return mesh;
    };

    // A visible grounding shadow improves readability on bright floor sections.
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.62,24), new THREE.MeshBasicMaterial({ color: 0x030611, transparent: true, opacity: .36, depthWrite: false }));
    shadow.rotation.x = -Math.PI/2; shadow.position.y = .025; group.add(shadow);

    if (avatarId === 'bot') {
      add(new THREE.CapsuleGeometry(.43,.62,5,10), bodyMaterial, [0,.83,0]);
      add(new THREE.BoxGeometry(.82,.65,.68), bodyMaterial, [0,1.48,0]);
      add(new THREE.BoxGeometry(.22,.18,.08), darkMaterial, [-.19,1.5,-.36]);
      add(new THREE.BoxGeometry(.22,.18,.08), darkMaterial, [.19,1.5,-.36]);
      add(new THREE.CylinderGeometry(.045,.045,.28,8), bodyMaterial, [0,1.97,0]);
      specialParts.botAntenna = add(new THREE.SphereGeometry(.12,10,8), new THREE.MeshBasicMaterial({color:0xffd66d}), [0,2.14,0]);
      add(new THREE.BoxGeometry(.52,.1,.12), darkMaterial, [0,1.16,-.36]);
    } else if (avatarId === 'slime') {
      specialParts.slimeBody = add(new THREE.SphereGeometry(.72,22,16), bodyMaterial, [0,.79,0], [1,.9,1]);
      add(new THREE.SphereGeometry(.065,10,8), darkMaterial, [-.22,1.03,-.61]);
      add(new THREE.SphereGeometry(.065,10,8), darkMaterial, [.22,1.03,-.61]);
      add(new THREE.TorusGeometry(.16,.025,6,18), darkMaterial, [0,.83,-.66], null, [0,0,0]);
      specialParts.slimeBubble = add(new THREE.SphereGeometry(.18,12,10), bodyMaterial, [0,1.44,0], [.72,.72,.72]);
    } else if (avatarId === 'cat') {
      add(new THREE.CapsuleGeometry(.42,.48,5,10), bodyMaterial, [0,.76,0]);
      specialParts.catHead = add(new THREE.SphereGeometry(.48,18,14), bodyMaterial, [0,1.37,-.04]);
      add(new THREE.ConeGeometry(.2,.52,4), bodyMaterial, [-.3,1.86,-.02], [1,1,1], [0,0,-.18]);
      add(new THREE.ConeGeometry(.2,.52,4), bodyMaterial, [.3,1.86,-.02], [1,1,1], [0,0,.18]);
      for (const x of [-.18,.18]) add(new THREE.SphereGeometry(.075,10,8), darkMaterial, [x,1.43,-.47]);
      add(new THREE.SphereGeometry(.07,8,8), mat(0xff729b,.25,0), [0,1.25,-.5]);
      specialParts.catTail = add(new THREE.ConeGeometry(.19,.48,10), bodyMaterial, [0,.55,.53], [1,1,1], [Math.PI/2,0,0]);
    } else if (avatarId === 'ghost') {
      specialParts.ghostBody = add(new THREE.SphereGeometry(.59,20,16), bodyMaterial, [0,1.04,0], [1,1.05,.92]);
      add(new THREE.CylinderGeometry(.57,.3,.48,18), bodyMaterial, [0,.52,0]);
      for (const x of [-.2,.2]) add(new THREE.SphereGeometry(.075,10,8), darkMaterial, [x,1.16,-.53]);
      add(new THREE.SphereGeometry(.11,10,8), darkMaterial, [0,.94,-.56]);
      add(new THREE.TorusGeometry(.35,.045,6,28), new THREE.MeshBasicMaterial({color:0xe5edff}), [0,.12,0], [1,.7,1], [Math.PI/2,0,0]);
    } else if (avatarId === 'alien') {
      add(new THREE.CapsuleGeometry(.35,.52,5,10), bodyMaterial, [0,.68,0]);
      add(new THREE.SphereGeometry(.54,18,14), bodyMaterial, [0,1.42,0], [.84,1.22,.76]);
      for (const x of [-.23,.23]) {
        add(new THREE.SphereGeometry(.16,12,10), darkMaterial, [x,1.46,-.39], [1,1.35,.55]);
        add(new THREE.SphereGeometry(.045,8,8), whiteMaterial, [x,1.47,-.47]);
      }
      add(new THREE.CylinderGeometry(.035,.035,.3,8), bodyMaterial, [0,2.12,0]);
      specialParts.alienAntenna = add(new THREE.SphereGeometry(.13,10,8), new THREE.MeshBasicMaterial({color:0xffe17b}), [0,2.28,0]);
    } else if (avatarId === 'cube') {
      specialParts.cubeBody = add(new THREE.BoxGeometry(.95,1.25,.88), bodyMaterial, [0,.85,0]);
      add(new THREE.BoxGeometry(.92,.72,.88), bodyMaterial, [0,1.72,0]);
      for (const x of [-.2,.2]) add(new THREE.BoxGeometry(.12,.16,.055), darkMaterial, [x,1.78,-.46]);
      add(new THREE.BoxGeometry(.26,.08,.055), darkMaterial, [0,1.53,-.46]);
      add(new THREE.BoxGeometry(.14,.45,.14), bodyMaterial, [-.58,.95,0]);
      add(new THREE.BoxGeometry(.14,.45,.14), bodyMaterial, [.58,.95,0]);
    } else if (avatarId === 'fox') {
      add(new THREE.CapsuleGeometry(.42,.62,5,10), bodyMaterial, [0,.8,0]);
      add(new THREE.SphereGeometry(.43,18,14), bodyMaterial, [0,1.45,-.02]);
      add(new THREE.ConeGeometry(.18,.48,4), bodyMaterial, [-.25,1.87,-.02], [1,1,1], [0,0,-.2]);
      add(new THREE.ConeGeometry(.18,.48,4), bodyMaterial, [.25,1.87,-.02], [1,1,1], [0,0,.2]);
      for (const x of [-.16,.16]) add(new THREE.SphereGeometry(.065,10,8), darkMaterial, [x,1.47,-.4]);
      add(new THREE.ConeGeometry(.15,.34,10), mat(0xffe3d2,.5,0), [0,1.2,-.47], [1,1,1], [Math.PI/2,0,0]);
      specialParts.foxTail = add(new THREE.ConeGeometry(.24,1.05,12), bodyMaterial, [0,.8,.83], [1,1,1], [Math.PI/2,0,0]);
      add(new THREE.SphereGeometry(.16,12,10), whiteMaterial, [0,.8,1.3]);
    } else {
      add(new THREE.SphereGeometry(.65,24,18), bodyMaterial, [0,1.08,0]);
      const ring = add(new THREE.TorusGeometry(.82,.065,8,36), new THREE.MeshBasicMaterial({color:0xffe17b}), [0,1.08,0], null, [Math.PI/2,.4,0]);
      ring.name = 'orb-ring'; specialParts.orbRing = ring;
      add(new THREE.SphereGeometry(.09,10,8), whiteMaterial, [-.22,1.16,-.56]);
      add(new THREE.SphereGeometry(.09,10,8), whiteMaterial, [.22,1.16,-.56]);
      add(new THREE.SphereGeometry(.04,8,8), darkMaterial, [-.22,1.16,-.63]);
      add(new THREE.SphereGeometry(.04,8,8), darkMaterial, [.22,1.16,-.63]);
    }

    // Shared studio-style details make the avatars feel like small Blender-made toys.
    const jointMaterial = mat(0x202a45,.3,.38,0x101b38,.28);
    const shoeMaterial = mat(0x11182b,.28,.32,0x070c1a,.08);
    const trimMaterial = new THREE.MeshStandardMaterial({ color:baseColor, metalness:.58, roughness:.2, emissive:baseColor, emissiveIntensity:.22 });
    const armPivots = [], legPivots = [];
    for (const side of [-1,1]) {
      const arm = new THREE.Group(); arm.position.set(side*.52,1.34,0); proceduralGroup.add(arm); armPivots.push(arm);
      const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.12,.36,4,8), bodyMaterial); armMesh.position.y=-.2; armMesh.rotation.z=side*.16; arm.add(armMesh);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.15,10,8), trimMaterial); hand.position.y=-.4; arm.add(hand);
      const leg = new THREE.Group(); leg.position.set(side*.22,.48,0); proceduralGroup.add(leg); legPivots.push(leg);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(.13,.3,4,8), jointMaterial); shin.position.y=-.17; leg.add(shin);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(.31,.17,.42), shoeMaterial); shoe.position.set(0,-.36,-.04); leg.add(shoe);
      const shoeTrim = new THREE.Mesh(new THREE.BoxGeometry(.29,.055,.43), trimMaterial); shoeTrim.position.set(0,-.265,-.04); leg.add(shoeTrim);
    }
    add(new THREE.BoxGeometry(.42,.36,.28), jointMaterial, [0,1.02,.49]);
    add(new THREE.BoxGeometry(.34,.12,.08), trimMaterial, [0,1.12,.64]);
    add(new THREE.SphereGeometry(.12,10,8), new THREE.MeshBasicMaterial({color:0xffe17b}), [0,.96,-.48]);

    // Floor ring and an always-facing nameplate, rendered above the character.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.64,.035,7,32), new THREE.MeshBasicMaterial({ color: baseColor }));
    ring.rotation.x = Math.PI/2; ring.position.y = .11; proceduralGroup.add(ring);

    const labelCanvas = document.createElement('canvas'); labelCanvas.width = 512; labelCanvas.height = 128;
    const context = labelCanvas.getContext('2d');
    const roundRect = (ctx,x,y,w,h,r) => {
      const radius=Math.min(r,w/2,h/2);
      ctx.beginPath(); ctx.moveTo(x+radius,y); ctx.lineTo(x+w-radius,y); ctx.quadraticCurveTo(x+w,y,x+w,y+radius);
      ctx.lineTo(x+w,y+h-radius); ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h); ctx.lineTo(x+radius,y+h);
      ctx.quadraticCurveTo(x,y+h,x,y+h-radius); ctx.lineTo(x,y+radius); ctx.quadraticCurveTo(x,y,x+radius,y); ctx.closePath();
    };
    context.shadowColor='rgba(0,0,0,.55)'; context.shadowBlur=16;
    context.fillStyle='rgba(5,9,24,.9)'; roundRect(context,8,12,496,104,25); context.fill(); context.shadowBlur=0;
    context.strokeStyle=`#${baseColor.toString(16).padStart(6,'0')}`; context.lineWidth=4; roundRect(context,8,12,496,104,25); context.stroke();
    context.fillStyle='#93a8cb'; context.font='700 18px Arial, sans-serif'; context.textAlign='center'; context.textBaseline='middle';
    context.fillText('JOGADOR',256,38);
    context.fillStyle='#ffffff'; context.font='800 35px Arial, sans-serif';
    let displayName=String(player.name || 'Jogador');
    while(context.measureText(displayName).width>450 && displayName.length>4) displayName=`${displayName.slice(0,-2)}…`;
    context.fillText(displayName,256,79);
    const labelTexture=new THREE.CanvasTexture(labelCanvas); labelTexture.colorSpace=THREE.SRGBColorSpace; labelTexture.anisotropy=2;
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
    label.scale.set(3.15,.79,1); label.position.y=3.08; label.renderOrder=1000; group.add(label);
    const skillFx = new THREE.Group();
    const abilityColors = { bot:0x69f5ff, slime:0x9bff72, cat:0xffae73, ghost:0xc6d5ff, alien:0xb49aff, cube:0x75bdff, fox:0xff7956, orb:0xf18bff };
    const skillColor = new THREE.Color(abilityColors[avatarId] || baseColor);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(1.18,16,12), new THREE.MeshBasicMaterial({ color:skillColor, transparent:true, opacity:.13, wireframe:true, depthWrite:false }));
    shield.position.y=1.05; skillFx.add(shield);
    const skillRing = new THREE.Mesh(new THREE.TorusGeometry(.96,.065,8,36), new THREE.MeshBasicMaterial({ color:skillColor, transparent:true, opacity:.92 }));
    skillRing.rotation.x=Math.PI/2; skillRing.position.y=.22; skillFx.add(skillRing);
    const upperRing = new THREE.Mesh(new THREE.TorusGeometry(.78,.035,7,30), new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:.65 }));
    upperRing.position.y=1.82; skillFx.add(upperRing);
    const skillParticles = [];
    for (let i=0;i<7;i++) {
      const particle = new THREE.Mesh(new THREE.OctahedronGeometry(.13 + (i%3)*.025,0), new THREE.MeshBasicMaterial({color:skillColor,transparent:true,opacity:.94}));
      skillFx.add(particle); skillParticles.push(particle);
    }
    skillFx.visible=false; group.add(skillFx);
    group.userData={avatar:avatarId,name:player.name,labelTexture,nameplate:label,armPivots,legPivots,specialParts,skillFx,skillRing,skillShield:shield,skillParticles,proceduralGroup,modelGroup,modelParts:null,mixer:null,animationClips:[],currentClipName:'',currentClipAction:null,usesGLB:false,animTime:Math.random()*6.28,moveAmount:0,previousPosition:new THREE.Vector3(player.x||0,player.y||0,player.z||0)};
    this.attachAvatarTemplate(group, avatarId);
    return group;
  }

  syncPlayers(players) {
    const currentIds = new Set(players.map(player => player.id));
    for (const [id, group] of this.players) {
      if (!currentIds.has(id)) {
        this.scene.remove(group);
        group.traverse(object => {
          object.geometry?.dispose();
          if (object.material) {
            if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
            else object.material.dispose();
          }
        });
        group.userData.labelTexture?.dispose();
        this.players.delete(id);
      }
    }
    players.forEach(player => {
      const old = this.players.get(player.id);
      if (!old || old.userData.avatar !== player.avatar || old.userData.name !== player.name) {
        if (old) {
          this.scene.remove(old);
          old.traverse(object => { object.geometry?.dispose(); if (object.material) { if (Array.isArray(object.material)) object.material.forEach(m=>m.dispose()); else object.material.dispose(); } });
          old.userData.labelTexture?.dispose();
        }
        const created = this.createAvatar(player);
        created.position.set(player.x || 0, player.y || 0, player.z || 0);
        this.players.set(player.id, created);
        this.scene.add(created);
      } else if (!old.userData.usesGLB && this.avatarTemplates.has(player.avatar)) {
        this.attachAvatarTemplate(old, player.avatar);
      }
    });
  }

  update(dt, players, localId, shardState, eventName = '', eventElapsed = 0, eventSeed = 0) {
    this.syncPlayers(players);
    this.eventName = eventName;
    this.updateMapEvent(eventName, eventElapsed, eventSeed);
    for (const player of players) {
      const group = this.players.get(player.id);
      if (!group) continue;
      const target = new THREE.Vector3(player.x || 0, player.y || 0, player.z || 0);
      const previous = group.userData.previousPosition || target;
      const dx = target.x - previous.x, dz = target.z - previous.z;
      const planarSpeed = Math.hypot(dx,dz) / Math.max(.001,dt);
      const movingTarget = planarSpeed > .25 ? 1 : 0;
      group.userData.moveAmount = (group.userData.moveAmount || 0) + (movingTarget - (group.userData.moveAmount || 0)) * Math.min(1,dt*10);
      const moving = group.userData.moveAmount;
      const ease = player.id === localId ? Math.min(1, dt * 16) : Math.min(1, dt * 10);
      group.position.lerp(target, ease);
      group.rotation.y += (Number(player.yaw || 0) - group.rotation.y) * Math.min(1, dt * 12);
      group.userData.animTime += dt * (5.2 + moving * 10);
      const gait = Math.sin(group.userData.animTime);
      if (!group.userData.mixer) {
        group.userData.legPivots?.forEach((limb,index) => { limb.rotation.x = gait * .62 * moving * (index ? -1 : 1); });
        group.userData.armPivots?.forEach((limb,index) => { limb.rotation.x = -gait * .52 * moving * (index ? 1 : -1); limb.rotation.z = (index ? 1 : -1) * (.12 + Math.abs(gait) * .08) * moving; });
      }
      const idleWave = Math.sin(group.userData.animTime * .42);
      const idleBob = Math.sin(performance.now() * .0025 + (player.id.length||1)) * .025;
      const walkBob = Math.abs(gait) * .055 * moving;
      group.position.y = target.y + idleBob + walkBob;
      const parts = group.userData.specialParts || {};
      if (!group.userData.mixer && parts.slimeBody) {
        const squash = Math.sin(group.userData.animTime * 1.7) * (.035 + moving * .025);
        parts.slimeBody.scale.set(1 + squash, .9 - squash * 1.3, 1 + squash);
        parts.slimeBubble.position.y = 1.44 + Math.sin(group.userData.animTime * 2.2) * .055;
      }
      if (!group.userData.mixer && parts.catTail) { parts.catTail.rotation.x = Math.PI/2 + Math.sin(group.userData.animTime * 1.35) * .16; parts.catTail.rotation.z = Math.sin(group.userData.animTime * 1.8) * .3; }
      if (!group.userData.mixer && parts.catHead) parts.catHead.rotation.z = Math.sin(group.userData.animTime * .75) * .035;
      if (!group.userData.mixer && parts.ghostBody) { parts.ghostBody.position.y = 1.04 + Math.sin(group.userData.animTime * 1.05) * .09; parts.ghostBody.rotation.z = Math.sin(group.userData.animTime * .7) * .07; }
      if (!group.userData.mixer && parts.alienAntenna) parts.alienAntenna.scale.setScalar(1 + Math.sin(group.userData.animTime * 3.2) * .16);
      if (!group.userData.mixer && parts.botAntenna) parts.botAntenna.scale.setScalar(1 + Math.sin(group.userData.animTime * 2.6) * .12);
      if (!group.userData.mixer && parts.cubeBody) parts.cubeBody.rotation.z = Math.sin(group.userData.animTime * .8) * (.025 + moving * .025);
      if (!group.userData.mixer && parts.foxTail) { parts.foxTail.rotation.x = Math.PI/2 + Math.sin(group.userData.animTime * 1.7) * .18; parts.foxTail.rotation.z = Math.sin(group.userData.animTime * 2.3) * .24; }
      if (!group.userData.mixer && parts.orbRing) parts.orbRing.rotation.z += dt * (moving > .2 ? 1.55 : .72);
      const modelParts = group.userData.modelParts;
      if (group.userData.mixer) {
        const abilityNow = Number(player.skillActiveUntil || 0) > Date.now();
        const desiredClip = abilityNow ? 'Skill' : target.y > .25 ? 'Jump' : planarSpeed > 8.7 ? 'Run' : moving > .08 ? 'Walk' : 'Idle';
        if (desiredClip !== group.userData.currentClipName) {
          const clip = group.userData.animationClips.find(item => item.name.toLowerCase().endsWith(desiredClip.toLowerCase()));
          if (clip) {
            group.userData.currentClipAction?.fadeOut(.12);
            const action = group.userData.mixer.clipAction(clip);
            action.reset().fadeIn(.12).play();
            group.userData.currentClipAction = action;
            group.userData.currentClipName = desiredClip;
          }
        }
        group.userData.mixer.update(dt);
      } else if (modelParts) {
        if (modelParts.head) {
          modelParts.head.rotation.z = Math.sin(group.userData.animTime * .72) * (.025 + moving * .035);
          modelParts.head.rotation.x = Math.sin(group.userData.animTime * .48) * .018;
        }
        if (modelParts.tail) {
          modelParts.tail.rotation.x = Math.sin(group.userData.animTime * 1.5) * (.12 + moving * .16);
          modelParts.tail.rotation.z = Math.sin(group.userData.animTime * 1.9) * .2;
        }
        if (modelParts.slime) {
          const squash = Math.sin(group.userData.animTime * 2.1) * (.035 + moving * .05);
          modelParts.slime.scale.set(1 + squash, 1 - squash * 1.25, 1 + squash);
        }
        if (modelParts.botLight) modelParts.botLight.scale.setScalar(1 + Math.sin(group.userData.animTime * 3) * .12);
        if (modelParts.alienLight) modelParts.alienLight.scale.setScalar(1 + Math.sin(group.userData.animTime * 3.3) * .16);
        if (modelParts.ghostHalo) modelParts.ghostHalo.rotation.y += dt * .8;
        if (modelParts.orbRing) modelParts.orbRing.rotation.y += dt * (moving > .2 ? 1.7 : .9);
        if (modelParts.orbRingInner) modelParts.orbRingInner.rotation.x += dt * 1.1;
      }
      const jumpTilt = target.y > .2 ? -.16 : 0;
      group.rotation.x += (jumpTilt - group.rotation.x) * Math.min(1,dt*8);
      const avatarScale = eventName === 'BIG_HEAD' ? 1.2 : 1;
      const desiredScale = new THREE.Vector3(avatarScale, avatarScale * (1 + Math.sin(group.userData.animTime*2)*.025*moving), avatarScale);
      group.scale.lerp(desiredScale, Math.min(1, dt * 7));
      group.userData.previousPosition.copy(target);
      const abilityActive = Number(player.skillActiveUntil||0) > Date.now();
      group.userData.skillFx.visible = abilityActive;
      if (abilityActive) {
        group.userData.skillFx.rotation.y += dt * 1.8;
        group.userData.skillRing.rotation.z += dt * 2.2;
        const phase = performance.now() * .0024;
        group.userData.skillParticles.forEach((particle,index) => {
          const angle = phase + index * Math.PI * 2 / group.userData.skillParticles.length;
          particle.position.set(Math.cos(angle) * 1.12, .82 + Math.sin(phase * 1.8 + index) * .62, Math.sin(angle) * 1.12);
          particle.rotation.x += dt * (1.8 + index * .12); particle.rotation.y += dt * 1.4;
        });
        const pulse = 1 + Math.sin(performance.now()*.012)*.075;
        group.userData.skillFx.scale.setScalar(pulse);
        if (player.skillType === 'ghost') group.userData.skillShield.material.opacity = .24;
        else if (player.skillType === 'cube') group.userData.skillShield.material.opacity = .28;
        else group.userData.skillShield.material.opacity = .13;
      }
    }

    this.shards.forEach((shard, index) => {
      const active = shardState?.[index] !== false;
      shard.gem.visible = active; shard.halo.visible = active; shard.glow.visible = active; if (shard.perch) shard.perch.visible = active;
      if (active) {
        const target = getShardPosition(shard.baseX, shard.baseZ, eventName, eventSeed, this.mapId, this.mapSeed);
        shard.gem.position.x += (target.x - shard.gem.position.x) * Math.min(1, dt * 7);
        shard.gem.position.z += (target.z - shard.gem.position.z) * Math.min(1, dt * 7);
        shard.halo.position.x = shard.gem.position.x;
        shard.halo.position.z = shard.gem.position.z;
        shard.glow.position.x = shard.gem.position.x;
        shard.glow.position.z = shard.gem.position.z;
        shard.halo.position.y = .15 + (shard.baseY || 0);
        shard.glow.position.y = .78 + (shard.baseY || 0);
        if (shard.perch) { shard.perch.position.x = shard.gem.position.x; shard.perch.position.z = shard.gem.position.z; }
        shard.gem.rotation.y += dt * 1.35;
        shard.gem.rotation.x += dt * .72;
        shard.gem.position.y = .9 + (shard.baseY || 0) + Math.sin(performance.now() * .0019 + index) * .14;
        shard.halo.rotation.z += dt * .55;
        shard.glow.scale.setScalar(1 + Math.sin(performance.now() * .004 + index) * .18);
      }
    });

    this.decorations.forEach(item => { item.mesh.rotation.y += dt * item.spin; });
    const local = players.find(player => player.id === localId);
    if (local) {
      const mobile = this.isMobile();
      const desired = new THREE.Vector3(local.x, (mobile ? 13.1 : 11.5) + local.y * .35, local.z + (mobile ? 19.2 : 16.3));
      this.camera.position.lerp(desired, Math.min(1, dt * 3.8));
      this.localTarget.lerp(new THREE.Vector3(local.x, local.y + 1.22, local.z), Math.min(1, dt * 5));
      this.camera.lookAt(this.localTarget);
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const width = Math.max(1, Math.round(this.canvas.clientWidth || window.innerWidth));
    const height = Math.max(1, Math.round(this.canvas.clientHeight || window.innerHeight));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile() ? 1 : 1.6));
    this.renderer.setSize(width, height, false);
  }

  dispose() {
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('orientationchange', this.resizeHandler);
    window.visualViewport?.removeEventListener('resize', this.resizeHandler);
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
    this.scene.traverse(object => {
      object.geometry?.dispose();
      if (object.material) {
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material.dispose();
      }
    });
  }
}

export const SHARDS = SHARD_POSITIONS.map(([x,z]) => ({x,z}));
export const avatarEmoji = { bot:'🤖', slime:'🟢', cat:'🐱', ghost:'👻', alien:'👽', cube:'🧊', fox:'🦊', orb:'🔮' };
export const avatarLabels = Object.fromEntries(Object.entries(AVATAR_META).map(([id,meta]) => [id, meta.label]));
