import { MultiplayerRoom, cleanName } from './network.js?v=2.6.0';
import { MAP_IDS, MAPS, TELEPORT_PADS, WORLD_LIMIT, generateWorldLayout, getShardPosition, isLayoutBlocked, isMapBlocked, isInMapHazard } from './map-data.js?v=2.6.0';
let SHARDS = [];
const avatarEmoji = { bot:'🤖', slime:'🟢', cat:'🐱', ghost:'👻', alien:'👽', cube:'🧊', fox:'🦊', orb:'🔮' };
const avatarLabels = { bot:'Bot', slime:'Geleca', cat:'Gato', ghost:'Fantasma', alien:'Alien', cube:'Cubo', fox:'Raposa', orb:'Orbe' };

const $ = id => document.getElementById(id);
const PROFILE_KEY = 'bugou-v2-profile';
const AVATARS = Object.keys(avatarEmoji);
const AVATAR_INFO = [
  ['bot','Bot','🤖'],['slime','Geleca','🟢'],['cat','Gato','🐱'],['ghost','Fantasma','👻'],
  ['alien','Alien','👽'],['cube','Cubo','🧊'],['fox','Raposa','🦊'],['orb','Orbe','🔮']
];
const COLORS = ['#61eadc','#ff74a7','#ffe17b','#a58dff','#8eec82','#ff986d','#76adff','#ed91f1'];
const ROUND_MS = 90_000;
const SHARD_GOAL = 8;
const SHARD_PICKUP_DISTANCE_SQ = .36;
const ABILITIES = {
  bot: { label:'DASH DE DADOS', icon:'⚡', cooldown:8500, duration:1500, hint:'Disparo curto para frente' },
  slime: { label:'SALTO ELÁSTICO', icon:'🫧', cooldown:10500, duration:1800, hint:'Salto muito mais alto' },
  cat: { label:'PULO DUPLO', icon:'🐾', cooldown:9500, duration:6500, hint:'Ganhe um segundo pulo' },
  ghost: { label:'MODO FANTASMA', icon:'👻', cooldown:11500, duration:3600, hint:'Atravesse obstáculos' },
  alien: { label:'ÍMÃ CÓSMICO', icon:'🧲', cooldown:12000, duration:7000, hint:'Atrai cristais de longe' },
  cube: { label:'BLINDAGEM', icon:'🛡️', cooldown:12500, duration:5200, hint:'Proteção contra perigos' },
  fox: { label:'TURBO RAPOSA', icon:'💨', cooldown:10000, duration:4300, hint:'Corre muito mais rápido' },
  orb: { label:'SALTO DIMENSIONAL', icon:'🌀', cooldown:10000, duration:900, hint:'Teleporte para frente' }
};

function randomGuestName() {
  return `Jogador${Math.floor(100 + Math.random() * 900)}`;
}

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    return {
      name: cleanName(saved?.name) || randomGuestName(),
      avatar: AVATARS.includes(saved?.avatar) ? saved.avatar : 'bot'
    };
  } catch {
    return { name: randomGuestName(), avatar: 'bot' };
  }
}

let profile = loadProfile();
let selectedAvatar = profile.avatar;
let network = null;
let world = null;
let gamePhase = 'menu';
let shardsActive = SHARDS.map(() => true);
let eventName = '';
let eventEndsAt = 0;
let eventStartedAt = 0;
let eventSeed = 0;
let currentMapId = 'neon';
let mapSeed = 0;
let jumpsUsed = 0;
let lastBounceTrigger = 0;
let abilityPendingUntil = 0;
let nextGlitchTick = 0;
let gameEndsAt = 0;
let nextEventAt = 0;
let lastSnapshotAt = 0;
let lastPositionAt = 0;
let lastHudAt = 0;
let lastFrameAt = performance.now();
let localVelocityY = 0;
let iceMomentumX = 0;
let iceMomentumZ = 0;
const hazardCooldowns = new Map();
const teleportCooldowns = new Map();
let jumpQueued = false;
let touchJump = false;
let touchSprint = false;
let joyPointer = null;
const keys = Object.create(null);
const input = { x: 0, z: 0 };
let toastTimer = null;
let pendingProfile = null;

function saveProfile(nextProfile) {
  profile = { name: cleanName(nextProfile.name), avatar: AVATARS.includes(nextProfile.avatar) ? nextProfile.avatar : 'bot' };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  selectedAvatar = profile.avatar;
  $('player-name').value = profile.name;
  updateProfilePreview();
}

function showScreen(name) {
  $('home-screen').classList.toggle('is-hidden', name !== 'home');
  $('lobby-screen').classList.toggle('is-hidden', name !== 'lobby');
  $('game-screen').classList.toggle('is-hidden', name !== 'game');
  if (name !== 'game') {
    $('mobile-controls').classList.remove('visible');
    input.x = 0; input.z = 0; touchSprint = false; touchJump = false; joyPointer = null;
  }
  gamePhase = name;
}

function setMessage(id, message, good = false) {
  const element = $(id);
  element.textContent = message || '';
  element.style.color = good ? '#8af2ce' : '';
}

function showToast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('is-hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.add('is-hidden'), 2800);
}

function profileFromHome() {
  return { name: cleanName($('player-name').value), avatar: selectedAvatar };
}

function validProfile(candidate) {
  if (candidate.name.length < 3) {
    setMessage('home-message', 'Seu nome precisa ter pelo menos 3 caracteres.');
    return false;
  }
  if (candidate.name.length > 16) {
    setMessage('home-message', 'Seu nome pode ter no máximo 16 caracteres.');
    return false;
  }
  return true;
}

