import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { MatchRecord, PlayerProfile } from '../shared/mahjongTypes.ts';
import { getRankTierFromElo } from '../shared/riichiEvaluator.ts';

export const ADMIN_USERNAME = 'admin_sesara';
const ADMIN_PLAYER_ID = 'admin_sesara_account';

interface AccountAuth {
  playerId: string;
  username: string;
  salt: string;
  passwordHash: string;
}

interface AdminCredential {
  salt: string;
  passwordHash: string;
  claimedAt: number;
}

interface StoreData {
  adminCredential?: AdminCredential;
  accounts: Record<string, AccountAuth>; // keyed by lowercase username
  profiles: Record<string, PlayerProfile>; // keyed by playerId
  matches: MatchRecord[];
}

interface SessionInfo {
  token: string;
  playerId: string;
  issuedAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'mahjong_store.json');

const SEED_PLAYERS: PlayerProfile[] = [
  {
    id: 'seed_akira',
    username: 'akira_tanaka',
    name: 'Akira Tanaka',
    avatarIndex: 0,
    elo: 2140,
    rankTier: 'Dan 4',
    rankPoints: 1140,
    gamesPlayed: 42,
    wins: 16,
    firstPlaces: 16,
    secondPlaces: 12,
    thirdPlaces: 9,
    fourthPlaces: 5,
    riichiCount: 54,
    yakumanCount: 1,
    createdAt: Date.now() - 86400000 * 14,
  },
  {
    id: 'seed_rizky',
    username: 'rizky_pratama',
    name: 'Rizky Pratama',
    avatarIndex: 1,
    elo: 1960,
    rankTier: 'Dan 3',
    rankPoints: 960,
    gamesPlayed: 35,
    wins: 12,
    firstPlaces: 12,
    secondPlaces: 11,
    thirdPlaces: 7,
    fourthPlaces: 5,
    riichiCount: 41,
    yakumanCount: 0,
    createdAt: Date.now() - 86400000 * 10,
  },
  {
    id: 'seed_nadia',
    username: 'nadia_kusuma',
    name: 'Nadia Kusuma',
    avatarIndex: 2,
    elo: 1785,
    rankTier: 'Dan 2',
    rankPoints: 785,
    gamesPlayed: 28,
    wins: 9,
    firstPlaces: 9,
    secondPlaces: 8,
    thirdPlaces: 7,
    fourthPlaces: 4,
    riichiCount: 33,
    yakumanCount: 0,
    createdAt: Date.now() - 86400000 * 8,
  },
  {
    id: 'seed_kenji',
    username: 'kenji_sato',
    name: 'Kenji Sato',
    avatarIndex: 3,
    elo: 1610,
    rankTier: 'Dan 1',
    rankPoints: 610,
    gamesPlayed: 22,
    wins: 7,
    firstPlaces: 7,
    secondPlaces: 6,
    thirdPlaces: 5,
    fourthPlaces: 4,
    riichiCount: 25,
    yakumanCount: 0,
    createdAt: Date.now() - 86400000 * 5,
  },
  {
    id: 'seed_sari',
    username: 'sari_dewi',
    name: 'Sari Dewi',
    avatarIndex: 4,
    elo: 1420,
    rankTier: 'Kyu 1',
    rankPoints: 420,
    gamesPlayed: 19,
    wins: 5,
    firstPlaces: 5,
    secondPlaces: 6,
    thirdPlaces: 4,
    fourthPlaces: 4,
    riichiCount: 19,
    yakumanCount: 0,
    createdAt: Date.now() - 86400000 * 3,
  },
];

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

class PersistentStore {
  private data: StoreData;
  private sessions = new Map<string, SessionInfo>(); // token -> session
  private activeTokenByPlayerId = new Map<string, string>(); // 1 active token per account!

  constructor() {
    this.data = this.load();
  }

  private getEnvAdminPasscode(): string {
    return (process.env.ADMIN_PASSCODE ?? '').trim();
  }

