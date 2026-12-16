const PEER_IMPORTS = [
  'https://esm.sh/peerjs@1.5.5?bundle',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/+esm'
];
const PEER_OPTIONS = {
  debug: 1,
  host: '0.peerjs.com',
  port: 443,
  path: '/',
  secure: true,
  config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
};

let peerConstructorPromise;
async function loadPeerConstructor() {
  if (typeof window !== 'undefined' && typeof window.Peer === 'function') return window.Peer;
  if (!peerConstructorPromise) {
    peerConstructorPromise = (async () => {
      let lastError;
      for (const url of PEER_IMPORTS) {
        try {
          const module = await import(url);
          const Peer = module.default?.default || module.default || module.Peer || module;
          if (typeof Peer === 'function') return Peer;
          throw new Error('A biblioteca PeerJS carregou em um formato inesperado.');
        } catch (error) {
          lastError = error;
        }
      }
      // UMD fallback: useful on browsers/CDN combinations where ESM proxy imports fail.
      for (const url of ['https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js']) {
        try {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url; script.async = true;
            script.onload = resolve; script.onerror = () => reject(new Error(`Falha ao carregar ${url}`));
            document.head.append(script);
          });
          if (typeof window.Peer === 'function') return window.Peer;
        } catch (error) { lastError = error; }
      }
      throw new Error(`Não foi possível carregar o multiplayer. Verifique sua internet ou tente recarregar. ${lastError?.message || ''}`.trim());
    })();
  }
  try { return await peerConstructorPromise; }
  catch (error) { peerConstructorPromise = null; throw error; }
}

const randomCode = () => 'BUGOU' + Array.from(crypto.getRandomValues(new Uint8Array(4)), n => (n % 36).toString(36)).join('').toUpperCase();
const cleanCode = code => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const cleanName = name => String(name || '').normalize('NFKC').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 16);
const nameKey = name => cleanName(name).toLocaleLowerCase('pt-BR');
const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : 0));
const PLAYER_COLORS = [0x61eadc,0xff74a7,0xffdf76,0xa58dff,0x8eec82,0xff986d,0x76adff,0xed91f1];