function updateProfilePreview() {
  const name = $('player-name').value.trim() || profile.name || 'Jogador';
  $('profile-name-preview').textContent = name;
  $('profile-avatar-preview').textContent = avatarEmoji[selectedAvatar] || '🤖';
  const label = avatarLabels[selectedAvatar] || 'Bot';
  $('avatar-selected-label').textContent = label.toLocaleUpperCase('pt-BR');
  const skill = ABILITIES[selectedAvatar] || ABILITIES.bot;
  $('avatar-skill-preview').textContent = `HABILIDADE: ${skill.icon} ${skill.label} — ${skill.hint}.`; 
  $('player-name').value = $('player-name').value || profile.name;
  document.querySelectorAll('#avatar-picker .avatar-option').forEach(button => {
    const selected = button.dataset.avatar === selectedAvatar;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function buildModalAvatarPicker() {
  const container = $('modal-avatar-picker');
  container.replaceChildren();
  AVATAR_INFO.forEach(([id,label,emoji]) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'avatar-option'; button.dataset.avatar = id;
    button.innerHTML = `<span class="avatar-face">${emoji}</span><span>${label}</span>`;
    button.addEventListener('click', () => {
      selectedAvatar = id;
      updateModalAvatarSelection();
    });
    container.append(button);
  });
}

function updateModalAvatarSelection() {
  $('modal-avatar-label').textContent = (avatarLabels[selectedAvatar] || 'Bot').toLocaleUpperCase('pt-BR');
  document.querySelectorAll('#modal-avatar-picker .avatar-option').forEach(button => {
    const selected = button.dataset.avatar === selectedAvatar;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function openProfileModal() {
  pendingProfile = null;
  const local = profile;
  $('modal-player-name').value = local.name;
  selectedAvatar = local.avatar;
  setMessage('profile-modal-message', '');
  updateModalAvatarSelection();
  $('profile-modal').classList.remove('is-hidden');
  $('modal-player-name').focus();
}

function closeProfileModal() {
  $('profile-modal').classList.add('is-hidden');
  selectedAvatar = profile.avatar;
  updateProfilePreview();
}

function renderLobby() {
  if (!network || gamePhase !== 'lobby') return;
  const players = network.listPlayers().sort((a,b) => a.id === network.localId ? -1 : b.id === network.localId ? 1 : a.name.localeCompare(b.name, 'pt-BR'));
  $('lobby-room-code').textContent = network.roomCode || 'BUGOU------';
  $('lobby-count').textContent = `${players.length}/8`;
  $('host-badge').classList.toggle('is-hidden', network.role !== 'host');
  $('start-match-btn').disabled = network.role !== 'host' || players.length < 2 || players.length > 8;
  $('start-match-btn').innerHTML = players.length < 2 ? 'AGUARDANDO JOGADOR <span>…</span>' : 'INICIAR PARTIDA <span>→</span>';
  const list = $('lobby-player-list');
  list.replaceChildren();
  players.forEach((player,index) => {
    const card = document.createElement('div');
    card.className = `lobby-player-card${player.id === network.localId ? ' local-player' : ''}`;
    const avatar = document.createElement('div'); avatar.className = 'lobby-player-avatar'; avatar.textContent = avatarEmoji[player.avatar] || '🤖';
    const info = document.createElement('div'); info.className = 'lobby-player-info';
    const name = document.createElement('strong'); name.textContent = player.name + (player.id === network.localId ? ' (você)' : '');
    const role = document.createElement('span'); role.textContent = player.id === network.localId && network.role === 'host' ? 'ANFITRIÃO' : `JOGADOR ${index + 1}`;
    info.append(name,role); card.append(avatar,info);
    if (player.id === network.localId && network.role === 'host') { const crown=document.createElement('span');crown.className='player-crown';crown.textContent='★';card.append(crown); }
    list.append(card);
  });
  for (let i=players.length;i<8;i++) {
    const slot=document.createElement('div');slot.className='empty-slot';
    const plus=document.createElement('span');plus.className='empty-plus';plus.textContent='+';
    const text=document.createElement('span');text.textContent='ESPERANDO JOGADOR';slot.append(plus,text);list.append(slot);
  }
  if (players.length < 2) {
    $('lobby-status').innerHTML = '<span class="waiting-pulse"></span> Esperando mais 1 jogador para começar...';
  } else if (network.role === 'host') {
    $('lobby-status').innerHTML = '<span class="waiting-pulse"></span> Sua equipe está pronta. O anfitrião pode iniciar!';
  } else {
    $('lobby-status').innerHTML = '<span class="waiting-pulse"></span> Você está na sala. Aguarde o anfitrião iniciar.';
  }
}

function handleNetworkEvent(type, payload) {
  if (type === 'created') {
    $('room-code-input').value = '';
    showScreen('lobby');
    setMessage('lobby-message', 'Sala criada! Compartilhe o código com seus amigos.', true);
    renderLobby();
  } else if (type === 'joined') {
    showScreen('lobby');
    setMessage('lobby-message', 'Você entrou na sala!', true);
    renderLobby();
  } else if (type === 'players') {
    renderLobby();
  } else if (type === 'ability-request') {
    activatePlayerAbility(payload.playerId, payload.intent || {});
  } else if (type === 'snapshot') {
    applySnapshot(payload.payload);
  } else if (type === 'result') {
    showResult(payload);
  } else if (type === 'profile-result') {
    if (payload.ok) {
      const updated = payload.profile || pendingProfile;
      if (updated) saveProfile(updated);
      pendingProfile = null;
      closeProfileModal();
      setMessage('lobby-message', 'Personagem atualizado!', true);
      renderLobby();
    } else {
      pendingProfile = null;
      setMessage('profile-modal-message', payload.message || 'Não foi possível alterar o personagem.');
    }
  } else if (type === 'notice') {
    if (payload.message) showToast(payload.message);
    renderLobby();
  } else if (type === 'room-error') {
    setMessage('home-message', payload.message || 'Não foi possível entrar na sala.');
  } else if (type === 'error') {
    setMessage('home-message', payload.message || 'Ocorreu um erro na conexão.');
  } else if (type === 'host-left') {
    showToast(payload.message || 'O anfitrião encerrou a sala.');
    resetToHome(true);
  } else if (type === 'connection-warning') {
    showToast(payload.message || 'A conexão está instável.');
  }
}

async function createRoom() {
  const candidate = profileFromHome();
  if (!validProfile(candidate)) return;
  setMessage('home-message', 'Conectando ao serviço gratuito de salas...', true);
  $('create-room-btn').disabled = true; $('join-room-btn').disabled = true;
  try {
    network?.destroy();
    network = new MultiplayerRoom(handleNetworkEvent);
    await network.create(candidate);
    saveProfile(candidate);
  } catch (error) {
    setMessage('home-message', error.message || 'A sala não pôde ser criada.');
    network?.destroy(); network = null;
  } finally {
    $('create-room-btn').disabled = false; $('join-room-btn').disabled = false;
  }
}

async function joinRoom() {
  const candidate = profileFromHome();
  if (!validProfile(candidate)) return;
  const code = $('room-code-input').value.trim();
  if (!code) { setMessage('home-message', 'Digite o código da sala.'); return; }
  setMessage('home-message', 'Procurando a sala...', true);
  $('create-room-btn').disabled = true; $('join-room-btn').disabled = true;
  try {
    network?.destroy();
    network = new MultiplayerRoom(handleNetworkEvent);
    await network.join(code, candidate);
    saveProfile(candidate);
  } catch (error) {
    setMessage('home-message', error.message || 'Não foi possível entrar nessa sala.');
    network?.destroy(); network = null;
  } finally {
    $('create-room-btn').disabled = false; $('join-room-btn').disabled = false;
  }
}

function buildPayload() {
  return {
    phase: network?.phase || gamePhase,
    players: network?.listPlayers() || [],
    shards: [...shardsActive],
    timeLeft: Math.max(0, Math.ceil((gameEndsAt - Date.now()) / 1000)),
    eventName,
    eventSeed,
    mapId: currentMapId,
    mapSeed,
    eventElapsed: eventName ? Math.max(0, Date.now() - eventStartedAt) : 0,
    eventRemaining: Math.max(0, eventEndsAt - Date.now())
  };
}

async function ensureWorld(mapId = currentMapId, seed = mapSeed) {
  currentMapId = MAPS[mapId] ? mapId : 'neon';
  mapSeed = Number(seed) >>> 0;
  if (world) {
    world.setMap?.(currentMapId, mapSeed);
    return world;
  }
  const module = await import('./world.js?v=2.6.0');
  world = new module.BugouWorld($('game-canvas'), currentMapId, mapSeed);
  return world;
}

async function startMatch() {
  if (!network || network.role !== 'host') { showToast('Somente o anfitrião pode iniciar.'); return; }
  if (network.players.size < 2 || network.players.size > 8) { showToast('A sala precisa ter de 2 a 8 jogadores.'); return; }
  currentMapId = MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] || 'neon';
  mapSeed = (window.crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : 0) || (Date.now() >>> 0);
  SHARDS = generateWorldLayout(currentMapId, mapSeed).shards;
  shardsActive = SHARDS.map(() => true);
  eventName = ''; eventEndsAt = 0; eventStartedAt = 0; eventSeed = 0;
  gameEndsAt = Date.now() + ROUND_MS;
  nextEventAt = Date.now() + 6500;
  hazardCooldowns.clear(); teleportCooldowns.clear(); iceMomentumX = 0; iceMomentumZ = 0;
  let index = 0;
  for (const player of network.players.values()) {
    player.score = 0;
    for (const key of ['skillActiveUntil','skillCooldownUntil','dashUntil','bounceUntil','doubleJumpUntil','phaseUntil','magnetUntil','shieldUntil','speedUntil']) player[key] = 0;
    player.x = (index % 4 - 1.5) * 2.5;
    player.y = 0;
    player.z = 27 + Math.floor(index / 4) * 1.8;
    player.spawnX = player.x;
    player.spawnZ = player.z;
    player.yaw = 0;
    player.skillActiveUntil = 0; player.skillCooldownUntil = 0; player.dashUntil = 0; player.bounceUntil = 0; player.bounceTriggerAt = 0; player.doubleJumpUntil = 0; player.phaseUntil = 0; player.magnetUntil = 0; player.shieldUntil = 0; player.speedUntil = 0;
    index++;
  }
  localVelocityY = 0; jumpsUsed = 0; lastBounceTrigger = 0; abilityPendingUntil = 0; nextGlitchTick = Date.now() + 1800;
  try {
    await ensureWorld(currentMapId, mapSeed);
    world.resize();
  } catch (error) {
    showToast('Não foi possível carregar o motor 3D. Confira a internet e tente novamente.');
    console.error(error);
    network.phase = 'lobby';
    renderLobby();
    return;
  }
  network.phase = 'playing';
  showScreen('game');
  network.startMatch(buildPayload());
  updateHud();
  $('game-event-banner').textContent = `MAPA: ${MAPS[currentMapId]?.label || 'NEXUS NEON'} — CORRAM!`;
  updateAbilityButtons();
  $('game-map-name').textContent = MAPS[currentMapId]?.label || 'NEXUS NEON';
  showToast('A PARTIDA COMEÇOU. NÃO CONFIE EM NADA!');
}

function applySnapshot(payload) {
  if (!payload) return;
  if (payload.phase === 'playing') {
    const wasPlaying = gamePhase === 'game';
    const incomingMap = MAPS[payload.mapId] ? payload.mapId : currentMapId;
    const incomingMapSeed = Number(payload.mapSeed) >>> 0;
    const layoutChanged = incomingMap !== currentMapId || incomingMapSeed !== mapSeed;
    currentMapId = incomingMap;
    mapSeed = incomingMapSeed;
    if (layoutChanged || !world) {
      ensureWorld(currentMapId, mapSeed).then(renderer => renderer.resize()).catch(error => {
        showToast('Não foi possível carregar os gráficos 3D neste dispositivo.');
        console.error(error);
      });
    }
    if (!wasPlaying) showScreen('game');
    SHARDS = generateWorldLayout(currentMapId, mapSeed).shards;
    shardsActive = Array.isArray(payload.shards) ? [...payload.shards] : shardsActive;
    gameEndsAt = Date.now() + Math.max(0, Number(payload.timeLeft) || 0) * 1000;
    const incomingEvent = payload.eventName || '';
    const incomingSeed = Number(payload.eventSeed) || 0;
    const incomingElapsed = Math.max(0, Number(payload.eventElapsed) || 0);
    if (incomingEvent !== eventName || incomingSeed !== eventSeed) {
      eventStartedAt = incomingEvent ? Date.now() - incomingElapsed : 0;
      eventSeed = incomingSeed;
    }
    eventName = incomingEvent;
    eventEndsAt = Date.now() + (Number(payload.eventRemaining) || 0);
    $('game-map-name').textContent = MAPS[currentMapId]?.label || 'NEXUS NEON';
    updateEventBanner();
  } else if (payload.phase === 'lobby') {
    if (gamePhase !== 'lobby') showScreen('lobby');
    $('result-modal').classList.add('is-hidden');
    renderLobby();
  }
  updateHud();
}

function chooseEvent() {
  const events = [
    'WALLS_RISE','SLIDING_GATES','POPUP_PLATFORMS','FLOOR_HOLES',
    'ICE_FLOOR','CRYSTAL_SHIFT','WIND_TUNNEL','DARK_MAZE',
    'REVERSE','LOW_GRAVITY','SUPER_SPEED','SCREEN_GLITCH','BIG_HEAD',
    'MOVING_ISLANDS','LASER_SWEEP','PULSE_PILLARS','RING_CLOSING','FALLING_BLOCKS',
    'TELEPORT_PADS','CRYSTAL_ORBIT','CORRUPTION_WALLS','PIXEL_STORM'
  ];
  eventName = events[Math.floor(Math.random() * events.length)];
  eventStartedAt = Date.now();
  eventSeed = Math.floor(Math.random() * 0x7fffffff);
  eventEndsAt = Date.now() + 10500;
  nextEventAt = Date.now() + 16000 + Math.random() * 3500;
  updateEventBanner();
  showToast(eventLabels[eventName] || 'A REALIDADE DEU UMA ESCORREGADA.');
}

const eventLabels = {
  WALLS_RISE: '🧱 PAREDES SURGIRAM! O MAPA FOI DIVIDIDO!',
  SLIDING_GATES: '🚧 PORTÕES MÓVEIS! ENCONTRE UMA PASSAGEM!',
  POPUP_PLATFORMS: '🟪 PLATAFORMAS SUBINDO DO CHÃO!',
  FLOOR_HOLES: '🕳️ BURACOS ABERTOS! NÃO CAIA NELES!',
  ICE_FLOOR: '🧊 GELO NO MAPA! CUIDADO COM A DERRAPAGEM!',
  CRYSTAL_SHIFT: '💎 CAMPO DE CRISTAIS GIRANDO!',
  WIND_TUNNEL: '🌪️ TÚNEIS DE VENTO EMPURRANDO TODO MUNDO!',
  DARK_MAZE: '🌑 LABIRINTO ESCURO! O MAPA MUDOU!',
  REVERSE: '🔄 CONTROLES INVERTIDOS!',
  LOW_GRAVITY: '🌙 GRAVIDADE DE GELATINA!',
  SUPER_SPEED: '⚡ VELOCIDADE ABSURDA!',
  SCREEN_GLITCH: '📺 A REALIDADE BUGOU!',
  BIG_HEAD: '🫨 PERSONAGENS EM TAMANHO GIGANTE!',
  MOVING_ISLANDS: '🪨 ILHAS MÓVEIS! PASSE ENTRE AS PLATAFORMAS!',
  LASER_SWEEP: '🔷 FEIXES DE ENERGIA CRUZANDO A ARENA!',
  PULSE_PILLARS: '🗼 PILARES PULSANTES! OBSERVE O RITMO!',
  RING_CLOSING: '⭕ A ARENA ESTÁ ENCOLHENDO!',
  FALLING_BLOCKS: '📦 BLOCOS CAINDO! NÃO FIQUE PARADO!',
  TELEPORT_PADS: '🌀 PORTAIS LIGADOS! ENTRE E SAIA EM OUTRO LUGAR!',
  CRYSTAL_ORBIT: '💠 OS CRISTAIS ENTRARAM EM ÓRBITA!',
  CORRUPTION_WALLS: '🧩 DADOS CORROMPIDOS! BARREIRAS RASGARAM O MAPA!',
  PIXEL_STORM: '👾 TEMPESTADE DE PIXELS! A REALIDADE ESTÁ FALHANDO!'
};

function updateEventBanner() {
  const active = eventName && eventEndsAt > Date.now();
  $('game-event-banner').textContent = active ? eventLabels[eventName] : `SEM BUGS. ${MAPS[currentMapId]?.label || 'NEXUS NEON'}. POR ENQUANTO.`;
  $('game-event-banner').classList.toggle('hot-event', Boolean(active));
  $('game-screen').classList.toggle('screen-glitch', (eventName === 'SCREEN_GLITCH' || eventName === 'PIXEL_STORM' || eventName === 'CORRUPTION_WALLS') && active);
}

function getMoveInput() {
  let x = input.x;
  let z = input.z;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) z -= 1;
  if (keys.KeyS || keys.ArrowDown) z += 1;
  const length = Math.hypot(x,z);
  if (length > 1) { x /= length; z /= length; }
  return {x,z};
}

function updateLocalPlayer(dt) {
  if (!network || network.phase !== 'playing') return;
  const player = network.players.get(network.localId);
  if (!player) return;
  let {x,z} = getMoveInput();
  const now = Date.now();
  const eventActive = eventEndsAt > now;
  const eventElapsed = eventStartedAt ? (now - eventStartedAt) / 1000 : 0;
  if (eventActive && eventName === 'REVERSE') { x *= -1; z *= -1; }
  if (eventActive && eventName === 'ICE_FLOOR') {
    iceMomentumX = iceMomentumX * .88 + x * .12;
    iceMomentumZ = iceMomentumZ * .88 + z * .12;
    x = x * .38 + iceMomentumX * .62;
    z = z * .38 + iceMomentumZ * .62;
  } else {
    iceMomentumX = x;
    iceMomentumZ = z;
  }
  if (eventActive && (eventName === 'WIND_TUNNEL' || eventName === 'PIXEL_STORM')) {
    x += Math.cos(eventElapsed * 1.25) * .28;
    z += Math.sin(eventElapsed * 1.1) * .24;
  }
  const length = Math.hypot(x,z);
  if (length > 1) { x /= length; z /= length; }
  const sprinting = keys.ShiftLeft || keys.ShiftRight || touchSprint;
  let speed = sprinting ? 10.4 : 7.4;
  if (eventActive && eventName === 'SUPER_SPEED') speed *= 1.55;
  if (player.avatar === 'fox' && Number(player.speedUntil||0) > now) speed *= 2.05;
  if (player.avatar === 'bot' && Number(player.dashUntil||0) > now) {
    x += Number(player.dashX || 0) * 1.25; z += Number(player.dashZ || 0) * 1.25;
  }
  const nextX = Math.max(-WORLD_LIMIT + .8, Math.min(WORLD_LIMIT - .8, player.x + x * speed * dt));
  const nextZ = Math.max(-WORLD_LIMIT + .8, Math.min(WORLD_LIMIT - .8, player.z + z * speed * dt));
  const ghostPhase = Number(player.phaseUntil||0) > now;
  const cubeShield = player.avatar === 'cube' && Number(player.shieldUntil||0) > now;
  const blockedAt = (px,pz) => isLayoutBlocked(px,pz,currentMapId,mapSeed,player.y) || (!cubeShield && isMapBlocked(px,pz,eventActive ? eventName : '',eventElapsed,player.y,eventSeed));
  if (ghostPhase || !blockedAt(nextX,player.z)) player.x = nextX;
  if (ghostPhase || !blockedAt(player.x,nextZ)) player.z = nextZ;
  if (player.avatar === 'slime' && Number(player.bounceTriggerAt||0) > lastBounceTrigger) {
    lastBounceTrigger = Number(player.bounceTriggerAt);
    localVelocityY = 14.3; jumpsUsed = 1;
  }
  const jumpInput = jumpQueued || keys.Space || keys.Numpad0 || touchJump;
  const maxJumps = player.avatar === 'cat' && Number(player.doubleJumpUntil||0) > now ? 2 : 1;
  if (jumpInput && ((player.y <= .001 && jumpsUsed === 0) || (jumpQueued && player.y > .001 && jumpsUsed < maxJumps))) {
    const boosted = player.avatar === 'slime' && Number(player.bounceUntil||0) > now;
    localVelocityY = boosted ? 14.3 : eventActive && eventName === 'LOW_GRAVITY' ? 10.2 : 8.6;
    jumpsUsed++;
  }
  jumpQueued = false;
  const gravity = eventActive && eventName === 'LOW_GRAVITY' ? 10 : 23;
  localVelocityY -= gravity * dt;
  player.y = Math.max(0, player.y + localVelocityY * dt);
  if (player.y === 0) { localVelocityY = 0; jumpsUsed = 0; }
  if (x || z) player.yaw = Math.atan2(x,-z);
}

function hostGameTick(now) {
  if (!network || network.role !== 'host' || network.phase !== 'playing') return;
  if (now >= gameEndsAt) { finishMatch(); return; }
  if (now >= nextEventAt) chooseEvent();
  if (eventName && now >= eventEndsAt) {
    eventName = ''; eventEndsAt = 0; eventStartedAt = 0; eventSeed = 0;
    updateEventBanner();
  }

  const activeEvent = eventEndsAt > now ? eventName : '';
  const eventElapsed = eventStartedAt ? (now - eventStartedAt) / 1000 : 0;
  for (const player of network.players.values()) {
    if (activeEvent === 'TELEPORT_PADS') {
      const lastTeleport = teleportCooldowns.get(player.id) || 0;
      if (now - lastTeleport > 1250) {
        const padIndex = TELEPORT_PADS.findIndex(pad => (player.x - pad.x) ** 2 + (player.z - pad.z) ** 2 < 1.6 ** 2);
        if (padIndex >= 0) {
          const destination = TELEPORT_PADS[TELEPORT_PADS[padIndex].pair];
          player.x = destination.x + (padIndex === 0 ? -1.8 : 1.8);
          player.z = destination.z;
          teleportCooldowns.set(player.id, now);
          if (player.id === network.localId) showToast('PORTAL! Você atravessou a arena.');
        }
      }
    }
    const protectedPlayer = Number(player.shieldUntil||0) > now;
    if (activeEvent === 'FLOOR_HOLES' && !protectedPlayer && isInMapHazard(player.x, player.z, activeEvent)) {
      const lastHit = hazardCooldowns.get(player.id) || 0;
      if (now - lastHit > 1300) {
        player.x = Number.isFinite(player.spawnX) ? player.spawnX : 0;
        player.z = Number.isFinite(player.spawnZ) ? player.spawnZ : 10;
        player.y = 0;
        player.score = Math.max(0, (player.score || 0) - 1);
        hazardCooldowns.set(player.id, now);
        if (player.id === network.localId) showToast('Você caiu! Perdeu 1 fragmento e voltou ao início.');
      }
    }
    const phasedPlayer = Number(player.phaseUntil||0) > now;
    const blockedByLayout = isLayoutBlocked(player.x,player.z,currentMapId,mapSeed,player.y);
    const blockedByEvent = activeEvent && isMapBlocked(player.x,player.z,activeEvent,eventElapsed,player.y,eventSeed);
    if (!phasedPlayer && (blockedByLayout || (blockedByEvent && !protectedPlayer))) {
      player.x = Number.isFinite(player.spawnX) ? player.spawnX : 0;
      player.z = Number.isFinite(player.spawnZ) ? player.spawnZ : 10;
      player.y = 0;
    }
  }

  if (activeEvent === 'SCREEN_GLITCH' && now >= nextGlitchTick) {
    nextGlitchTick = now + 2100;
    for (const player of network.players.values()) {
      if (Number(player.shieldUntil||0) > now) continue;
      const seed = (eventSeed ^ player.id.length * 7919 ^ Math.floor(now / 2100)) >>> 0;
      const angle = ((seed % 6283) / 1000);
      const distance = 1.8 + ((seed >>> 7) % 18) / 10;
      const nx = Math.max(-WORLD_LIMIT + 1, Math.min(WORLD_LIMIT - 1, player.x + Math.cos(angle) * distance));
      const nz = Math.max(-WORLD_LIMIT + 1, Math.min(WORLD_LIMIT - 1, player.z + Math.sin(angle) * distance));
      if (!isLayoutBlocked(nx,nz,currentMapId,mapSeed,player.y)) { player.x=nx; player.z=nz; }
    }
    if (network.players.has(network.localId)) showToast('A REALIDADE REORGANIZOU AS POSIÇÕES!');
  }

  for (let i=0;i<SHARDS.length;i++) {
    if (!shardsActive[i]) continue;
    const base = SHARDS[i];
    const shard = getShardPosition(base.x, base.z, activeEvent, eventSeed, currentMapId, mapSeed);
    for (const player of network.players.values()) {
      const dx = player.x - shard.x, dz = player.z - shard.z;
      const magnet = player.avatar === 'alien' && Number(player.magnetUntil||0) > now;
      const pickupDistanceSq = magnet ? 18.5 : SHARD_PICKUP_DISTANCE_SQ;
      const verticalDistance = Math.abs((player.y || 0) - (base.y || 0));
      if (dx*dx + dz*dz < pickupDistanceSq && verticalDistance < .45) {
        shardsActive[i] = false;
        player.score = (player.score || 0) + 1;
        if (player.score >= SHARD_GOAL) { finishMatch(); return; }
        break;
      }
    }
  }
  if (now - lastSnapshotAt >= 110) {
    lastSnapshotAt = now;
    network.sendSnapshot(buildPayload());
  }
}

function finishMatch() {
  if (!network || network.phase !== 'playing') return;
  network.phase = 'result';
  eventName = ''; eventEndsAt = 0; eventStartedAt = 0; eventSeed = 0;
  const ranking = network.listPlayers().sort((a,b) => (b.score || 0) - (a.score || 0));
  const winner = ranking[0];
  const result = { winner: winner?.name || 'Ninguém', ranking };
  network.sendResult(result);
  showResult(result);
}

function showResult(result) {
  const ranking = Array.isArray(result.ranking) ? result.ranking : [];
  $('result-title').textContent = result.winner ? `${result.winner} VENCEU!` : 'FIM DE PARTIDA';
  $('return-lobby-btn').textContent = network?.role === 'host' ? 'VOLTAR AO LOBBY' : 'AGUARDAR ANFITRIÃO';
  $('result-description').textContent = result.winner === profile.name ? 'Você sobreviveu ao caos. Por enquanto.' : 'A realidade está tentando se recompor.';
  const container = $('result-ranking'); container.replaceChildren();
  ranking.forEach((player,index) => {
    const row = document.createElement('div'); row.className = 'result-row';
    const number = document.createElement('span'); number.textContent = `${index+1}º`;
    const avatar = document.createElement('span'); avatar.textContent = avatarEmoji[player.avatar] || '🤖';
    const name = document.createElement('span'); name.textContent = player.name;
    const score = document.createElement('strong'); score.textContent = `${player.score || 0} fragmentos`;
    row.append(number,avatar,name,score); container.append(row);
  });
  $('result-modal').classList.remove('is-hidden');
}

function returnToLobby() {
  if (!network) return;
  $('result-modal').classList.add('is-hidden');
  if (network.role === 'host') {
    network.phase = 'lobby';
    let index = 0;
    for (const player of network.players.values()) {
      player.score = 0; player.x = (index % 4 - 1.5) * 2.4; player.y = 0; player.z = 10 + Math.floor(index / 4) * 2.2; player.spawnX = player.x; player.spawnZ = player.z; index++;
    }
    SHARDS = generateWorldLayout(currentMapId, mapSeed).shards;
    shardsActive = SHARDS.map(() => true);
    eventName = ''; eventEndsAt = 0; eventStartedAt = 0; eventSeed = 0;
    network.sendSnapshot({ phase:'lobby', players:network.listPlayers(), shards:[], timeLeft:90, eventName:'', eventSeed:0, eventElapsed:0, eventRemaining:0 });
    showScreen('lobby'); renderLobby();
  } else {
    showToast('Aguarde o anfitrião voltar ao lobby.');
  }
}

function activatePlayerAbility(playerId, intent = {}) {
  if (!network || network.role !== 'host' || network.phase !== 'playing') return false;
  const player = network.players.get(playerId);
  if (!player) return false;
  const config = ABILITIES[player.avatar] || ABILITIES.bot;
  const now = Date.now();
  if (Number(player.skillCooldownUntil||0) > now) return false;
  const directionLength = Math.hypot(Number(intent.x)||0, Number(intent.z)||0);
  const yaw = Number.isFinite(Number(intent.yaw)) ? Number(intent.yaw) : Number(player.yaw)||0;
  let dx = directionLength > .1 ? Number(intent.x)/directionLength : Math.sin(yaw);
  let dz = directionLength > .1 ? Number(intent.z)/directionLength : -Math.cos(yaw);
  if (Math.hypot(dx,dz) < .1) { dx = 0; dz = -1; }
  player.skillType = player.avatar;
  player.skillActiveUntil = now + config.duration;
  player.skillCooldownUntil = now + config.cooldown;
  player.skillPulseAt = now;
  if (player.avatar === 'bot') {
    player.dashUntil = now + 1450; player.dashX = dx; player.dashZ = dz;
  } else if (player.avatar === 'slime') {
    player.bounceUntil = now + 4200; player.bounceTriggerAt = now;
    if (player.id === network.localId) { localVelocityY = 14.3; jumpsUsed = 1; lastBounceTrigger = now; }
  } else if (player.avatar === 'cat') {
    player.doubleJumpUntil = now + 6500; jumpsUsed = Math.min(jumpsUsed,1);
  } else if (player.avatar === 'ghost') {
    player.phaseUntil = now + 3600;
  } else if (player.avatar === 'alien') {
    player.magnetUntil = now + 7000;
  } else if (player.avatar === 'cube') {
    player.shieldUntil = now + 5200;
  } else if (player.avatar === 'fox') {
    player.speedUntil = now + 4300;
  } else if (player.avatar === 'orb') {
    let distance = 9.2;
    let nx = player.x, nz = player.z;
    while (distance > 1.5) {
      const testX = Math.max(-WORLD_LIMIT+1,Math.min(WORLD_LIMIT-1,player.x+dx*distance));
      const testZ = Math.max(-WORLD_LIMIT+1,Math.min(WORLD_LIMIT-1,player.z+dz*distance));
      if (!isLayoutBlocked(testX,testZ,currentMapId,mapSeed,0)) { nx=testX; nz=testZ; break; }
      distance -= .8;
    }
    player.x=nx; player.z=nz;
    if (player.id === network.localId) showToast('SALTO DIMENSIONAL!');
  }
  if (player.id === network.localId && player.avatar !== 'orb') showToast(`${config.icon} ${config.label}!`);
  return true;
}

function useAbility() {
  if (!network || network.phase !== 'playing') return;
  const player = network.players.get(network.localId);
  if (!player) return;
  const config = ABILITIES[player.avatar] || ABILITIES.bot;
  const now = Date.now();
  if (Number(player.skillCooldownUntil||0) > now || now < abilityPendingUntil) {
    showToast('Habilidade recarregando...');
    return;
  }
  const intent = { x:input.x, z:input.z, yaw:player.yaw };
  if (network.role === 'host') {
    activatePlayerAbility(network.localId,intent);
  } else {
    abilityPendingUntil = now + 1100;
    network.requestAbility(intent);
    showToast(`${config.icon} ${config.label} solicitada!`);
  }
  updateAbilityButtons();
}

function updateAbilityButtons() {
  const player = network?.players.get(network.localId);
  const config = ABILITIES[player?.avatar] || ABILITIES[profile.avatar] || ABILITIES.bot;
  const cooldown = Math.max(0, Math.ceil(((Number(player?.skillCooldownUntil)||0) - Date.now())/1000));
  for (const id of ['mobile-skill','pc-skill']) {
    const button = $(id);
    if (!button) continue;
    button.innerHTML = cooldown > 0 ? `⌛<small>${cooldown}s</small>` : `${config.icon}<small>SKILL</small>`;
    button.title = `${config.label}: ${config.hint}${cooldown ? ` · ${cooldown}s` : ''}`;
    button.setAttribute('aria-label',button.title);
    button.classList.toggle('cooldown',cooldown>0);
  }
}

function updateHud() {
  if (!network) return;
  const players = network.listPlayers();
  const me = network.players.get(network.localId);
  $('my-score').textContent = me?.score || 0;
  updateAbilityButtons();
  const shardsLeft = shardsActive.reduce((count, active) => count + (active ? 1 : 0), 0);
  $('shards-left').textContent = String(shardsLeft);
  $('game-player-count').textContent = `${players.length}/8`;
  const remaining = Math.max(0, Math.ceil((gameEndsAt - Date.now()) / 1000));
  $('game-timer').textContent = `${String(Math.floor(remaining / 60)).padStart(2,'0')}:${String(remaining % 60).padStart(2,'0')}`;
  const list = $('game-score-list'); list.replaceChildren();
  players.sort((a,b) => (b.score || 0) - (a.score || 0)).forEach(player => {
    const row = document.createElement('div'); row.className = 'score-row';
    const avatar = document.createElement('span'); avatar.className = 'score-avatar'; avatar.textContent = avatarEmoji[player.avatar] || '🤖';
    const name = document.createElement('span'); name.className = 'score-player-name'; name.textContent = player.name;
    const score = document.createElement('span'); score.className = 'score-value'; score.textContent = player.score || 0;
    row.append(avatar,name,score); list.append(row);
  });
}

function resetToHome(destroyNetwork = true) {
  if (destroyNetwork && network) network.leave();
  network = null;
  if (world) { world.dispose(); world = null; }
  $('result-modal').classList.add('is-hidden');
  $('profile-modal').classList.add('is-hidden');
  setMessage('home-message', '');
  showScreen('home');
}

function leaveRoom() {
  resetToHome(true);
  showToast('Você saiu da sala.');
}

function saveProfileFromModal() {
  const candidate = { name: cleanName($('modal-player-name').value), avatar: selectedAvatar };
  if (candidate.name.length < 3) { setMessage('profile-modal-message', 'O nome precisa ter pelo menos 3 caracteres.'); return; }
  if (network) {
    pendingProfile = candidate;
    network.updateProfile(candidate);
  } else {
    saveProfile(candidate);
    $('player-name').value = profile.name;
    closeProfileModal();
  }
}

function renderLoop(now) {
  requestAnimationFrame(renderLoop);
  const dt = Math.min((now - lastFrameAt) / 1000, .045);
  lastFrameAt = now;
  if (gamePhase !== 'game' || !network || network.phase !== 'playing') return;

  updateLocalPlayer(dt);
  if (network.role === 'client' && now - lastPositionAt > 55) {
    const player = network.players.get(network.localId);
    if (player) {
      lastPositionAt = now;
      network.sendPosition({ x:player.x, y:player.y, z:player.z, yaw:player.yaw });
    }
  }
  hostGameTick(Date.now());
  if (Date.now() > abilityPendingUntil) abilityPendingUntil = 0;
  if (world) {
    const activeEvent = eventName && eventEndsAt > Date.now() ? eventName : '';
    const eventElapsed = eventStartedAt ? Math.max(0, (Date.now() - eventStartedAt) / 1000) : 0;
    world.update(dt, network.listPlayers(), network.localId, shardsActive, activeEvent, eventElapsed, eventSeed);
  }
  if (now - lastHudAt > 120) { lastHudAt = now; updateHud(); updateEventBanner(); }
}

function setTouchButton(buttonId, setter) {
  const button = $(buttonId);
  const activePointers = new Set();
  const setPressed = value => {
    setter(value);
    button.classList.toggle('pressed', value);
  };

  if ('PointerEvent' in window) {
    button.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      activePointers.add(event.pointerId);
      setPressed(true);
      try { button.setPointerCapture(event.pointerId); } catch { /* Capture is optional on older mobile browsers. */ }
    }, { passive: false });
    const release = event => {
      if (!activePointers.delete(event.pointerId)) return;
      setPressed(activePointers.size > 0);
    };
    window.addEventListener('pointerup', release, { passive: false });
    window.addEventListener('pointercancel', release, { passive: false });
    button.addEventListener('lostpointercapture', release);
  } else {
    // Older iOS/Android WebViews without Pointer Events.
    button.addEventListener('touchstart', event => {
      event.preventDefault();
      for (const touch of event.changedTouches) activePointers.add(touch.identifier);
      setPressed(true);
    }, { passive: false });
    const releaseTouch = event => {
      for (const touch of event.changedTouches) activePointers.delete(touch.identifier);
      setPressed(activePointers.size > 0);
      if (event.cancelable) event.preventDefault();
    };
    window.addEventListener('touchend', releaseTouch, { passive: false });
    window.addEventListener('touchcancel', releaseTouch, { passive: false });
  }
  button.addEventListener('contextmenu', event => event.preventDefault());
  return () => { activePointers.clear(); setPressed(false); };
}

function installTouchControls() {
  const base = $('joystick-base');
  const knob = $('joystick-knob');
  let activeTouchId = null;
  let resetSprint = () => {};
  let resetJump = () => {};

  const resetJoystick = () => {
    activeTouchId = null;
    joyPointer = null;
    input.x = 0;
    input.z = 0;
    knob.style.transform = 'translate(0px, 0px)';
  };

  const updateJoystick = (clientX, clientY) => {
    const rect = base.getBoundingClientRect();
    const maxRadius = Math.max(24, Math.min(rect.width, rect.height) * .32);
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    if (distance > maxRadius) {
      dx = dx / distance * maxRadius;
      dy = dy / distance * maxRadius;
    }
    input.x = Math.max(-1, Math.min(1, dx / maxRadius));
    input.z = Math.max(-1, Math.min(1, dy / maxRadius));
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  if ('PointerEvent' in window) {
    base.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (activeTouchId !== null) return;
      event.preventDefault();
      activeTouchId = event.pointerId;
      joyPointer = event.pointerId;
      try { base.setPointerCapture(event.pointerId); } catch { /* Window-level listeners remain as fallback. */ }
      updateJoystick(event.clientX, event.clientY);
    }, { passive: false });

    window.addEventListener('pointermove', event => {
      if (activeTouchId !== event.pointerId) return;
      if (event.cancelable) event.preventDefault();
      updateJoystick(event.clientX, event.clientY);
    }, { passive: false });

    const endPointer = event => {
      if (activeTouchId === event.pointerId) resetJoystick();
    };
    window.addEventListener('pointerup', endPointer, { passive: true });
    window.addEventListener('pointercancel', endPointer, { passive: true });
    base.addEventListener('lostpointercapture', endPointer);
  } else {
    base.addEventListener('touchstart', event => {
      if (activeTouchId !== null) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      event.preventDefault();
      activeTouchId = touch.identifier;
      joyPointer = touch.identifier;
      updateJoystick(touch.clientX, touch.clientY);
    }, { passive: false });

    window.addEventListener('touchmove', event => {
      if (activeTouchId === null) return;
      const touch = Array.from(event.touches).find(item => item.identifier === activeTouchId);
      if (!touch) return;
      event.preventDefault();
      updateJoystick(touch.clientX, touch.clientY);
    }, { passive: false });

    const endTouch = event => {
      if (Array.from(event.changedTouches).some(item => item.identifier === activeTouchId)) resetJoystick();
    };
    window.addEventListener('touchend', endTouch, { passive: false });
    window.addEventListener('touchcancel', endTouch, { passive: false });
  }

  resetSprint = setTouchButton('mobile-sprint', value => { touchSprint = value; });
  resetJump = setTouchButton('mobile-jump', value => {
    if (value) jumpQueued = true;
    touchJump = value;
  });

  window.addEventListener('blur', () => {
    resetJoystick();
    resetSprint();
    resetJump();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetJoystick();
      resetSprint();
      resetJump();
    }
  });
  base.addEventListener('contextmenu', event => event.preventDefault());
}

