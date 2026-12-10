import type {
  CallOption,
  ChatMessage,
  ClientGameState,
  ClientPlayerView,
  ClientRoomState,
  DiscardEntry,
  HandScoreResult,
  Meld,
  PlayerProfile,
  RoomSeat,
  RoomSettings,
  RoundSummary,
  SelfActionOptions,
  Tile,
  WindIndex,
  WinnerSummary,
} from '../shared/mahjongTypes.ts';
import {
  canCompleteShape,
  createDeck,
  evaluateWinningHand,
  getChiCombinations,
  getRiichiDiscardCodes,
  getWinningWaits,
  sortTiles,
  tileCodeToIndex,
} from '../shared/riichiEvaluator.ts';
import { store } from './store.ts';

interface InternalPlayerState {
  seatIndex: number;
  seatWind: WindIndex;
  score: number;
  hand: Tile[];
  drawnTile: Tile | null;
  melds: Meld[];
  bonusTiles: Tile[];
  discards: DiscardEntry[];
  isRiichi: boolean;
  isDoubleRiichi: boolean;
  isIppatsu: boolean;
  isFuriten: boolean;
  tempFuriten: boolean;
  riichiFuriten: boolean;
  readyNextRound: boolean;
  riichiInMatch: number;
  yakumanInMatch: number;
}

interface PendingClaimChoice {
  seatIndex: number;
  action: 'ron' | 'pon' | 'kan' | 'chi' | 'pass';
  chiTileIds?: string[];
}

export class MahjongRoom {
  public readonly roomId: string;
  public readonly code: string;
  public hostId: string;
  public hubControllerId: string | null = null;
  public status: 'waiting' | 'playing' | 'finished' = 'waiting';
  public settings: RoomSettings;
  public seats: RoomSeat[];

  private onStateChanged: (room: MahjongRoom) => void;
  private onChatMessage: (room: MahjongRoom, msg: ChatMessage) => void;

  // Match state
  private phase: 'playing' | 'claiming' | 'round_end' | 'match_end' = 'playing';
  private roundWind: WindIndex = 0;
  private roundNumber = 1; // 1..4
  private dealerSeat = 0;
  private honba = 0;
  private riichiSticks = 0;

  private liveWall: Tile[] = [];
  private doraIndicators: Tile[] = [];
  private uradoraIndicators: Tile[] = [];
  private rinshanPool: Tile[] = [];
  private revealedDoraCount = 1;

  private playerStates: InternalPlayerState[] = [];
  private currentTurnSeat = 0;
  private lastDiscard: { seatIndex: number; tile: Tile; isRiichiDecl: boolean } | null = null;
  private isUninterruptedFirstTurn = true;
  private lastDrawWasRinshan = false;
  private turnDeadline = 0;

