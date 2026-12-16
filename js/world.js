import { SHARD_POSITIONS, EVENT_BOXES, HOLE_POSITIONS, getEventBoxes, getShardPosition } from './map-data.js';

const THREE = await (async () => {
  try { return await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'); }
  catch { return await import('https://unpkg.com/three@0.160.0/build/three.module.js'); }
})();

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
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080c1a);
    this.scene.fog = new THREE.Fog(0x080c1a, 32, 83);
    this.camera = new THREE.PerspectiveCamera(52, 1, .1, 160);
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
    this.buildEventVisuals();
    this.buildShards();
    this.buildAtmosphere();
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
    const floor = new THREE.Mesh(new THREE.BoxGeometry(36, .8, 36), mat(0x151d38, .68, .34));
    floor.position.y = -.55; floor.receiveShadow = true; this.scene.add(floor);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(33.2, .05, 33.2), mat(0x1b2746, .45, .4));
    inset.position.y = -.1; this.scene.add(inset);

    const grid = new THREE.GridHelper(34, 34, 0x54e8dd, 0x303d62);
    grid.position.y = -.055; grid.material.transparent = true; grid.material.opacity = .36; this.scene.add(grid);

    const edgeCyan = mat(0x43edda, .25, .55, 0x0d776d, 1.8);
    const edgePink = mat(0xff579d, .28, .48, 0x7b1742, 1.7);
    for (const [x, z, sx, sz, material] of [
      [0, -17.5, 36, .24, edgeCyan], [0, 17.5, 36, .24, edgePink],
      [-17.5, 0, .24, 36, edgePink], [17.5, 0, .24, 36, edgeCyan]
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

  buildShards() {
    // One shared material and lightweight mesh accents keep 42 collectibles mobile-friendly.
    const shardMaterial = new THREE.MeshStandardMaterial({ color: 0x9bfff0, roughness: .18, metalness: .4, emissive: 0x22cdbb, emissiveIntensity: 2.15 });
    const haloMaterial = new THREE.MeshBasicMaterial({ color: 0x57f2df, transparent: true, opacity: .7 });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: 0x39ead7, transparent: true, opacity: .28 });
    SHARD_POSITIONS.forEach(([x,z], index) => {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.4, 1), shardMaterial);
      gem.position.set(x, .95, z); gem.castShadow = this.renderer.shadowMap.enabled;
      this.scene.add(gem);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.56,.023,6,24), haloMaterial);
      halo.rotation.x = Math.PI/2; halo.position.set(x,.15,z); this.scene.add(halo);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.2,8,6), glowMaterial);
      glow.position.set(x,.78,z); this.scene.add(glow);
      this.shards.push({ gem, halo, glow, baseX:x, baseZ:z, x, z, index });
    });
  }

  buildEventVisuals() {
    const palette = {
      WALLS_RISE: 0xff5f9f,
      SLIDING_GATES: 0x69e9ff,
      POPUP_PLATFORMS: 0xa48cff,
      DARK_MAZE: 0x596aa6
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
    if (eventName === 'DARK_MAZE') {
      this.scene.fog.color.set(0x030611); this.scene.fog.near = 7; this.scene.fog.far = 39;
    } else if (eventName === 'SCREEN_GLITCH') {
      this.scene.fog.color.setHSL((performance.now() * .00025) % 1, .56, .12); this.scene.fog.near = 32; this.scene.fog.far = 83;
    } else {
      this.scene.fog.color.set(0x080c1a); this.scene.fog.near = 32; this.scene.fog.far = 83;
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

  createAvatar(player) {
    const avatarId = AVATAR_META[player.avatar] ? player.avatar : 'bot';
    const baseColor = Number(player.color) || AVATAR_META[avatarId].color;
    const bodyMaterial = mat(baseColor, .34, .18, baseColor, .12);
    const darkMaterial = mat(0x12182a, .24, .18, 0x080d18, .1);
    const whiteMaterial = mat(0xf7fbff, .25, .05, 0x8aaaff, .3);
    const group = new THREE.Group();
    const add = (geometry, material, position, scale, rotation) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      if (scale) mesh.scale.set(...scale);
      if (rotation) mesh.rotation.set(...rotation);
      mesh.castShadow = this.renderer.shadowMap.enabled;
      mesh.receiveShadow = false;
      group.add(mesh);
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
      add(new THREE.SphereGeometry(.12,10,8), new THREE.MeshBasicMaterial({color:0xffd66d}), [0,2.14,0]);
      add(new THREE.BoxGeometry(.52,.1,.12), darkMaterial, [0,1.16,-.36]);
    } else if (avatarId === 'slime') {
      add(new THREE.SphereGeometry(.72,22,16), bodyMaterial, [0,.79,0], [1,.9,1]);
      add(new THREE.SphereGeometry(.065,10,8), darkMaterial, [-.22,1.03,-.61]);
      add(new THREE.SphereGeometry(.065,10,8), darkMaterial, [.22,1.03,-.61]);
      add(new THREE.TorusGeometry(.16,.025,6,18), darkMaterial, [0,.83,-.66], null, [0,0,0]);
      add(new THREE.SphereGeometry(.18,12,10), bodyMaterial, [0,1.44,0], [.72,.72,.72]);
    } else if (avatarId === 'cat') {
      add(new THREE.CapsuleGeometry(.42,.48,5,10), bodyMaterial, [0,.76,0]);
      add(new THREE.SphereGeometry(.48,18,14), bodyMaterial, [0,1.37,-.04]);
      add(new THREE.ConeGeometry(.2,.52,4), bodyMaterial, [-.3,1.86,-.02], [1,1,1], [0,0,-.18]);
      add(new THREE.ConeGeometry(.2,.52,4), bodyMaterial, [.3,1.86,-.02], [1,1,1], [0,0,.18]);
      for (const x of [-.18,.18]) add(new THREE.SphereGeometry(.075,10,8), darkMaterial, [x,1.43,-.47]);
      add(new THREE.SphereGeometry(.07,8,8), mat(0xff729b,.25,0), [0,1.25,-.5]);
      add(new THREE.ConeGeometry(.19,.48,10), bodyMaterial, [0,.55,.53], [1,1,1], [Math.PI/2,0,0]);
    } else if (avatarId === 'ghost') {
      add(new THREE.SphereGeometry(.59,20,16), bodyMaterial, [0,1.04,0], [1,1.05,.92]);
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
      add(new THREE.SphereGeometry(.13,10,8), new THREE.MeshBasicMaterial({color:0xffe17b}), [0,2.28,0]);
    } else if (avatarId === 'cube') {
      add(new THREE.BoxGeometry(.95,1.25,.88), bodyMaterial, [0,.85,0]);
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
      add(new THREE.ConeGeometry(.24,1.05,12), bodyMaterial, [0,.8,.83], [1,1,1], [Math.PI/2,0,0]);
      add(new THREE.SphereGeometry(.16,12,10), whiteMaterial, [0,.8,1.3]);
    } else {
      add(new THREE.SphereGeometry(.65,24,18), bodyMaterial, [0,1.08,0]);
      const ring = add(new THREE.TorusGeometry(.82,.065,8,36), new THREE.MeshBasicMaterial({color:0xffe17b}), [0,1.08,0], null, [Math.PI/2,.4,0]);
      ring.name = 'orb-ring';
      add(new THREE.SphereGeometry(.09,10,8), whiteMaterial, [-.22,1.16,-.56]);
      add(new THREE.SphereGeometry(.09,10,8), whiteMaterial, [.22,1.16,-.56]);
      add(new THREE.SphereGeometry(.04,8,8), darkMaterial, [-.22,1.16,-.63]);
      add(new THREE.SphereGeometry(.04,8,8), darkMaterial, [.22,1.16,-.63]);
    }

    // A small colored identity ring remains visible from the camera.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.64,.035,7,32), new THREE.MeshBasicMaterial({ color: baseColor }));
    ring.rotation.x = Math.PI/2; ring.position.y = .11; group.add(ring);

    const labelCanvas = document.createElement('canvas'); labelCanvas.width = 320; labelCanvas.height = 84;
    const context = labelCanvas.getContext('2d');
    context.fillStyle = 'rgba(5,8,20,.78)';
    context.beginPath(); context.roundRect(4,8,312,68,18); context.fill();
    context.strokeStyle = 'rgba(160,220,240,.34)'; context.lineWidth = 2; context.stroke();
    context.font = '700 31px DM Sans, sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#f4fbff';
    let displayName = String(player.name || 'Jogador');
    while (context.measureText(displayName).width > 280 && displayName.length > 4) displayName = `${displayName.slice(0,-2)}…`;
    context.fillText(displayName, 160, 43);
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    labelTexture.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture, transparent: true, depthTest: false }));
    label.scale.set(2.6,.68,1); label.position.y = 2.55; group.add(label);
    group.userData = { avatar: avatarId, name: player.name, labelTexture };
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
      const ease = player.id === localId ? Math.min(1, dt * 16) : Math.min(1, dt * 10);
      group.position.lerp(target, ease);
      group.rotation.y += (Number(player.yaw || 0) - group.rotation.y) * Math.min(1, dt * 12);
      const bob = player.id === localId ? Math.sin(performance.now() * .008) * (Math.abs(player.vx || 0) + Math.abs(player.vz || 0) > .1 ? .045 : .012) : 0;
      group.position.y += bob;
      const avatarScale = eventName === 'BIG_HEAD' ? 1.2 : 1;
      const desiredScale = new THREE.Vector3(avatarScale, avatarScale, avatarScale);
      group.scale.lerp(desiredScale, Math.min(1, dt * 4));
    }

    this.shards.forEach((shard, index) => {
      const active = shardState?.[index] !== false;
      shard.gem.visible = active; shard.halo.visible = active; shard.glow.visible = active;
      if (active) {
        const target = getShardPosition(shard.baseX, shard.baseZ, eventName, eventSeed);
        shard.gem.position.x += (target.x - shard.gem.position.x) * Math.min(1, dt * 7);
        shard.gem.position.z += (target.z - shard.gem.position.z) * Math.min(1, dt * 7);
        shard.halo.position.x = shard.gem.position.x;
        shard.halo.position.z = shard.gem.position.z;
        shard.glow.position.x = shard.gem.position.x;
        shard.glow.position.z = shard.gem.position.z;
        shard.gem.rotation.y += dt * 1.35;
        shard.gem.rotation.x += dt * .72;
        shard.gem.position.y = .9 + Math.sin(performance.now() * .0019 + index) * .14;
        shard.halo.rotation.z += dt * .55;
        shard.glow.scale.setScalar(1 + Math.sin(performance.now() * .004 + index) * .18);
      }
    });

    this.decorations.forEach(item => { item.mesh.rotation.y += dt * item.spin; });
    const local = players.find(player => player.id === localId);
    if (local) {
      const desired = new THREE.Vector3(local.x, 9.5 + local.y * .35, local.z + 12.8);
      this.camera.position.lerp(desired, Math.min(1, dt * 3.8));
      this.localTarget.lerp(new THREE.Vector3(local.x, local.y + 1.05, local.z), Math.min(1, dt * 5));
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