function installDesktopControls() {
  const controls = $('pc-controls');
  if (!controls) return;
  const directions = new Map();
  const refresh = () => {
    let x = 0, z = 0;
    for (const direction of directions.values()) { x += direction.x; z += direction.z; }
    const length = Math.hypot(x, z);
    input.x = length > 1 ? x / length : x;
    input.z = length > 1 ? z / length : z;
  };
  controls.querySelectorAll('[data-direction]').forEach(button => {
    const vectors = { up:{x:0,z:-1}, down:{x:0,z:1}, left:{x:-1,z:0}, right:{x:1,z:0} };
    const direction = vectors[button.dataset.direction];
    if (!direction) return;
    const ownPointers = new Set();
    button.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      directions.set(event.pointerId, direction);
      ownPointers.add(event.pointerId);
      refresh();
      try { button.setPointerCapture(event.pointerId); } catch { /* window release remains active */ }
      button.classList.add('pressed');
    }, { passive:false });
    const release = event => {
      if (!directions.delete(event.pointerId)) return;
      ownPointers.delete(event.pointerId);
      refresh();
      button.classList.toggle('pressed', ownPointers.size > 0);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });
  const sprint = $('pc-sprint');
  const jump = $('pc-jump');
  if (sprint) setTouchButton('pc-sprint', value => { touchSprint = value; });
  if (jump) setTouchButton('pc-jump', value => { if (value) jumpQueued = true; touchJump = value; });
  const releaseAll = () => { directions.clear(); refresh(); controls.querySelectorAll('.pressed').forEach(button => button.classList.remove('pressed')); };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
}

