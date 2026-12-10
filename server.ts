import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ChatMessage,
  ClientToServerMessage,
  PlayerProfile,
  PublicRoomSummary,
  RoomSettings,
  ServerToClientMessage,
} from './src/shared/mahjongTypes.ts';
import { MahjongRoom } from './src/server/mahjongRoom.ts';
import { ADMIN_USERNAME, store } from './src/server/store.ts';

const PORT = 3000;

const app = express();
app.use(express.json());

// Active rooms & matchmaking state
const roomsById = new Map<string, MahjongRoom>();
const roomCodeToId = new Map<string, string>();
const playerToRoomId = new Map<string, string>();
// Strict 1 active WebSocket per player account (1 akun = 1 HP/perangkat)
const socketByPlayerId = new Map<string, WebSocket>();
const socketToPlayerId = new Map<WebSocket, string>();
const matchmakingQueue: string[] = [];

function sendToSocket(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sendToPlayer(playerId: string, msg: ServerToClientMessage): void {
  const ws = socketByPlayerId.get(playerId);
  if (ws) {
    sendToSocket(ws, msg);
  }
}

function kickPreviousSocket(playerId: string, reason: string): void {
  const oldWs = socketByPlayerId.get(playerId);
  if (oldWs) {
    sendToSocket(oldWs, { type: 'auth:kicked', reason });
    socketToPlayerId.delete(oldWs);
    socketByPlayerId.delete(playerId);
    try {
      oldWs.close(4001, 'Replaced by new session');
    } catch {
      // ignore
    }
  }
}

function broadcastQueueStatus(): void {
  for (const playerId of socketByPlayerId.keys()) {
    const inQueue = matchmakingQueue.includes(playerId);
    sendToPlayer(playerId, {
      type: 'queue:update',
      inQueue,
      queueSize: matchmakingQueue.length,
    });
  }
}

function broadcastRoomState(room: MahjongRoom): void {
  const roomState = room.getRoomState();
  const recipients = new Set<string>();
  for (const seat of room.seats) {
    if (seat.playerId && !seat.isBot) recipients.add(seat.playerId);
  }
  if (room.hubControllerId) {
    recipients.add(room.hubControllerId);
  }

  for (const pid of recipients) {
    if (room.status === 'waiting') {
      sendToPlayer(pid, { type: 'room:state', room: roomState });
    } else {
      const gameState = room.getGameStateForPlayer(pid);
      if (gameState) {
        sendToPlayer(pid, { type: 'game:state', game: gameState });
      }
    }
  }
}

function broadcastRoomChat(room: MahjongRoom, message: ChatMessage): void {
  const recipients = new Set<string>();
  for (const seat of room.seats) {
    if (seat.playerId && !seat.isBot) recipients.add(seat.playerId);
  }
  if (room.hubControllerId) recipients.add(room.hubControllerId);

  for (const pid of recipients) {
    sendToPlayer(pid, { type: 'game:chat', message });
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  if (roomCodeToId.has(code)) return generateRoomCode();
  return code;
}

function destroyRoom(room: MahjongRoom): void {
  room.dispose();
  roomsById.delete(room.roomId);
  roomCodeToId.delete(room.code);
  for (const seat of room.seats) {
    if (seat.playerId && !seat.isBot && playerToRoomId.get(seat.playerId) === room.roomId) {
      playerToRoomId.delete(seat.playerId);
    }
  }
  if (room.hubControllerId && playerToRoomId.get(room.hubControllerId) === room.roomId) {
    playerToRoomId.delete(room.hubControllerId);
  }
}

function removeFromQueue(playerId: string): void {
  const idx = matchmakingQueue.indexOf(playerId);
  if (idx >= 0) {
    matchmakingQueue.splice(idx, 1);
    broadcastQueueStatus();
  }
}

function tryMatchmake(): void {
  while (matchmakingQueue.length >= 4) {
    const pickedIds = matchmakingQueue.splice(0, 4);
    const profiles: PlayerProfile[] = [];
    for (const pid of pickedIds) {
      const p = store.getProfile(pid);
      if (p) profiles.push(p);
    }
    if (profiles.length < 4) {
      for (const p of profiles) matchmakingQueue.unshift(p.id);
      break;
    }

    const roomId = `ranked_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const code = generateRoomCode();
    const settings: RoomSettings = {
      name: 'Meja Ranked Sesara',
      gameLength: 'east',
      redFives: true,
      kuitan: true,
      bonusTiles: false,
      turnSeconds: 20,
      isRanked: true,
      isPublic: false,
    };

    const room = new MahjongRoom(
      roomId,
      code,
      profiles[0],
      settings,
      broadcastRoomState,
      broadcastRoomChat,
      false
    );
    roomsById.set(roomId, room);
    roomCodeToId.set(code, roomId);
    playerToRoomId.set(profiles[0].id, roomId);

    for (let i = 1; i < 4; i++) {
      room.addPlayer(profiles[i]);
      playerToRoomId.set(profiles[i].id, roomId);
    }

    room.startMatch();
  }
  broadcastQueueStatus();
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function requireAdmin(req: express.Request, res: express.Response): PlayerProfile | null {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token sesi admin wajib disertakan.' });
    return null;
  }
  const profile = store.verifyToken(token);
  if (!profile) {
    res.status(401).json({ error: 'Sesi admin telah berakhir atau tidak valid.' });
    return null;
  }
  if (!profile.isAdmin) {
    res.status(403).json({ error: 'Akses ditolak. Khusus akun Admin Sesara.' });
    return null;
  }
  return profile;
}

// Auth Endpoints (1 Akun = 1 Pemain)
app.get('/api/auth/admin-status', (_req, res) => {
  res.json({
    needsClaim: store.isAdminClaimRequired(),
    username: ADMIN_USERNAME,
  });
});

app.post('/api/auth/admin-claim', (req, res) => {
  const { password, name } = req.body as { password?: string; name?: string };
  if (typeof password !== 'string') {
    res.status(400).json({ error: 'Kata sandi admin wajib diisi.' });
    return;
  }
  const result = store.claimAdminAccount(password, typeof name === 'string' ? name : undefined);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, profile: result.profile });
});

app.post('/api/auth/register', (req, res) => {
  const { username, name, password } = req.body as {
    username?: string;
    name?: string;
    password?: string;
  };
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
    return;
  }
  const result = store.registerAccount(username, typeof name === 'string' ? name : username, password);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, profile: result.profile });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
    return;
  }
  const result = store.loginAccount(username, password);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  if (result.replacedOldSession) {
    kickPreviousSocket(
      result.profile.id,
      'Akun Anda baru saja masuk dari HP/perangkat lain. Aturan Sesara Mahjong: 1 akun hanya untuk 1 pemain aktif.'
    );
  }
  res.json({ token: result.token, profile: result.profile });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const prof = store.verifyToken(token);
    if (prof) {
      removeFromQueue(prof.id);
      kickPreviousSocket(prof.id, 'Anda telah keluar dari akun.');
    }
    store.revokeToken(token);
  }
  res.json({ ok: true });
});

app.post('/api/profile/name', (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return;
  }
  const profile = store.verifyToken(token);
  if (!profile) {
    res.status(401).json({ error: 'Sesi telah berakhir atau digantikan di perangkat lain.' });
    return;
  }
  const { name } = req.body as { name?: string };
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nama tampilan minimal 2 karakter.' });
    return;
  }
  const updated = store.updateDisplayName(profile.id, name);
  res.json({ profile: updated });
});

// Admin Management Endpoints
app.get('/api/admin/overview', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const rooms = Array.from(roomsById.values()).map((room) => ({
    roomId: room.roomId,
    code: room.code,
    name: room.settings.name,
    status: room.status,
    gameLength: room.settings.gameLength,
    isRanked: room.settings.isRanked,
    isHub: Boolean(room.hubControllerId),
    playerCount: room.getOccupiedCount(),
    humanCount: room.getHumanCount(),
    seats: room.seats.map((s) => ({
      seatIndex: s.seatIndex,
      name: s.name,
      isBot: s.isBot,
      connected: s.isConnected,
    })),
  }));

  res.json({
    rooms,
    queueSize: matchmakingQueue.length,
    players: store.getAllProfiles(),
  });
});

app.post('/api/admin/rooms/:roomId/close', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const room = roomsById.get(req.params.roomId);
  if (!room) {
    res.status(404).json({ error: 'Meja tidak ditemukan atau sudah ditutup.' });
    return;
  }

  const recipients = new Set<string>();
  for (const seat of room.seats) {
    if (seat.playerId && !seat.isBot) recipients.add(seat.playerId);
  }
  if (room.hubControllerId) {
    recipients.add(room.hubControllerId);
  }

  for (const pid of recipients) {
    sendToPlayer(pid, { type: 'room:state', room: null });
    sendToPlayer(pid, { type: 'error', message: 'Meja ditutup oleh Admin Sesara.' });
  }

  destroyRoom(room);
  res.json({ ok: true });
});

app.post('/api/admin/players/:playerId/reset', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const updated = store.resetPlayerStats(req.params.playerId);
  if (!updated) {
    res.status(404).json({ error: 'Akun pemain tidak ditemukan.' });
    return;
  }
  res.json({ profile: updated });
});

app.delete('/api/admin/players/:playerId', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const targetId = req.params.playerId;
  if (targetId === admin.id) {
    res.status(400).json({ error: 'Akun admin tidak dapat dihapus.' });
    return;
  }

  removeFromQueue(targetId);
  const activeRoomId = playerToRoomId.get(targetId);
  if (activeRoomId) {
    const room = roomsById.get(activeRoomId);
    if (room) {
      room.removePlayer(targetId);
      if (room.getHumanCount() === 0) {
        destroyRoom(room);
      } else {
        broadcastRoomState(room);
      }
    }
    playerToRoomId.delete(targetId);
  }

  kickPreviousSocket(targetId, 'Akun Anda telah dihapus oleh Admin Sesara.');
  const deleted = store.deletePlayerAccount(targetId);
  if (!deleted) {
    res.status(404).json({ error: 'Akun pemain tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

// Public / Query Endpoints
app.get('/api/leaderboard', (_req, res) => {
  res.json({ players: store.getLeaderboard(50) });
});

app.get('/api/profile/:id', (req, res) => {
  const profile = store.getProfile(req.params.id);
  const matches = store.getPlayerMatches(req.params.id, 20);
  res.json({ profile, matches });
});

app.get('/api/rooms', (_req, res) => {
  const list: PublicRoomSummary[] = [];
  for (const room of roomsById.values()) {
    if (room.status === 'waiting' && room.settings.isPublic) {
      const hostSeat = room.seats.find((s) => s.playerId === room.hostId);
      const hostProf = store.getProfile(room.hostId);
      list.push({
        roomId: room.roomId,
        code: room.code,
        name: room.settings.name,
        hostName: hostSeat?.name ?? hostProf?.name ?? 'Host',
        playerCount: room.getOccupiedCount(),
        settings: room.settings,
      });
    }
  }
  res.json({ rooms: list });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'auth:token') {
        const profile = store.verifyToken(String(msg.token || ''));
        if (!profile) {
          sendToSocket(ws, {
            type: 'auth:kicked',
            reason: 'Sesi tidak valid atau akun aktif di HP lain.',
          });
          return;
        }

        const existingWs = socketByPlayerId.get(profile.id);
        if (existingWs && existingWs !== ws) {
          kickPreviousSocket(
            profile.id,
            'Akun terhubung di perangkat/tab lain. 1 akun hanya untuk 1 pemain aktif.'
          );
        }

        socketToPlayerId.set(ws, profile.id);
        socketByPlayerId.set(profile.id, ws);

        sendToSocket(ws, {
          type: 'auth:ok',
          profile,
          queueSize: matchmakingQueue.length,
        });

        // Reconnect into active room if present
        const existingRoomId = playerToRoomId.get(profile.id);
        if (existingRoomId) {
          const room = roomsById.get(existingRoomId);
          if (room && room.status !== 'finished') {
            room.setConnected(profile.id, true);
            if (room.status === 'waiting') {
              sendToSocket(ws, { type: 'room:state', room: room.getRoomState() });
            } else {
              const gs = room.getGameStateForPlayer(profile.id);
              if (gs) sendToSocket(ws, { type: 'game:state', game: gs });
            }
          } else {
            playerToRoomId.delete(profile.id);
          }
        }
        return;
      }

      const playerId = socketToPlayerId.get(ws);
      if (!playerId) {
        sendToSocket(ws, { type: 'error', message: 'Silakan masuk ke akun pemain terlebih dahulu.' });
        return;
      }

      if (msg.type === 'queue:join') {
        if (playerToRoomId.has(playerId)) {
          const r = roomsById.get(playerToRoomId.get(playerId)!);
          if (r && r.status !== 'finished') {
            sendToSocket(ws, { type: 'error', message: 'Keluar dari room saat ini sebelum masuk antrean ranked.' });
            return;
          }
          playerToRoomId.delete(playerId);
        }
        if (!matchmakingQueue.includes(playerId)) {
          matchmakingQueue.push(playerId);
        }
        tryMatchmake();
        return;
      }

      if (msg.type === 'queue:leave') {
        removeFromQueue(playerId);
        return;
      }

      if (msg.type === 'room:create') {
        removeFromQueue(playerId);
        const existingRoomId = playerToRoomId.get(playerId);
        if (existingRoomId) {
          const prevRoom = roomsById.get(existingRoomId);
          if (prevRoom && prevRoom.status === 'waiting') {
            prevRoom.removePlayer(playerId);
            if (prevRoom.getHumanCount() === 0) destroyRoom(prevRoom);
          }
          playerToRoomId.delete(playerId);
        }

        const profile = store.getProfile(playerId);
        if (!profile) return;

        const asHub = Boolean(msg.asHub);
        const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const code = generateRoomCode();
        const settings: RoomSettings = {
          name: (msg.settings.name || (asHub ? `Meja Pusat ${profile.name}` : `Meja ${profile.name}`)).slice(0, 32),
          gameLength: msg.settings.gameLength === 'hanchan' ? 'hanchan' : 'east',
          redFives: msg.settings.redFives ?? true,
          kuitan: msg.settings.kuitan ?? true,
          bonusTiles: msg.settings.bonusTiles ?? false,
          turnSeconds: Math.max(10, Math.min(45, msg.settings.turnSeconds ?? 20)),
          isRanked: false,
          isPublic: msg.settings.isPublic ?? true,
        };

        const room = new MahjongRoom(
          roomId,
          code,
          profile,
          settings,
          broadcastRoomState,
          broadcastRoomChat,
          asHub
        );
        roomsById.set(roomId, room);
        roomCodeToId.set(code, roomId);
        playerToRoomId.set(playerId, roomId);
        sendToPlayer(playerId, { type: 'room:state', room: room.getRoomState() });
        return;
      }

      if (msg.type === 'room:join') {
        removeFromQueue(playerId);
        const cleanCode = String(msg.code || '').trim().toUpperCase();
        const targetId = roomCodeToId.get(cleanCode);
        const room = targetId ? roomsById.get(targetId) : undefined;
        if (!room) {
          sendToSocket(ws, { type: 'error', message: `Room dengan kode "${cleanCode}" tidak ditemukan.` });
          return;
        }
        const profile = store.getProfile(playerId);
        if (!profile) return;

        const prevRoomId = playerToRoomId.get(playerId);
        if (prevRoomId && prevRoomId !== room.roomId) {
          const prevRoom = roomsById.get(prevRoomId);
          if (prevRoom && prevRoom.status === 'waiting') {
            prevRoom.removePlayer(playerId);
            if (prevRoom.getHumanCount() === 0) destroyRoom(prevRoom);
          }
        }

        const res = room.addPlayer(profile);
        if (!res.ok) {
          sendToSocket(ws, { type: 'error', message: res.error ?? 'Gagal bergabung ke room.' });
          return;
        }
        playerToRoomId.set(playerId, room.roomId);
        if (room.status === 'waiting') {
          broadcastRoomState(room);
        } else {
          const gs = room.getGameStateForPlayer(playerId);
          if (gs) sendToPlayer(playerId, { type: 'game:state', game: gs });
        }
        return;
      }

      const activeRoomId = playerToRoomId.get(playerId);
      const room = activeRoomId ? roomsById.get(activeRoomId) : undefined;
      if (!room) return;

      if (msg.type === 'room:leave') {
        room.removePlayer(playerId);
        playerToRoomId.delete(playerId);
        sendToPlayer(playerId, { type: 'room:state', room: null });
        if (room.getHumanCount() === 0) {
          destroyRoom(room);
        }
        return;
      }

      if (msg.type === 'room:add_bot') {
        const res = room.addBot(playerId);
        if (!res.ok) sendToSocket(ws, { type: 'error', message: res.error ?? 'Gagal menambah bot.' });
        return;
      }

      if (msg.type === 'room:remove_bot') {
        const res = room.removeBot(playerId, msg.seatIndex);
        if (!res.ok) sendToSocket(ws, { type: 'error', message: res.error ?? 'Gagal menghapus bot.' });
        return;
      }

      if (msg.type === 'room:update_settings') {
        room.updateSettings(playerId, msg.settings);
        return;
      }

      if (msg.type === 'room:start') {
        const res = room.startMatch(playerId);
        if (!res.ok) sendToSocket(ws, { type: 'error', message: res.error ?? 'Gagal memulai pertandingan.' });
        return;
      }

      if (msg.type === 'game:discard') {
        room.handleDiscard(playerId, msg.tileId, msg.declareRiichi);
        return;
      }

      if (msg.type === 'game:self_action') {
        room.handleSelfAction(playerId, msg.action, msg.tileCode);
        return;
      }

      if (msg.type === 'game:call') {
        room.handleCallResponse(playerId, msg.action, msg.chiTileIds);
        return;
      }

      if (msg.type === 'game:ready_next') {
        room.handleReadyNextRound(playerId);
        return;
      }

      if (msg.type === 'game:chat') {
        room.addChat(playerId, msg.text);
        return;
      }
    });

    ws.on('close', () => {
      const playerId = socketToPlayerId.get(ws);
      socketToPlayerId.delete(ws);
      if (!playerId) return;

      if (socketByPlayerId.get(playerId) === ws) {
        socketByPlayerId.delete(playerId);
        removeFromQueue(playerId);
        const roomId = playerToRoomId.get(playerId);
        if (roomId) {
          const room = roomsById.get(roomId);
          if (room) {
            room.setConnected(playerId, false);
          }
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sesara Mahjong server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