  private load(): StoreData {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        if (parsed && parsed.profiles && Array.isArray(parsed.matches)) {
          const accounts = parsed.accounts ?? {};
          for (const prof of Object.values(parsed.profiles)) {
            if (!prof.username) {
              prof.username = prof.id.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'pemain';
            }
          }
          return {
            adminCredential: parsed.adminCredential,
            accounts,
            profiles: parsed.profiles,
            matches: parsed.matches,
          };
        }
      }
    } catch (err) {
      console.error('Failed to load store, creating fresh:', err);
    }

    const profiles: Record<string, PlayerProfile> = {};
    for (const p of SEED_PLAYERS) {
      profiles[p.id] = p;
    }
    const initial: StoreData = { accounts: {}, profiles, matches: [] };
    this.saveRaw(initial);
    return initial;
  }

  private saveRaw(data: StoreData): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  private save(): void {
    this.saveRaw(this.data);
  }

  private ensureAdminProfile(displayName?: string): PlayerProfile {
    let profile = this.data.profiles[ADMIN_PLAYER_ID];
    if (!profile) {
      profile = {
        id: ADMIN_PLAYER_ID,
        username: ADMIN_USERNAME,
        name: (displayName || 'Admin Sesara').trim().slice(0, 24) || 'Admin Sesara',
        avatarIndex: 0,
        isAdmin: true,
        elo: 1500,
        rankTier: getRankTierFromElo(1500),
        rankPoints: 500,
        gamesPlayed: 0,
        wins: 0,
        firstPlaces: 0,
        secondPlaces: 0,
        thirdPlaces: 0,
        fourthPlaces: 0,
        riichiCount: 0,
        yakumanCount: 0,
        createdAt: Date.now(),
      };
      this.data.profiles[ADMIN_PLAYER_ID] = profile;
      this.save();
    } else if (!profile.isAdmin) {
      profile.isAdmin = true;
      this.save();
    }
    return profile;
  }

  private issueSingleSession(playerId: string): { token: string; replacedOldToken: string | null } {
    const oldToken = this.activeTokenByPlayerId.get(playerId) ?? null;
    if (oldToken) {
      this.sessions.delete(oldToken);
    }
    const token = crypto.randomBytes(32).toString('hex');
    this.sessions.set(token, { token, playerId, issuedAt: Date.now() });
    this.activeTokenByPlayerId.set(playerId, token);
    return { token, replacedOldToken: oldToken };
  }

  isAdminClaimRequired(): boolean {
    return this.getEnvAdminPasscode() === '' && !this.data.adminCredential;
  }

  claimAdminAccount(
    password: string,
    displayName?: string
  ): { ok: true; token: string; profile: PlayerProfile } | { ok: false; error: string; status: number } {
    if (this.getEnvAdminPasscode() !== '' || this.data.adminCredential) {
      return {
        ok: false,
        status: 403,
        error: 'Akun admin sudah diklaim atau dikonfigurasi lewat Secrets. Silakan masuk menggunakan kata sandi admin.',
      };
    }
    if (password.length < 6 || password.length > 64) {
      return { ok: false, status: 400, error: 'Kata sandi admin minimal 6 karakter.' };
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    this.data.adminCredential = {
      salt,
      passwordHash,
      claimedAt: Date.now(),
    };
    const profile = this.ensureAdminProfile(displayName);
    this.save();

    const { token } = this.issueSingleSession(profile.id);
    return { ok: true, token, profile };
  }

  registerAccount(
    rawUsername: string,
    rawName: string,
    password: string
  ): { ok: true; token: string; profile: PlayerProfile } | { ok: false; error: string } {
    const username = rawUsername.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return {
        ok: false,
        error: 'Username harus 3–20 karakter (hanya huruf kecil, angka, atau garis bawah).',
      };
    }
    if (username === ADMIN_USERNAME || username === 'admin') {
      return {
        ok: false,
        error: 'Username admin tidak dapat didaftarkan sebagai pemain biasa. Gunakan tab Admin.',
      };
    }
    if (password.length < 4 || password.length > 64) {
      return { ok: false, error: 'Kata sandi / PIN minimal 4 karakter.' };
    }
    if (this.data.accounts[username] || SEED_PLAYERS.some((s) => s.username === username)) {
      return { ok: false, error: 'Username sudah terdaftar. Silakan masuk (Login) atau pilih nama lain.' };
    }

    const cleanName = (rawName || username).trim().slice(0, 24) || username;
    const playerId = `acc_${crypto.randomBytes(6).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    this.data.accounts[username] = {
      playerId,
      username,
      salt,
      passwordHash,
    };

    const profile: PlayerProfile = {
      id: playerId,
      username,
      name: cleanName,
      avatarIndex: Math.floor(Math.random() * 6),
      elo: 1200,
      rankTier: getRankTierFromElo(1200),
      rankPoints: 200,
      gamesPlayed: 0,
      wins: 0,
      firstPlaces: 0,
      secondPlaces: 0,
      thirdPlaces: 0,
      fourthPlaces: 0,
      riichiCount: 0,
      yakumanCount: 0,
      createdAt: Date.now(),
    };
    this.data.profiles[playerId] = profile;
    this.save();

    const { token } = this.issueSingleSession(playerId);
    return { ok: true, token, profile };
  }

  loginAccount(
    rawUsername: string,
    password: string
  ):
    | { ok: true; token: string; profile: PlayerProfile; replacedOldSession: boolean }
    | { ok: false; error: string } {
    const username = rawUsername.trim().toLowerCase();

    // Admin authentication: process.env.ADMIN_PASSCODE always overrides claimed fallback hash
    if (username === ADMIN_USERNAME) {
      const envPass = this.getEnvAdminPasscode();
      if (envPass !== '') {
        if (!timingSafeStringEqual(password, envPass)) {
          return { ok: false, error: 'Kata sandi admin salah.' };
        }
        const profile = this.ensureAdminProfile();
        const { token, replacedOldToken } = this.issueSingleSession(profile.id);
        return { ok: true, token, profile, replacedOldSession: Boolean(replacedOldToken) };
      }

      if (!this.data.adminCredential) {
        return {
          ok: false,
          error: 'Akun admin belum diklaim. Silakan klaim kata sandi admin di tab Admin.',
        };
      }
      if (!verifyPassword(password, this.data.adminCredential.salt, this.data.adminCredential.passwordHash)) {
        return { ok: false, error: 'Kata sandi admin salah.' };
      }
      const profile = this.ensureAdminProfile();
      const { token, replacedOldToken } = this.issueSingleSession(profile.id);
      return { ok: true, token, profile, replacedOldSession: Boolean(replacedOldToken) };
    }

    const account = this.data.accounts[username];
    if (!account) {
      return { ok: false, error: 'Username atau kata sandi salah.' };
    }
    if (!verifyPassword(password, account.salt, account.passwordHash)) {
      return { ok: false, error: 'Username atau kata sandi salah.' };
    }

    const profile = this.data.profiles[account.playerId];
    if (!profile) {
      return { ok: false, error: 'Profil akun tidak ditemukan.' };
    }

    const { token, replacedOldToken } = this.issueSingleSession(account.playerId);
    return { ok: true, token, profile, replacedOldSession: Boolean(replacedOldToken) };
  }

  verifyToken(token: string): PlayerProfile | null {
    const session = this.sessions.get(token);
    if (!session) return null;
    if (this.activeTokenByPlayerId.get(session.playerId) !== token) {
      this.sessions.delete(token);
      return null;
    }
    return this.data.profiles[session.playerId] ?? null;
  }

  revokeToken(token: string): void {
    const session = this.sessions.get(token);
    if (!session) return;
    if (this.activeTokenByPlayerId.get(session.playerId) === token) {
      this.activeTokenByPlayerId.delete(session.playerId);
    }
    this.sessions.delete(token);
  }

  updateDisplayName(playerId: string, newName: string): PlayerProfile | null {
    const profile = this.data.profiles[playerId];
    if (!profile) return null;
    const clean = newName.trim().slice(0, 24);
    if (clean.length < 2) return null;
    profile.name = clean;
    this.save();
    return profile;
  }

  getProfile(playerId: string): PlayerProfile | null {
    return this.data.profiles[playerId] ?? null;
  }

  getAllProfiles(): PlayerProfile[] {
    return Object.values(this.data.profiles).sort((a, b) => b.createdAt - a.createdAt);
  }

  resetPlayerStats(playerId: string): PlayerProfile | null {
    const prof = this.data.profiles[playerId];
    if (!prof) return null;
    prof.elo = 1200;
    prof.rankTier = getRankTierFromElo(1200);
    prof.rankPoints = 200;
    prof.gamesPlayed = 0;
    prof.wins = 0;
    prof.firstPlaces = 0;
    prof.secondPlaces = 0;
    prof.thirdPlaces = 0;
    prof.fourthPlaces = 0;
    prof.riichiCount = 0;
    prof.yakumanCount = 0;
    this.save();
    return prof;
  }

  deletePlayerAccount(playerId: string): boolean {
    if (playerId === ADMIN_PLAYER_ID) return false;
    const prof = this.data.profiles[playerId];
    if (!prof) return false;
    delete this.data.profiles[playerId];
    if (this.data.accounts[prof.username]) {
      delete this.data.accounts[prof.username];
    }
    const activeTok = this.activeTokenByPlayerId.get(playerId);
    if (activeTok) {
      this.sessions.delete(activeTok);
      this.activeTokenByPlayerId.delete(playerId);
    }
    this.save();
    return true;
  }

  getLeaderboard(limit = 50): PlayerProfile[] {
    return Object.values(this.data.profiles)
      .sort((a, b) => b.elo - a.elo || b.firstPlaces - a.firstPlaces)
      .slice(0, limit);
  }

  getPlayerMatches(playerId: string, limit = 20): MatchRecord[] {
    return this.data.matches
      .filter((m) => m.players.some((p) => p.id === playerId))
      .sort((a, b) => b.playedAt - a.playedAt)
      .slice(0, limit);
  }

  recordMatch(
    mode: 'ranked' | 'custom',
    gameLength: 'east' | 'hanchan',
    results: {
      playerId: string;
      name: string;
      isBot: boolean;
      score: number;
      placement: number;
      riichiInMatch: number;
      yakumanInMatch: number;
    }[]
  ): { playerId: string; eloDelta: number; newElo: number; newTier: string }[] {
    const placementBase = [35, 12, -12, -30];
    const updates: { playerId: string; eloDelta: number; newElo: number; newTier: string }[] = [];

    for (const r of results) {
      if (r.isBot) {
        updates.push({ playerId: r.playerId, eloDelta: 0, newElo: 1200, newTier: 'Bot AI' });
        continue;
      }

      const profile = this.data.profiles[r.playerId];
      if (!profile) {
        updates.push({ playerId: r.playerId, eloDelta: 0, newElo: 1200, newTier: 'Pemula' });
        continue;
      }

      const scoreBonus = Math.round((r.score - 25000) / 2500);
      const eloDelta =
        mode === 'ranked'
          ? placementBase[r.placement - 1] + scoreBonus
          : Math.max(0, placementBase[r.placement - 1] > 0 ? 5 : 0);

      profile.elo = Math.max(800, profile.elo + eloDelta);
      profile.rankPoints = Math.max(0, profile.elo - 1000);
      profile.rankTier = getRankTierFromElo(profile.elo);
      profile.gamesPlayed += 1;
      if (r.placement === 1) {
        profile.firstPlaces += 1;
        profile.wins += 1;
      } else if (r.placement === 2) {
        profile.secondPlaces += 1;
      } else if (r.placement === 3) {
        profile.thirdPlaces += 1;
      } else {
        profile.fourthPlaces += 1;
      }
      profile.riichiCount += r.riichiInMatch;
      profile.yakumanCount += r.yakumanInMatch;

      updates.push({
        playerId: r.playerId,
        eloDelta,
        newElo: profile.elo,
        newTier: profile.rankTier,
      });
    }

    const matchRecord: MatchRecord = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      playedAt: Date.now(),
      mode,
      gameLength,
      players: results.map((r) => {
        const upd = updates.find((u) => u.playerId === r.playerId);
        return {
          id: r.playerId,
          name: r.name,
          score: r.score,
          placement: r.placement,
          eloDelta: upd?.eloDelta ?? 0,
        };
      }),
    };

    this.data.matches.unshift(matchRecord);
    if (this.data.matches.length > 200) {
      this.data.matches = this.data.matches.slice(0, 200);
    }

    this.save();
    return updates;
  }
}

export const store = new PersistentStore();