export class MultiplayerRoom {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.peer = null;
    this.hostConnection = null;
    this.connections = new Map();
    this.players = new Map();
    this.localId = null;
    this.roomCode = '';
    this.role = null;
    this.phase = 'menu';
    this.destroyed = false;
    this.pendingJoinTimer = null;
  }

  emit(type, payload = {}) {
    this.onEvent(type, payload);
  }

  async create(profile) {
    this.role = 'host';
    this.phase = 'connecting';
    const Peer = await loadPeerConstructor();
    let lastError;

    // A short, easy-to-share room code is also the PeerJS peer ID.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomCode();
      const peer = new Peer(code, PEER_OPTIONS);
      this.peer = peer;
      this.attachPeerFailure(peer);
      peer.on('connection', connection => this.attachHostConnection(connection));
      try {
        const id = await this.waitForPeerOpen(peer, 16000);
        this.localId = id;
        this.roomCode = id;
        this.players.set(id, this.makePlayer(id, profile, 0));
        this.phase = 'lobby';
        this.emit('created', { roomCode: this.roomCode, localId: this.localId, players: this.listPlayers() });
        return { roomCode: this.roomCode, localId: this.localId };
      } catch (error) {
        lastError = error;
        try { peer.destroy(); } catch {}
        this.peer = null;
        if (error?.type === 'unavailable-id' || /unavailable-id/i.test(error?.message || '')) continue;
        break;
      }
    }
    this.role = null;
    throw new Error(lastError?.message || 'O servidor de salas não respondeu. Tente criar a sala novamente.');
  }

  async join(code, profile) {
    const roomCode = cleanCode(code);
    if (!roomCode || roomCode.length < 7) throw new Error('Digite um código de sala válido.');
    this.role = 'client';
    this.phase = 'connecting';
    const Peer = await loadPeerConstructor();
    const peer = new Peer(undefined, PEER_OPTIONS);
    this.peer = peer;
    this.attachPeerFailure(peer);
    const id = await this.waitForPeerOpen(peer, 16000);
    this.localId = id;
    this.roomCode = roomCode;

    return new Promise((resolve, reject) => {
      let settled = false;
      const finishError = error => {
        if (settled) return;
        settled = true;
        clearTimeout(this.pendingJoinTimer);
        this.destroy();
        reject(error instanceof Error ? error : new Error(String(error)));
      };

      this.pendingJoinTimer = setTimeout(() => finishError(new Error('A sala não respondeu. Confira o código e veja se o anfitrião ainda está conectado.')), 18000);
      const connection = peer.connect(roomCode, { reliable: true, serialization: 'json' });
      this.hostConnection = connection;
      connection.on('open', () => {
        connection.send({ type: 'hello', profile: this.serializeProfile(profile) });
      });
      connection.on('data', message => {
        if (!message || typeof message !== 'object') return;
        if (message.type === 'welcome') {
          if (settled) return;
          settled = true;
          clearTimeout(this.pendingJoinTimer);
          this.phase = message.payload?.phase || 'lobby';
          this.replacePlayers(message.payload?.players || []);
          this.emit('joined', { roomCode: this.roomCode, players: this.listPlayers(), payload: message.payload });
          resolve({ roomCode: this.roomCode, localId: this.localId });
          return;
        }
        if (message.type === 'error') {
          const error = new Error(message.message || 'Não foi possível entrar na sala.');
          this.emit('room-error', { message: error.message, code: message.code });
          finishError(error);
          return;
        }
        this.handleClientMessage(message);
      });
      connection.on('error', error => finishError(new Error(error?.message || 'Falha ao conectar com o anfitrião.')));
      connection.on('close', () => {
        if (!settled && this.phase === 'connecting') finishError(new Error('A conexão com a sala foi encerrada antes da entrada.'));
        else if (!this.destroyed && this.phase !== 'menu') {
          this.phase = 'menu';
          this.emit('host-left', { message: 'O anfitrião encerrou a sala.' });
        }
      });
    });
  }

  waitForPeerOpen(peer, timeoutMs) {
    return new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        reject(new Error('O serviço de salas demorou para responder. Tente novamente.'));
      }, timeoutMs);
      peer.on('open', id => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(id);
      });
      peer.on('error', error => {
        if (done) return;
        // Keep the peer alive for transient errors such as a temporary disconnection.
        if (error?.type === 'unavailable-id' || error?.type === 'invalid-id' || error?.type === 'network' || error?.type === 'server-error') {
          done = true;
          clearTimeout(timer);
          reject(error);
        }
      });
    });
  }

  attachPeerFailure(peer) {
    peer.on('disconnected', () => {
      if (!this.destroyed) this.emit('connection-warning', { message: 'Conexão com o serviço de salas interrompida.' });
    });
    peer.on('error', error => {
      if (this.destroyed) return;
      if (error?.type !== 'unavailable-id' && error?.type !== 'invalid-id') {
        this.emit('connection-warning', { message: `Conexão: ${error?.type || 'erro de rede'}.` });
      }
    });
  }

  makePlayer(id, profile, index) {
    const name = cleanName(profile?.name);
    const usedColors = new Set([...this.players.values()].map(player => player.color));
    const color = PLAYER_COLORS.find(candidate => !usedColors.has(candidate)) ?? PLAYER_COLORS[index % PLAYER_COLORS.length];
    return {
      id,
      name: name || `Jogador${index + 1}`,
      avatar: this.validAvatar(profile?.avatar),
      color,
      score: 0,
      x: (index % 4 - 1.5) * 2.4,
      y: 0,
      z: 9 + Math.floor(index / 4) * 2.2,
      yaw: 0,
      connected: true,
      skillCooldownUntil: 0,
      skillActiveUntil: 0
    };
  }

  validAvatar(avatar) {
    const allowed = ['bot', 'slime', 'cat', 'ghost', 'alien', 'cube', 'fox', 'orb'];
    return allowed.includes(avatar) ? avatar : 'bot';
  }

  serializeProfile(profile) {
    return { name: cleanName(profile?.name), avatar: this.validAvatar(profile?.avatar) };
  }

  isNameTaken(name, exceptId = null) {
    const key = nameKey(name);
    return [...this.players.values()].some(player => player.id !== exceptId && nameKey(player.name) === key);
  }

  attachHostConnection(connection) {
    this.connections.set(connection.peer, connection);
    connection.on('data', message => this.handleHostMessage(connection.peer, connection, message));
    connection.on('close', () => {
      this.connections.delete(connection.peer);
      if (this.players.delete(connection.peer)) {
        this.emit('players', { players: this.listPlayers() });
        this.broadcast({ type: 'snapshot', payload: this.lobbyPayload() });
      }
    });
    connection.on('error', () => this.connections.delete(connection.peer));
  }

  handleHostMessage(id, connection, message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'hello') {
      if (this.phase !== 'lobby') {
        connection.send({ type: 'error', code: 'GAME_STARTED', message: 'A partida já começou. Entre na próxima sala.' });
        setTimeout(() => connection.close(), 150);
        return;
      }
      if (this.players.size >= 8) {
        connection.send({ type: 'error', code: 'ROOM_FULL', message: 'Sala cheia! O limite é de 8 jogadores.' });
        setTimeout(() => connection.close(), 150);
        return;
      }
      const profile = this.serializeProfile(message.profile);
      if (profile.name.length < 3) {
        connection.send({ type: 'error', code: 'INVALID_NAME', message: 'Seu nome precisa ter pelo menos 3 caracteres.' });
        setTimeout(() => connection.close(), 150);
        return;
      }
      if (this.isNameTaken(profile.name)) {
        connection.send({ type: 'error', code: 'NAME_TAKEN', message: 'Esse nome já está sendo usado nesta sala. Escolha outro.' });
        setTimeout(() => connection.close(), 250);
        return;
      }
      this.players.set(id, this.makePlayer(id, profile, this.players.size));
      connection.send({ type: 'welcome', payload: this.lobbyPayload() });
      this.emit('players', { players: this.listPlayers() });
      this.broadcast({ type: 'snapshot', payload: this.lobbyPayload() }, id);
      this.emit('notice', { message: `${profile.name} entrou na sala.` });
      return;
    }

    const player = this.players.get(id);
    if (!player) return;
    if (message.type === 'position' && this.phase === 'playing') {
      player.x = clamp(message.x, -33.2, 33.2);
      player.y = clamp(message.y, 0, 5);
      player.z = clamp(message.z, -33.2, 33.2);
      player.yaw = clamp(message.yaw, -Math.PI * 2, Math.PI * 2);
    } else if (message.type === 'ability' && this.phase === 'playing') {
      const intent = message.intent && typeof message.intent === 'object' ? {
        x: clamp(message.intent.x, -1, 1),
        z: clamp(message.intent.z, -1, 1),
        yaw: clamp(message.intent.yaw, -Math.PI * 2, Math.PI * 2)
      } : {};
      this.emit('ability-request', { playerId: id, intent });
    } else if (message.type === 'leave') {
      this.players.delete(id);
      this.emit('players', { players: this.listPlayers() });
      this.broadcast({ type: 'snapshot', payload: this.lobbyPayload() });
    } else if (message.type === 'profile') {
      const profile = this.serializeProfile(message.profile);
      if (profile.name.length < 3) {
        connection.send({ type: 'profile-result', ok: false, message: 'O nome precisa ter pelo menos 3 caracteres.' });
        return;
      }
      if (this.isNameTaken(profile.name, id)) {
        connection.send({ type: 'profile-result', ok: false, message: 'Esse nome já está em uso nesta sala. Escolha outro.' });
        return;
      }
      player.name = profile.name;
      player.avatar = profile.avatar;
      connection.send({ type: 'profile-result', ok: true, profile });
      this.emit('players', { players: this.listPlayers() });
      this.broadcast({ type: 'snapshot', payload: this.lobbyPayload() });
    }
  }

  handleClientMessage(message) {
    if (message.type === 'snapshot' || message.type === 'start') {
      this.phase = message.payload?.phase || this.phase;
      this.replacePlayers(message.payload?.players || []);
      this.emit('snapshot', { payload: message.payload });
    } else if (message.type === 'result') {
      this.phase = 'result';
      this.emit('result', message.payload || {});
    } else if (message.type === 'profile-result') {
      this.emit('profile-result', message);
    } else if (message.type === 'notice') {
      this.emit('notice', { message: message.message || '' });
    }
  }

  replacePlayers(players) {
    const incoming = new Map();
    for (const raw of players) {
      if (!raw || typeof raw.id !== 'string') continue;
      const previous = this.players.get(raw.id);
      incoming.set(raw.id, {
        ...previous,
        ...raw,
        name: cleanName(raw.name),
        avatar: this.validAvatar(raw.avatar),
        score: clamp(raw.score, 0, 999)
      });
    }
    this.players = incoming;
    this.emit('players', { players: this.listPlayers() });
  }

  listPlayers() {
    return [...this.players.values()].map(player => ({ ...player }));
  }

  lobbyPayload() {
    return { phase: this.phase, players: this.listPlayers(), shards: [], timeLeft: 90, eventName: '', eventRemaining: 0 };
  }

  broadcast(message, exceptId = null) {
    for (const [id, connection] of this.connections) {
      if (id !== exceptId && connection.open) {
        try { connection.send(message); } catch { /* A closed connection is removed by its close event. */ }
      }
    }
  }

  startMatch(payload) {
    if (this.role !== 'host' || this.players.size < 2 || this.players.size > 8) return false;
    this.phase = 'playing';
    this.broadcast({ type: 'start', payload });
    return true;
  }

  sendSnapshot(payload) {
    if (this.role === 'host') this.broadcast({ type: 'snapshot', payload });
  }

  sendResult(payload) {
    if (this.role !== 'host') return;
    this.phase = 'result';
    this.broadcast({ type: 'result', payload });
  }

  sendPosition(position) {
    if (this.role === 'client' && this.hostConnection?.open) {
      this.hostConnection.send({ type: 'position', ...position });
    }
  }

  requestAbility(intent = {}) {
    if (this.role === 'client' && this.hostConnection?.open) {
      this.hostConnection.send({ type: 'ability', intent });
      return true;
    }
    return false;
  }

  updateProfile(profile) {
    const normalized = this.serializeProfile(profile);
    if (normalized.name.length < 3) {
      this.emit('profile-result', { ok: false, message: 'O nome precisa ter pelo menos 3 caracteres.' });
      return;
    }
    if (this.role === 'client') {
      if (this.hostConnection?.open) this.hostConnection.send({ type: 'profile', profile: normalized });
      else this.emit('profile-result', { ok: false, message: 'Você não está conectado à sala.' });
      return;
    }
    if (this.role === 'host') {
      if (this.isNameTaken(normalized.name, this.localId)) {
        this.emit('profile-result', { ok: false, message: 'Esse nome já está em uso nesta sala. Escolha outro.' });
        return;
      }
      const me = this.players.get(this.localId);
      if (!me) return;
      me.name = normalized.name;
      me.avatar = normalized.avatar;
      this.emit('profile-result', { ok: true, profile: normalized });
      this.emit('players', { players: this.listPlayers() });
      this.broadcast({ type: 'snapshot', payload: this.lobbyPayload() });
    }
  }

  leave() {
    if (this.role === 'client' && this.hostConnection?.open) {
      try { this.hostConnection.send({ type: 'leave' }); } catch {}
    }
    this.destroy();
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.pendingJoinTimer);
    try { this.hostConnection?.close(); } catch {}
    for (const connection of this.connections.values()) {
      try { connection.close(); } catch {}
    }
    this.connections.clear();
    try { this.peer?.destroy(); } catch {}
    this.peer = null;
    this.hostConnection = null;
    this.players.clear();
    this.role = null;
    this.localId = null;
    this.roomCode = '';
    this.phase = 'menu';
  }
}

export { cleanCode, cleanName };