// Profile picker on the home screen.
$('player-name').value = profile.name;
$('player-name').addEventListener('input', updateProfilePreview);
$('avatar-picker').querySelectorAll('.avatar-option').forEach(button => {
  button.addEventListener('click', () => { selectedAvatar = button.dataset.avatar; updateProfilePreview(); });
});
updateProfilePreview();
buildModalAvatarPicker();
$('create-room-btn').addEventListener('click', createRoom);
$('join-room-btn').addEventListener('click', joinRoom);
$('room-code-input').addEventListener('keydown', event => { if (event.key === 'Enter') joinRoom(); });
$('room-code-input').addEventListener('input', () => { $('room-code-input').value = $('room-code-input').value.toUpperCase().replace(/[^A-Z0-9 -]/g,''); });
$('start-match-btn').addEventListener('click', startMatch);
$('copy-room-code-btn').addEventListener('click', async () => {
  const code = network?.roomCode || '';
  try { await navigator.clipboard.writeText(code); showToast('Código copiado!'); }
  catch { showToast(`Código da sala: ${code}`); }
});
$('lobby-leave-top').addEventListener('click', leaveRoom);
$('game-leave-btn').addEventListener('click', leaveRoom);
$('mobile-skill').addEventListener('click', useAbility);
$('pc-skill').addEventListener('click', useAbility);
$('edit-profile-btn').addEventListener('click', openProfileModal);
$('close-profile-modal').addEventListener('click', closeProfileModal);
$('save-profile-btn').addEventListener('click', saveProfileFromModal);
$('modal-player-name').addEventListener('keydown', event => { if (event.key === 'Enter') saveProfileFromModal(); });
$('return-lobby-btn').addEventListener('click', returnToLobby);
$('profile-modal').addEventListener('click', event => { if (event.target === $('profile-modal')) closeProfileModal(); });

window.addEventListener('keydown', event => {
  if (gamePhase !== 'game') return;
  keys[event.code] = true;
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)) event.preventDefault();
  if ((event.code === 'Space' || event.code === 'Numpad0') && !event.repeat) jumpQueued = true;
  if (event.code === 'KeyQ' && !event.repeat) useAbility();
});
window.addEventListener('keyup', event => { keys[event.code] = false; });
window.addEventListener('blur', () => { Object.keys(keys).forEach(key => keys[key] = false); input.x = 0; input.z = 0; touchSprint = false; touchJump = false; });
window.addEventListener('beforeunload', () => { try { network?.leave(); } catch {} });
installTouchControls();
installDesktopControls();
requestAnimationFrame(renderLoop);