  private pendingCallsBySeat = new Map<number, CallOption[]>();
  private claimResponses = new Map<number, PendingClaimChoice>();
  private roundSummary: RoundSummary | null = null;
  private chat: ChatMessage[] = [];

  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    roomId: string,
    code: string,
    hostProfile: PlayerProfile,
    settings: RoomSettings,
    onStateChanged: (room: MahjongRoom) => void,
    onChatMessage: (room: MahjongRoom, msg: ChatMessage) => void,
    asHub = false
  ) {
    this.roomId = roomId;
    this.code = code;
    this.hostId = hostProfile.id;
    this.hubControllerId = asHub ? hostProfile.id : null;
    this.settings = settings;
    this.onStateChanged = onStateChanged;
    this.onChatMessage = onChatMessage;

    this.seats = [0, 1, 2, 3].map((idx) => ({
      seatIndex: idx,
      playerId: !asHub && idx === 0 ? hostProfile.id : null,
      name: !asHub && idx === 0 ? hostProfile.name : 'Kursi Kosong',
      avatarIndex: !asHub && idx === 0 ? hostProfile.avatarIndex : idx,
      elo: !asHub && idx === 0 ? hostProfile.elo : 1200,
      rankTier: !asHub && idx === 0 ? hostProfile.rankTier : 'Pemula',
      isBot: false,
      isReady: !asHub && idx === 0,
      isConnected: !asHub && idx === 0,
    }));
  }

  public dispose(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  public getHumanCount(): number {
    return (
      this.seats.filter((s) => s.playerId !== null && !s.isBot).length +
      (this.hubControllerId ? 1 : 0)
    );
  }

  public getOccupiedCount(): number {
    return this.seats.filter((s) => s.playerId !== null).length;
  }

  public findSeatByPlayerId(playerId: string): number {
    return this.seats.findIndex((s) => s.playerId === playerId);
  }

  public addPlayer(profile: PlayerProfile): { ok: boolean; error?: string } {
    if (profile.id === this.hubControllerId) {
      this.emitState();
      return { ok: true };
    }

    const existingSeat = this.findSeatByPlayerId(profile.id);
    if (existingSeat >= 0) {
      this.seats[existingSeat].isConnected = true;
      this.seats[existingSeat].name = profile.name;
      this.seats[existingSeat].elo = profile.elo;
      this.seats[existingSeat].rankTier = profile.rankTier;
      this.emitState();
      return { ok: true };
    }

    if (this.status !== 'waiting') {
      return { ok: false, error: 'Pertandingan sudah berlangsung.' };
    }

    const emptyIdx = this.seats.findIndex((s) => s.playerId === null);
    if (emptyIdx < 0) {
      return { ok: false, error: 'Room sudah penuh (4/4 pemain).' };
    }

    this.seats[emptyIdx] = {
      seatIndex: emptyIdx,
      playerId: profile.id,
      name: profile.name,
      avatarIndex: profile.avatarIndex,
      elo: profile.elo,
      rankTier: profile.rankTier,
      isBot: false,
      isReady: true,
      isConnected: true,
    };
    this.emitState();
    return { ok: true };
  }

  public setConnected(playerId: string, connected: boolean): void {
    const idx = this.findSeatByPlayerId(playerId);
    if (idx < 0) return;
    this.seats[idx].isConnected = connected;
    this.emitState();
  }

  public removePlayer(playerId: string): boolean {
    if (playerId === this.hubControllerId) {
      this.hubControllerId = null;
      const nextHuman = this.seats.find((s) => s.playerId !== null && !s.isBot);
      if (nextHuman && nextHuman.playerId) {
        this.hostId = nextHuman.playerId;
      }
      this.emitState();
      return true;
    }

    const idx = this.findSeatByPlayerId(playerId);
    if (idx < 0) return false;

    if (this.status === 'waiting') {
      this.seats[idx] = {
        seatIndex: idx,
        playerId: null,
        name: 'Kursi Kosong',
        avatarIndex: idx,
        elo: 1200,
        rankTier: 'Pemula',
        isBot: false,
        isReady: false,
        isConnected: false,
      };
      if (this.hostId === playerId) {
        const nextHuman = this.seats.find((s) => s.playerId !== null && !s.isBot);
        if (nextHuman && nextHuman.playerId) {
          this.hostId = nextHuman.playerId;
        }
      }
      this.emitState();
      return true;
    }

    // During active match, mark disconnected rather than kicking seat mid-hand
    this.seats[idx].isConnected = false;
    this.emitState();
    return false;
  }

  public addBot(requesterId: string): { ok: boolean; error?: string } {
    if (requesterId !== this.hostId) return { ok: false, error: 'Hanya host yang dapat menambah Bot AI.' };
    if (this.status !== 'waiting') return { ok: false, error: 'Pertandingan sudah dimulai.' };
    const emptyIdx = this.seats.findIndex((s) => s.playerId === null);
    if (emptyIdx < 0) return { ok: false, error: 'Semua kursi sudah terisi.' };

    const botNames = ['Bot Haruka', 'Bot Daiki', 'Bot Yuki', 'Bot Ren'];
    this.seats[emptyIdx] = {
      seatIndex: emptyIdx,
      playerId: `bot_${this.roomId}_${emptyIdx}`,
      name: botNames[emptyIdx] ?? `Bot ${emptyIdx + 1}`,
      avatarIndex: (emptyIdx + 2) % 6,
      elo: 1350,
      rankTier: 'Kyu 2',
      isBot: true,
      isReady: true,
      isConnected: true,
    };
    this.emitState();
    return { ok: true };
  }

  public removeBot(requesterId: string, seatIndex: number): { ok: boolean; error?: string } {
    if (requesterId !== this.hostId) return { ok: false, error: 'Hanya host yang dapat menghapus Bot AI.' };
    if (this.status !== 'waiting') return { ok: false, error: 'Pertandingan sudah dimulai.' };
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isBot) return { ok: false, error: 'Kursi bukan Bot AI.' };

    this.seats[seatIndex] = {
      seatIndex,
      playerId: null,
      name: 'Kursi Kosong',
      avatarIndex: seatIndex,
      elo: 1200,
      rankTier: 'Pemula',
      isBot: false,
      isReady: false,
      isConnected: false,
    };
    this.emitState();
    return { ok: true };
  }

  public updateSettings(requesterId: string, partial: Partial<RoomSettings>): void {
    if (requesterId !== this.hostId || this.status !== 'waiting') return;
    this.settings = {
      ...this.settings,
      ...(partial.name !== undefined ? { name: partial.name.slice(0, 32) } : {}),
      ...(partial.gameLength !== undefined ? { gameLength: partial.gameLength } : {}),
      ...(partial.redFives !== undefined ? { redFives: partial.redFives } : {}),
      ...(partial.kuitan !== undefined ? { kuitan: partial.kuitan } : {}),
      ...(partial.bonusTiles !== undefined ? { bonusTiles: partial.bonusTiles } : {}),
      ...(partial.turnSeconds !== undefined ? { turnSeconds: Math.max(10, Math.min(45, partial.turnSeconds)) } : {}),
      ...(partial.isPublic !== undefined ? { isPublic: partial.isPublic } : {}),
    };
    this.emitState();
  }

  public startMatch(requesterId?: string): { ok: boolean; error?: string } {
    if (requesterId && requesterId !== this.hostId) {
      return { ok: false, error: 'Hanya host yang dapat memulai pertandingan.' };
    }
    if (this.getOccupiedCount() < 4) {
      return { ok: false, error: 'Butuh 4 pemain (atau isi kursi kosong dengan Bot AI) untuk memulai.' };
    }

    this.status = 'playing';
    this.roundWind = 0;
    this.roundNumber = 1;
    this.dealerSeat = 0;
    this.honba = 0;
    this.riichiSticks = 0;
    this.roundSummary = null;

    this.playerStates = this.seats.map((seat) => ({
      seatIndex: seat.seatIndex,
      seatWind: seat.seatIndex as WindIndex,
      score: 25000,
      hand: [],
      drawnTile: null,
      melds: [],
      bonusTiles: [],
      discards: [],
      isRiichi: false,
      isDoubleRiichi: false,
      isIppatsu: false,
      isFuriten: false,
      tempFuriten: false,
      riichiFuriten: false,
      readyNextRound: false,
      riichiInMatch: 0,
      yakumanInMatch: 0,
    }));

    this.startRound();
    return { ok: true };
  }

  private startRound(): void {
    this.clearTimers();
    this.phase = 'playing';
    this.roundSummary = null;
    this.lastDiscard = null;
    this.isUninterruptedFirstTurn = true;
    this.lastDrawWasRinshan = false;
    this.pendingCallsBySeat.clear();
    this.claimResponses.clear();

    const deck = createDeck({
      redFives: this.settings.redFives,
      bonusTiles: this.settings.bonusTiles,
    });

    // Dead wall = 14 tiles
    const deadWall = deck.splice(0, 14);
    this.doraIndicators = [deadWall[0], deadWall[2], deadWall[4], deadWall[6], deadWall[8]];
    this.uradoraIndicators = [deadWall[1], deadWall[3], deadWall[5], deadWall[7], deadWall[9]];
    this.rinshanPool = [deadWall[10], deadWall[11], deadWall[12], deadWall[13]];
    this.revealedDoraCount = 1;
    this.liveWall = deck;

    for (let s = 0; s < 4; s++) {
      const ps = this.playerStates[s];
      ps.seatWind = (((s - this.dealerSeat) + 4) % 4) as WindIndex;
      ps.hand = [];
      ps.drawnTile = null;
      ps.melds = [];
      ps.bonusTiles = [];
      ps.discards = [];
      ps.isRiichi = false;
      ps.isDoubleRiichi = false;
      ps.isIppatsu = false;
      ps.isFuriten = false;
      ps.tempFuriten = false;
      ps.riichiFuriten = false;
      ps.readyNextRound = false;
    }

    // Deal 13 tiles per player (auto-replacing bonus flowers if enabled)
    for (let s = 0; s < 4; s++) {
      const ps = this.playerStates[s];
      while (ps.hand.length < 13 && this.liveWall.length > 0) {
        const t = this.liveWall.shift()!;
        if (t.suit === 'flower') {
          ps.bonusTiles.push(t);
        } else {
          ps.hand.push(t);
        }
      }
      ps.hand = sortTiles(ps.hand);
    }

    this.currentTurnSeat = this.dealerSeat;
    this.drawForCurrentPlayer(false, true);
  }

  private drawForCurrentPlayer(isRinshan: boolean, isInitialDealerDraw: boolean): void {
    this.clearTimers();
    const ps = this.playerStates[this.currentTurnSeat];

    if (!isRinshan && this.liveWall.length === 0) {
      this.finishExhaustiveDraw();
      return;
    }

    let drawn: Tile | undefined;
    while (true) {
      if (isRinshan) {
        drawn = this.rinshanPool.shift() ?? this.liveWall.pop();
        // Keep dead wall replenished conceptually by consuming 1 from end of liveWall if available
        if (this.rinshanPool.length === 0 && this.liveWall.length > 0) {
          this.rinshanPool.push(this.liveWall.pop()!);
        }
      } else {
        drawn = this.liveWall.shift();
      }
      if (!drawn) {
        this.finishExhaustiveDraw();
        return;
      }
      if (drawn.suit === 'flower') {
        ps.bonusTiles.push(drawn);
        isRinshan = true; // replacement draw from dead wall
        continue;
      }
      break;
    }

    ps.drawnTile = drawn;
    ps.tempFuriten = false;
    this.lastDrawWasRinshan = isRinshan;
    this.phase = 'playing';

    if (isInitialDealerDraw) {
      // Check Tenhou
    }

    this.scheduleTurnAction();
    this.emitState();
  }

  private getSelfActionsForSeat(seatIndex: number): SelfActionOptions | null {
    if (this.phase !== 'playing' || seatIndex !== this.currentTurnSeat) return null;
    const ps = this.playerStates[seatIndex];
    if (!ps.drawnTile) return null;

    const fullHand = [...ps.hand, ps.drawnTile];
    const isInitialDealer = this.isUninterruptedFirstTurn && ps.discards.length === 0 && seatIndex === this.dealerSeat;
    const isFirstNonDealer = this.isUninterruptedFirstTurn && ps.discards.length === 0 && seatIndex !== this.dealerSeat;

    const tsumoEval = evaluateWinningHand({
      concealedHand: fullHand,
      melds: ps.melds,
      winningTile: ps.drawnTile,
      winType: 'tsumo',
      seatWind: ps.seatWind,
      roundWind: this.roundWind,
      isRiichi: ps.isRiichi,
      isDoubleRiichi: ps.isDoubleRiichi,
      isIppatsu: ps.isIppatsu,
      isHaiteiOrHoutei: this.liveWall.length === 0 && !this.lastDrawWasRinshan,
      isRinshan: this.lastDrawWasRinshan,
      isChankan: false,
      isTenhou: isInitialDealer,
      isChiihou: isFirstNonDealer,
      doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
      uradoraIndicators: this.uradoraIndicators.slice(0, this.revealedDoraCount),
      bonusTiles: ps.bonusTiles,
      honba: this.honba,
      riichiSticks: this.riichiSticks,
      seatIndex,
      dealerSeat: this.dealerSeat,
      kuitan: this.settings.kuitan,
    });

    let riichiDiscardCodes: string[] = [];
    if (!ps.isRiichi && ps.score >= 1000 && this.liveWall.length >= 4) {
      riichiDiscardCodes = getRiichiDiscardCodes(fullHand, ps.melds);
    }

    // Ankan
    const ankanCodes: string[] = [];
    if (this.liveWall.length > 0 && this.revealedDoraCount < 5) {
      const counts = new Map<string, number>();
      for (const t of fullHand) counts.set(t.code, (counts.get(t.code) ?? 0) + 1);
      for (const [code, cnt] of counts.entries()) {
        if (cnt === 4) {
          if (ps.isRiichi) {
            // In Riichi, only allow Ankan if drawn tile matches and waits don't change
            if (ps.drawnTile.code === code) {
              const beforeWaits = getWinningWaits(ps.hand, ps.melds).join(',');
              const afterHand = ps.hand.filter((t) => t.code !== code);
              const fakeAnkan: Meld = { type: 'ankan', tiles: fullHand.filter((t) => t.code === code) };
              const afterWaits = getWinningWaits(afterHand, [...ps.melds, fakeAnkan]).join(',');
              if (beforeWaits === afterWaits) ankanCodes.push(code);
            }
          } else {
            ankanCodes.push(code);
          }
        }
      }
    }

    // Kakan (promote open Pon)
    const kakanCodes: string[] = [];
    if (!ps.isRiichi && this.liveWall.length > 0 && this.revealedDoraCount < 5) {
      for (const m of ps.melds) {
        if (m.type === 'pon') {
          const ponCode = m.tiles[0].code;
          if (fullHand.some((t) => t.code === ponCode)) {
            kakanCodes.push(ponCode);
          }
        }
      }
    }

    // Kyuushu Kyuuhai
    let canKyuushu = false;
    if (this.isUninterruptedFirstTurn && ps.discards.length === 0) {
      const uniqueTermHonors = new Set(
        fullHand
          .filter((t) => t.suit === 'wind' || t.suit === 'dragon' || t.rank === 1 || t.rank === 9)
          .map((t) => t.code)
      );
      if (uniqueTermHonors.size >= 9) canKyuushu = true;
    }

    return {
      canTsumo: tsumoEval.valid,
      canRiichi: riichiDiscardCodes.length > 0,
      riichiDiscardCodes,
      ankanCodes,
      kakanCodes,
      canKyuushu,
    };
  }

  public handleDiscard(playerId: string, tileId: string, declareRiichi = false): void {
    const seat = this.findSeatByPlayerId(playerId);
    if (seat < 0 || this.phase !== 'playing' || seat !== this.currentTurnSeat) return;
    this.executeDiscard(seat, tileId, declareRiichi);
  }

  private executeDiscard(seat: number, tileId: string, declareRiichi: boolean): void {
    const ps = this.playerStates[seat];
    let discarded: Tile | null = null;
    let isTsumogiri = false;

    if (ps.drawnTile && ps.drawnTile.id === tileId) {
      discarded = ps.drawnTile;
      isTsumogiri = true;
      ps.drawnTile = null;
    } else if (!ps.isRiichi) {
      const idx = ps.hand.findIndex((t) => t.id === tileId);
      if (idx >= 0) {
        discarded = ps.hand[idx];
        ps.hand.splice(idx, 1);
        if (ps.drawnTile) {
          ps.hand.push(ps.drawnTile);
          ps.drawnTile = null;
        }
        ps.hand = sortTiles(ps.hand);
      }
    }

    if (!discarded) return;

    // Validate Riichi declaration
    let validRiichi = false;
    if (declareRiichi && !ps.isRiichi && ps.score >= 1000 && this.liveWall.length >= 4) {
      const hasOpenMeld = ps.melds.some((m) => m.type !== 'ankan');
      if (!hasOpenMeld && getWinningWaits(ps.hand, ps.melds).length > 0) {
        validRiichi = true;
      }
    }

    // Passing own turn clears own Ippatsu
    ps.isIppatsu = false;
    ps.isFuriten = this.computeDiscardFuriten(ps);

    ps.discards.push({
      tile: discarded,
      isRiichi: validRiichi,
      isTsumogiri,
      wasCalled: false,
    });

    this.lastDiscard = {
      seatIndex: seat,
      tile: discarded,
      isRiichiDecl: validRiichi,
    };

    this.clearTimers();
    this.openClaimWindow(seat, discarded, validRiichi);
  }

  private computeDiscardFuriten(ps: InternalPlayerState): boolean {
    const waits = getWinningWaits(ps.hand, ps.melds);
    if (waits.length === 0) return false;
    const discardCodes = new Set(ps.discards.map((d) => d.tile.code));
    return waits.some((w) => discardCodes.has(w));
  }

  private openClaimWindow(discarderSeat: number, tile: Tile, isRiichiDecl: boolean): void {
    this.pendingCallsBySeat.clear();
    this.claimResponses.clear();

    for (let offset = 1; offset <= 3; offset++) {
      const s = (discarderSeat + offset) % 4;
      const ps = this.playerStates[s];
      const options: CallOption[] = [];

      // Check Ron
      const discardFuriten = this.computeDiscardFuriten(ps);
      ps.isFuriten = discardFuriten;
      if (!discardFuriten && !ps.tempFuriten && !ps.riichiFuriten && canCompleteShape(ps.hand, ps.melds, tile.code)) {
        const evalRes = evaluateWinningHand({
          concealedHand: [...ps.hand, tile],
          melds: ps.melds,
          winningTile: tile,
          winType: 'ron',
          seatWind: ps.seatWind,
          roundWind: this.roundWind,
          isRiichi: ps.isRiichi,
          isDoubleRiichi: ps.isDoubleRiichi,
          isIppatsu: ps.isIppatsu,
          isHaiteiOrHoutei: this.liveWall.length === 0,
          isRinshan: false,
          isChankan: false,
          isTenhou: false,
          isChiihou: false,
          doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
          uradoraIndicators: this.uradoraIndicators.slice(0, this.revealedDoraCount),
          bonusTiles: ps.bonusTiles,
          honba: this.honba,
          riichiSticks: this.riichiSticks,
          seatIndex: s,
          dealerSeat: this.dealerSeat,
          loserSeat: discarderSeat,
          kuitan: this.settings.kuitan,
        });
        if (evalRes.valid) {
          options.push({ type: 'ron', tile });
        }
      }

      if (!ps.isRiichi && this.liveWall.length > 0) {
        const sameCount = ps.hand.filter((t) => t.code === tile.code).length;
        if (sameCount >= 2) {
          options.push({ type: 'pon', tile });
        }
        if (sameCount === 3 && this.revealedDoraCount < 5) {
          options.push({ type: 'kan', tile });
        }
        if (offset === 1) {
          // Only shimocha (next player, meaning discarder is on their left) can Chi
          const chiCombos = getChiCombinations(ps.hand, tile);
          if (chiCombos.length > 0) {
            options.push({ type: 'chi', tile, chiCombos });
          }
        }
      }

      if (options.length > 0) {
        this.pendingCallsBySeat.set(s, options);
      }
    }

    if (this.pendingCallsBySeat.size === 0) {
      this.finalizeRiichiIfPending(discarderSeat, isRiichiDecl);
      if (discarderSeat === 3) this.isUninterruptedFirstTurn = false;
      this.currentTurnSeat = (discarderSeat + 1) % 4;
      this.drawForCurrentPlayer(false, false);
      return;
    }

    this.phase = 'claiming';
    this.turnDeadline = Date.now() + 12000;
    this.emitState();

    // Auto-respond for bots & set claim deadline
    this.scheduleClaimTimers();
  }

  private finalizeRiichiIfPending(discarderSeat: number, isRiichiDecl: boolean): void {
    if (!isRiichiDecl) return;
    const ps = this.playerStates[discarderSeat];
    ps.score -= 1000;
    this.riichiSticks += 1;
    ps.isRiichi = true;
    ps.isDoubleRiichi = this.isUninterruptedFirstTurn;
    ps.isIppatsu = true;
    ps.riichiInMatch += 1;
  }

  private scheduleClaimTimers(): void {
    this.clearTimers();

    // Bot responses
    const hasBotsPending = Array.from(this.pendingCallsBySeat.keys()).some((s) => this.seats[s].isBot);
    if (hasBotsPending) {
      this.botTimer = setTimeout(() => {
        if (this.phase !== 'claiming') return;
        for (const [s, opts] of this.pendingCallsBySeat.entries()) {
          if (this.seats[s].isBot && !this.claimResponses.has(s)) {
            const hasRon = opts.some((o) => o.type === 'ron');
            if (hasRon) {
              this.claimResponses.set(s, { seatIndex: s, action: 'ron' });
            } else {
              // Bot calls Pon on Yakuhai or pair-heavy hands occasionally
              const ponOpt = opts.find((o) => o.type === 'pon');
              const ps = this.playerStates[s];
              const isYakuhaiTile =
                ponOpt &&
                (ponOpt.tile.suit === 'dragon' ||
                  (ponOpt.tile.suit === 'wind' && (ponOpt.tile.rank - 1 === ps.seatWind || ponOpt.tile.rank - 1 === this.roundWind)));
              if (ponOpt && isYakuhaiTile) {
                this.claimResponses.set(s, { seatIndex: s, action: 'pon' });
              } else {
                this.claimResponses.set(s, { seatIndex: s, action: 'pass' });
              }
            }
          }
        }
        this.tryResolveClaims();
      }, 650);
    }

    this.turnTimer = setTimeout(() => {
      if (this.phase !== 'claiming') return;
      for (const s of this.pendingCallsBySeat.keys()) {
        if (!this.claimResponses.has(s)) {
          this.claimResponses.set(s, { seatIndex: s, action: 'pass' });
        }
      }
      this.tryResolveClaims();
    }, 12000);
  }

  public handleCallResponse(
    playerId: string,
    action: 'ron' | 'pon' | 'kan' | 'chi' | 'pass',
    chiTileIds?: string[]
  ): void {
    const seat = this.findSeatByPlayerId(playerId);
    if (seat < 0 || this.phase !== 'claiming') return;
    const opts = this.pendingCallsBySeat.get(seat);
    if (!opts) return;

    if (action !== 'pass' && !opts.some((o) => o.type === action)) return;

    this.claimResponses.set(seat, { seatIndex: seat, action, chiTileIds });
    this.tryResolveClaims();
  }

  private tryResolveClaims(): void {
    if (this.phase !== 'claiming') return;

    // If anyone responded 'ron', check if any OTHER seat with 'ron' option hasn't responded yet
    for (const s of this.pendingCallsBySeat.keys()) {
      if (!this.claimResponses.has(s)) {
        return; // still waiting
      }
    }

    this.clearTimers();
    const discardInfo = this.lastDiscard;
    if (!discardInfo) return;

    const { seatIndex: discarderSeat, tile, isRiichiDecl } = discardInfo;

    // Mark tempFuriten for anyone who passed on Ron
    for (const [s, opts] of this.pendingCallsBySeat.entries()) {
      const resp = this.claimResponses.get(s);
      if (opts.some((o) => o.type === 'ron') && resp?.action !== 'ron') {
        const ps = this.playerStates[s];
        ps.tempFuriten = true;
        if (ps.isRiichi) ps.riichiFuriten = true;
      }
    }

    // 1. Check Rons in turn order from discarder
    const ronSeats: number[] = [];
    for (let offset = 1; offset <= 3; offset++) {
      const s = (discarderSeat + offset) % 4;
      if (this.claimResponses.get(s)?.action === 'ron') {
        ronSeats.push(s);
      }
    }

    if (ronSeats.length > 0) {
      this.resolveWinners(
        ronSeats.map((s) => ({ seatIndex: s, winType: 'ron' as const, winningTile: tile, loserSeat: discarderSeat })),
        false
      );
      return;
    }

    // Discard was not Ronned -> finalize Riichi if declared
    this.finalizeRiichiIfPending(discarderSeat, isRiichiDecl);

    // 2. Check Pon / Kan
    for (let offset = 1; offset <= 3; offset++) {
      const s = (discarderSeat + offset) % 4;
      const resp = this.claimResponses.get(s);
      if (resp?.action === 'kan' || resp?.action === 'pon') {
        this.executeOpenMeld(s, discarderSeat, tile, resp.action);
        return;
      }
    }

    // 3. Check Chi (only next seat)
    const chiSeat = (discarderSeat + 1) % 4;
    const chiResp = this.claimResponses.get(chiSeat);
    if (chiResp?.action === 'chi') {
      this.executeOpenChi(chiSeat, discarderSeat, tile, chiResp.chiTileIds);
      return;
    }

    // 4. All passed -> advance turn
    this.pendingCallsBySeat.clear();
    this.claimResponses.clear();
    if (discarderSeat === 3) this.isUninterruptedFirstTurn = false;
    this.currentTurnSeat = (discarderSeat + 1) % 4;
    this.drawForCurrentPlayer(false, false);
  }

  private executeOpenMeld(callerSeat: number, discarderSeat: number, tile: Tile, action: 'pon' | 'kan'): void {
    const ps = this.playerStates[callerSeat];
    const discarderPs = this.playerStates[discarderSeat];
    const lastEntry = discarderPs.discards[discarderPs.discards.length - 1];
    if (lastEntry) lastEntry.wasCalled = true;

    const needed = action === 'pon' ? 2 : 3;
    const taken: Tile[] = [];
    ps.hand = ps.hand.filter((t) => {
      if (t.code === tile.code && taken.length < needed) {
        taken.push(t);
        return false;
      }
      return true;
    });

    const fromSeatOffset = ((discarderSeat - callerSeat) + 4) % 4;
    const meld: Meld = {
      type: action === 'pon' ? 'pon' : 'daiminkan',
      tiles: [...taken, tile],
      calledTileId: tile.id,
      fromSeatOffset,
    };
    ps.melds.push(meld);

    // Any call breaks Ippatsu and first uninterrupted turn
    for (const p of this.playerStates) p.isIppatsu = false;
    this.isUninterruptedFirstTurn = false;
    this.pendingCallsBySeat.clear();
    this.claimResponses.clear();
    this.currentTurnSeat = callerSeat;

    if (action === 'kan') {
      if (this.revealedDoraCount < 5) this.revealedDoraCount++;
      this.drawForCurrentPlayer(true, false);
    } else {
      this.phase = 'playing';
      this.scheduleTurnAction();
      this.emitState();
    }
  }

  private executeOpenChi(callerSeat: number, discarderSeat: number, tile: Tile, chiTileIds?: string[]): void {
    const ps = this.playerStates[callerSeat];
    const combos = getChiCombinations(ps.hand, tile);
    if (combos.length === 0) {
      this.currentTurnSeat = (discarderSeat + 1) % 4;
      this.drawForCurrentPlayer(false, false);
      return;
    }

    let chosen = combos[0];
    if (chiTileIds && chiTileIds.length === 2) {
      const matched = combos.find((c) => c.every((t) => chiTileIds.includes(t.id)));
      if (matched) chosen = matched;
    }

    const chosenIds = new Set(chosen.map((t) => t.id));
    ps.hand = ps.hand.filter((t) => !chosenIds.has(t.id));

    const discarderPs = this.playerStates[discarderSeat];
    const lastEntry = discarderPs.discards[discarderPs.discards.length - 1];
    if (lastEntry) lastEntry.wasCalled = true;

    const meld: Meld = {
      type: 'chi',
      tiles: sortTiles([tile, ...chosen]),
      calledTileId: tile.id,
      fromSeatOffset: 3, // left
    };
    ps.melds.push(meld);

    for (const p of this.playerStates) p.isIppatsu = false;
    this.isUninterruptedFirstTurn = false;
    this.pendingCallsBySeat.clear();
    this.claimResponses.clear();
    this.currentTurnSeat = callerSeat;
    this.phase = 'playing';
    this.scheduleTurnAction();
    this.emitState();
  }

  public handleSelfAction(
    playerId: string,
    action: 'tsumo' | 'ankan' | 'kakan' | 'kyuushu',
    tileCode?: string
  ): void {
    const seat = this.findSeatByPlayerId(playerId);
    if (seat < 0 || this.phase !== 'playing' || seat !== this.currentTurnSeat) return;

    const opts = this.getSelfActionsForSeat(seat);
    if (!opts) return;

    const ps = this.playerStates[seat];
    if (action === 'tsumo' && opts.canTsumo && ps.drawnTile) {
      this.clearTimers();
      this.resolveWinners([{ seatIndex: seat, winType: 'tsumo', winningTile: ps.drawnTile }], false);
      return;
    }

    if (action === 'kyuushu' && opts.canKyuushu) {
      this.clearTimers();
      this.finishAbortiveDraw('Kyuushu Kyuuhai (9+ Ubin Terminal/Honor Berbeda di Awal Ronde)');
      return;
    }

    if (action === 'ankan' && tileCode && opts.ankanCodes.includes(tileCode)) {
      this.clearTimers();
      const full = [...ps.hand, ...(ps.drawnTile ? [ps.drawnTile] : [])];
      const quadTiles = full.filter((t) => t.code === tileCode);
      ps.hand = sortTiles(full.filter((t) => t.code !== tileCode));
      ps.drawnTile = null;
      ps.melds.push({ type: 'ankan', tiles: quadTiles });
      for (const p of this.playerStates) p.isIppatsu = false;
      this.isUninterruptedFirstTurn = false;
      if (this.revealedDoraCount < 5) this.revealedDoraCount++;
      this.drawForCurrentPlayer(true, false);
      return;
    }

    if (action === 'kakan' && tileCode && opts.kakanCodes.includes(tileCode)) {
      this.clearTimers();
      const full = [...ps.hand, ...(ps.drawnTile ? [ps.drawnTile] : [])];
      const promoIdx = full.findIndex((t) => t.code === tileCode);
      if (promoIdx < 0) return;
      const promoTile = full[promoIdx];
      full.splice(promoIdx, 1);
      ps.hand = sortTiles(full);
      ps.drawnTile = null;

      const ponMeld = ps.melds.find((m) => m.type === 'pon' && m.tiles[0].code === tileCode);
      if (!ponMeld) return;
      ponMeld.type = 'kakan';
      ponMeld.tiles.push(promoTile);

      // Check Chankan (robbing a Kakan)
      const chankanWinners: { seatIndex: number; winType: 'ron'; winningTile: Tile; loserSeat: number }[] = [];
      for (let offset = 1; offset <= 3; offset++) {
        const s = (seat + offset) % 4;
        const other = this.playerStates[s];
        if (!other.isFuriten && !other.tempFuriten && !other.riichiFuriten && canCompleteShape(other.hand, other.melds, promoTile.code)) {
          const ev = evaluateWinningHand({
            concealedHand: [...other.hand, promoTile],
            melds: other.melds,
            winningTile: promoTile,
            winType: 'ron',
            seatWind: other.seatWind,
            roundWind: this.roundWind,
            isRiichi: other.isRiichi,
            isDoubleRiichi: other.isDoubleRiichi,
            isIppatsu: other.isIppatsu,
            isHaiteiOrHoutei: false,
            isRinshan: false,
            isChankan: true,
            isTenhou: false,
            isChiihou: false,
            doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
            uradoraIndicators: this.uradoraIndicators.slice(0, this.revealedDoraCount),
            bonusTiles: other.bonusTiles,
            honba: this.honba,
            riichiSticks: this.riichiSticks,
            seatIndex: s,
            dealerSeat: this.dealerSeat,
            loserSeat: seat,
            kuitan: this.settings.kuitan,
          });
          if (ev.valid) {
            chankanWinners.push({ seatIndex: s, winType: 'ron', winningTile: promoTile, loserSeat: seat });
          }
        }
      }

      if (chankanWinners.length > 0) {
        this.resolveWinners(chankanWinners, true);
        return;
      }

      for (const p of this.playerStates) p.isIppatsu = false;
      this.isUninterruptedFirstTurn = false;
      if (this.revealedDoraCount < 5) this.revealedDoraCount++;
      this.drawForCurrentPlayer(true, false);
    }
  }

  private resolveWinners(
    wins: { seatIndex: number; winType: 'tsumo' | 'ron'; winningTile: Tile; loserSeat?: number }[],
    isChankan: boolean
  ): void {
    this.clearTimers();
    const scoreDeltas = [0, 0, 0, 0];
    const winners: WinnerSummary[] = [];

    wins.forEach((w, idx) => {
      const ps = this.playerStates[w.seatIndex];
      const concealedHand =
        w.winType === 'tsumo'
          ? [...ps.hand, w.winningTile]
          : [...ps.hand, w.winningTile];

      const isInitialDealer = this.isUninterruptedFirstTurn && ps.discards.length === 0 && w.seatIndex === this.dealerSeat && w.winType === 'tsumo';
      const isFirstNonDealer = this.isUninterruptedFirstTurn && ps.discards.length === 0 && w.seatIndex !== this.dealerSeat && w.winType === 'tsumo';

      // Only the head-bump (first) winner claims existing riichi sticks & honba pot
      const sticksForThisWinner = idx === 0 ? this.riichiSticks : 0;
      const honbaForThisWinner = idx === 0 ? this.honba : 0;

      const scoreResult: HandScoreResult = evaluateWinningHand({
        concealedHand,
        melds: ps.melds,
        winningTile: w.winningTile,
        winType: w.winType,
        seatWind: ps.seatWind,
        roundWind: this.roundWind,
        isRiichi: ps.isRiichi,
        isDoubleRiichi: ps.isDoubleRiichi,
        isIppatsu: ps.isIppatsu,
        isHaiteiOrHoutei: this.liveWall.length === 0 && !this.lastDrawWasRinshan,
        isRinshan: w.winType === 'tsumo' && this.lastDrawWasRinshan,
        isChankan,
        isTenhou: isInitialDealer,
        isChiihou: isFirstNonDealer,
        doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
        uradoraIndicators: this.uradoraIndicators.slice(0, this.revealedDoraCount),
        bonusTiles: ps.bonusTiles,
        honba: honbaForThisWinner,
        riichiSticks: sticksForThisWinner,
        seatIndex: w.seatIndex,
        dealerSeat: this.dealerSeat,
        loserSeat: w.loserSeat,
        kuitan: this.settings.kuitan,
      });

      if (scoreResult.isYakuman) {
        ps.yakumanInMatch += scoreResult.yakumanCount;
      }

      const delta = [0, 0, 0, 0];
      let gained = sticksForThisWinner * 1000;
      for (const p of scoreResult.payments) {
        delta[p.fromSeat] -= p.amount;
        scoreDeltas[p.fromSeat] -= p.amount;
        gained += p.amount;
      }
      delta[w.seatIndex] += gained;
      scoreDeltas[w.seatIndex] += gained;

      winners.push({
        seatIndex: w.seatIndex,
        playerName: this.seats[w.seatIndex].name,
        winType: w.winType,
        winningTile: w.winningTile,
        hand: sortTiles(ps.hand),
        melds: ps.melds,
        bonusTiles: ps.bonusTiles,
        scoreResult,
        scoreDelta: delta,
      });
    });

    for (let s = 0; s < 4; s++) {
      this.playerStates[s].score += scoreDeltas[s];
    }

    this.riichiSticks = 0;
    const dealerWon = wins.some((w) => w.seatIndex === this.dealerSeat);
    this.finalizeRoundEnd('win', undefined, winners, [], scoreDeltas, dealerWon);
  }

  private finishExhaustiveDraw(): void {
    this.clearTimers();
    const tenpaiSeats: number[] = [];
    for (let s = 0; s < 4; s++) {
      const ps = this.playerStates[s];
      if (getWinningWaits(ps.hand, ps.melds).length > 0) {
        tenpaiSeats.push(s);
      }
    }

    const scoreDeltas = [0, 0, 0, 0];
    if (tenpaiSeats.length > 0 && tenpaiSeats.length < 4) {
      const gain = 3000 / tenpaiSeats.length;
      const loss = 3000 / (4 - tenpaiSeats.length);
      for (let s = 0; s < 4; s++) {
        scoreDeltas[s] = tenpaiSeats.includes(s) ? gain : -loss;
        this.playerStates[s].score += scoreDeltas[s];
      }
    }

    const dealerTenpai = tenpaiSeats.includes(this.dealerSeat);
    this.finalizeRoundEnd('exhaustive_draw', 'Tembok Ubin Habis (Ryuukyoku)', [], tenpaiSeats, scoreDeltas, dealerTenpai, true);
  }

  private finishAbortiveDraw(reason: string): void {
    this.clearTimers();
    this.finalizeRoundEnd('abortive_draw', reason, [], [], [0, 0, 0, 0], true, true);
  }

  private finalizeRoundEnd(
    type: 'win' | 'exhaustive_draw' | 'abortive_draw',
    reason: string | undefined,
    winners: WinnerSummary[],
    tenpaiSeats: number[],
    scoreDeltas: number[],
    keepDealer: boolean,
    incrementHonbaOnRepeat = false
  ): void {
    const anyBust = this.playerStates.some((ps) => ps.score < 0);

    let nextWind = this.roundWind;
    let nextNum = this.roundNumber;
    let nextDealer = this.dealerSeat;
    let nextHonba = this.honba;
    let matchEnded = anyBust;

    if (!matchEnded) {
      if (keepDealer) {
        nextHonba = incrementHonbaOnRepeat || type === 'win' ? this.honba + 1 : this.honba + 1;
      } else {
        nextHonba = 0;
        nextDealer = (this.dealerSeat + 1) % 4;
        if (this.roundNumber < 4) {
          nextNum = this.roundNumber + 1;
        } else {
          nextNum = 1;
          if (this.roundWind === 0 && this.settings.gameLength === 'hanchan') {
            nextWind = 1;
          } else {
            matchEnded = true;
          }
        }
      }
    }

    const scoresAfter = this.playerStates.map((ps) => ps.score);
    let finalStandings: RoundSummary['finalStandings'];

    if (matchEnded) {
      // Distribute any remaining riichi sticks to top player
      const sorted = [...this.playerStates].sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex);
      if (this.riichiSticks > 0) {
        sorted[0].score += this.riichiSticks * 1000;
        scoresAfter[sorted[0].seatIndex] = sorted[0].score;
        this.riichiSticks = 0;
      }

      const umaValues = [20, 10, -10, -20];
      const matchInput = sorted.map((ps, idx) => {
        const seat = this.seats[ps.seatIndex];
        return {
          playerId: seat.playerId ?? `seat_${ps.seatIndex}`,
          name: seat.name,
          isBot: seat.isBot,
          score: ps.score,
          placement: idx + 1,
          riichiInMatch: ps.riichiInMatch,
          yakumanInMatch: ps.yakumanInMatch,
        };
      });

      const eloUpdates = store.recordMatch(
        this.settings.isRanked ? 'ranked' : 'custom',
        this.settings.gameLength,
        matchInput
      );

      finalStandings = sorted.map((ps, idx) => {
        const seat = this.seats[ps.seatIndex];
        const pid = seat.playerId ?? `seat_${ps.seatIndex}`;
        const upd = eloUpdates.find((u) => u.playerId === pid);
        const oka = idx === 0 ? 20 : 0;
        const umaOka = Math.round(((ps.score - 30000) / 1000 + umaValues[idx] + oka) * 10) / 10;
        if (upd && !seat.isBot) {
          seat.elo = upd.newElo;
          seat.rankTier = upd.newTier;
        }
        return {
          seatIndex: ps.seatIndex,
          playerId: pid,
          name: seat.name,
          isBot: seat.isBot,
          score: ps.score,
          placement: idx + 1,
          umaOka,
          eloDelta: upd?.eloDelta ?? 0,
          newElo: upd?.newElo ?? seat.elo,
          newTier: upd?.newTier ?? seat.rankTier,
        };
      });

      this.status = 'finished';
      this.phase = 'match_end';
    } else {
      this.phase = 'round_end';
    }

    const anyRiichiWin = winners.some((w) => this.playerStates[w.seatIndex].isRiichi);
    this.roundSummary = {
      type,
      reason,
      winners,
      tenpaiSeats,
      scoreDeltas,
      scoresAfter,
      doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
      uradoraIndicators: anyRiichiWin ? this.uradoraIndicators.slice(0, this.revealedDoraCount) : [],
      nextRoundWind: nextWind,
      nextRoundNumber: nextNum,
      nextHonba,
      matchEnded,
      finalStandings,
    };

    // Update round cursors for next round
    this.roundWind = nextWind;
    this.roundNumber = nextNum;
    this.dealerSeat = nextDealer;
    this.honba = nextHonba;

    // Bots are automatically ready for next round
    for (let s = 0; s < 4; s++) {
      this.playerStates[s].readyNextRound = this.seats[s].isBot;
    }

    this.emitState();
  }

  public handleReadyNextRound(playerId: string): void {
    if (this.phase === 'match_end') return;
    if (this.phase !== 'round_end') return;

    if (playerId === this.hubControllerId) {
      this.startRound();
      return;
    }

    const seat = this.findSeatByPlayerId(playerId);
    if (seat < 0) return;

    this.playerStates[seat].readyNextRound = true;
    const allHumansReady = this.playerStates.every((ps, idx) => this.seats[idx].isBot || !this.seats[idx].isConnected || ps.readyNextRound);
    if (allHumansReady) {
      this.startRound();
    } else {
      this.emitState();
    }
  }

  private scheduleTurnAction(): void {
    this.clearTimers();
    const ps = this.playerStates[this.currentTurnSeat];
    const seat = this.seats[this.currentTurnSeat];
    const ms = this.settings.turnSeconds * 1000;
    this.turnDeadline = Date.now() + ms;

    if (seat.isBot) {
      this.botTimer = setTimeout(() => {
        if (this.phase !== 'playing' || !ps.drawnTile) return;
        const selfOpts = this.getSelfActionsForSeat(this.currentTurnSeat);
        if (selfOpts?.canTsumo) {
          this.handleSelfAction(seat.playerId!, 'tsumo');
          return;
        }
        if (selfOpts?.canRiichi && selfOpts.riichiDiscardCodes.length > 0) {
          const targetCode = selfOpts.riichiDiscardCodes[0];
          const full = [...ps.hand, ps.drawnTile];
          const tileToDiscard = full.find((t) => t.code === targetCode) ?? ps.drawnTile;
          this.executeDiscard(this.currentTurnSeat, tileToDiscard.id, true);
          return;
        }
        const chosen = this.chooseBotDiscard(ps);
        this.executeDiscard(this.currentTurnSeat, chosen.id, false);
      }, 650);
      return;
    }

    // Human turn timeout -> auto tsumogiri
    this.turnTimer = setTimeout(() => {
      if (this.phase !== 'playing') return;
      const fallback = ps.drawnTile ?? ps.hand[ps.hand.length - 1];
      if (fallback) {
        this.executeDiscard(this.currentTurnSeat, fallback.id, false);
      }
    }, ms);
  }

  private chooseBotDiscard(ps: InternalPlayerState): Tile {
    if (ps.isRiichi && ps.drawnTile) return ps.drawnTile;
    const full = [...ps.hand, ...(ps.drawnTile ? [ps.drawnTile] : [])];
    const counts = new Map<string, number>();
    for (const t of full) counts.set(t.code, (counts.get(t.code) ?? 0) + 1);

    let worstTile = full[full.length - 1];
    let worstScore = 999;

    for (const t of full) {
      let score = 0;
      const cnt = counts.get(t.code) ?? 1;
      if (cnt >= 2) score += cnt * 12;
      if (t.suit === 'wind' || t.suit === 'dragon') {
        score += cnt === 1 ? -10 : 8;
      } else {
        if (t.rank === 1 || t.rank === 9) score -= 4;
        else if (t.rank >= 3 && t.rank <= 7) score += 5;
        const idx = tileCodeToIndex(t.code);
        const hasLeft = full.some((o) => tileCodeToIndex(o.code) === idx - 1 && o.suit === t.suit);
        const hasRight = full.some((o) => tileCodeToIndex(o.code) === idx + 1 && o.suit === t.suit);
        const hasSkipL = full.some((o) => tileCodeToIndex(o.code) === idx - 2 && o.suit === t.suit);
        const hasSkipR = full.some((o) => tileCodeToIndex(o.code) === idx + 2 && o.suit === t.suit);
        if (hasLeft) score += 8;
        if (hasRight) score += 8;
        if (hasSkipL) score += 4;
        if (hasSkipR) score += 4;
      }
      if (t.isRed) score += 4;
      if (score < worstScore) {
        worstScore = score;
        worstTile = t;
      }
    }
    return worstTile;
  }

  public addChat(playerId: string, text: string): void {
    const seat = this.findSeatByPlayerId(playerId);
    if (seat < 0) return;
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    const msg: ChatMessage = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: this.seats[seat].name,
      seatIndex: seat,
      text: clean,
      timestamp: Date.now(),
    };
    this.chat.push(msg);
    if (this.chat.length > 50) this.chat = this.chat.slice(-50);
    this.onChatMessage(this, msg);
  }

  public getRoomState(): ClientRoomState {
    return {
      roomId: this.roomId,
      code: this.code,
      hostId: this.hostId,
      hubControllerId: this.hubControllerId,
      status: this.status,
      settings: this.settings,
      seats: this.seats,
    };
  }

  public getGameStateForPlayer(playerId: string): ClientGameState | null {
    if (this.status === 'waiting') return null;
    const mySeat = this.findSeatByPlayerId(playerId);
    const isHubDisplay = mySeat < 0 && playerId === this.hubControllerId;
    const viewerSeat = mySeat >= 0 ? mySeat : 0;

    const showAllHands = this.phase === 'round_end' || this.phase === 'match_end';

    // Visible tiles for wait remaining counts
    const visibleCounts = new Map<string, number>();
    const addVisible = (code: string) => visibleCounts.set(code, (visibleCounts.get(code) ?? 0) + 1);
    for (const d of this.doraIndicators.slice(0, this.revealedDoraCount)) addVisible(d.code);
    for (const ps of this.playerStates) {
      for (const m of ps.melds) for (const t of m.tiles) addVisible(t.code);
      for (const d of ps.discards) {
        if (!d.wasCalled) addVisible(d.tile.code);
      }
    }

    let waits: { code: string; remaining: number }[] = [];
    if (!isHubDisplay) {
      const viewerPs = this.playerStates[viewerSeat];
      for (const t of viewerPs.hand) addVisible(t.code);
      if (viewerPs.drawnTile) addVisible(viewerPs.drawnTile.code);

      const rawWaits = getWinningWaits(viewerPs.hand, viewerPs.melds);
      waits = rawWaits.map((code) => ({
        code,
        remaining: Math.max(0, 4 - (visibleCounts.get(code) ?? 0)),
      }));
    }

    const players: ClientPlayerView[] = this.playerStates.map((ps, idx) => {
      const seat = this.seats[idx];
      const revealHand = showAllHands || (!isHubDisplay && idx === viewerSeat);
      return {
        seatIndex: idx,
        playerId: seat.playerId,
        name: seat.name,
        avatarIndex: seat.avatarIndex,
        elo: seat.elo,
        rankTier: seat.rankTier,
        isBot: seat.isBot,
        isConnected: seat.isConnected,
        seatWind: ps.seatWind,
        score: ps.score,
        isRiichi: ps.isRiichi,
        isDoubleRiichi: ps.isDoubleRiichi,
        isFuriten: !isHubDisplay && idx === viewerSeat ? ps.isFuriten || ps.tempFuriten || ps.riichiFuriten : false,
        handCount: ps.hand.length + (ps.drawnTile ? 1 : 0),
        hand: revealHand ? ps.hand : [],
        drawnTile: revealHand ? ps.drawnTile : null,
        melds: ps.melds,
        bonusTiles: ps.bonusTiles,
        discards: ps.discards,
        readyNextRound: ps.readyNextRound,
      };
    });

    const pendingCalls =
      !isHubDisplay && this.phase === 'claiming' && !this.claimResponses.has(viewerSeat)
        ? this.pendingCallsBySeat.get(viewerSeat) ?? []
        : [];

    const selfActions = !isHubDisplay ? this.getSelfActionsForSeat(viewerSeat) : null;

    return {
      roomId: this.roomId,
      code: this.code,
      settings: this.settings,
      mySeat: viewerSeat,
      isHubDisplay,
      phase: this.phase,
      roundWind: this.roundWind,
      roundNumber: this.roundNumber,
      dealerSeat: this.dealerSeat,
      honba: this.honba,
      riichiSticks: this.riichiSticks,
      liveWallRemaining: this.liveWall.length,
      doraIndicators: this.doraIndicators.slice(0, this.revealedDoraCount),
      currentTurnSeat: this.currentTurnSeat,
      lastDiscard: this.lastDiscard ? { seatIndex: this.lastDiscard.seatIndex, tile: this.lastDiscard.tile } : null,
      turnDeadline: this.turnDeadline,
      players,
      pendingCalls,
      selfActions,
      waits,
      roundSummary: this.roundSummary,
      chat: this.chat,
    };
  }

  private emitState(): void {
    this.onStateChanged(this);
  }
}
