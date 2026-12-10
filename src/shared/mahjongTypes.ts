export type TileSuit = 'man' | 'pin' | 'sou' | 'wind' | 'dragon' | 'flower';

export interface Tile {
  id: string;
  /** Canonical code: 1m..9m, 1p..9p, 1s..9s, 1z..4z (E,S,W,N), 5z..7z (Wh,Gr,Rd), 1f..8f (Bonus) */
  code: string;
  suit: TileSuit;
  rank: number;
  isRed?: boolean;
}

export type MeldType = 'chi' | 'pon' | 'ankan' | 'daiminkan' | 'kakan';

export interface Meld {
  type: MeldType;
  tiles: Tile[];
  calledTileId?: string;
  /** Relative seat from melder: 1 = right (shimocha), 2 = across (toimen), 3 = left (kamicha) */
  fromSeatOffset?: number;
}

export interface DiscardEntry {
  tile: Tile;
  isRiichi: boolean;
  isTsumogiri: boolean;
  wasCalled: boolean;
}

export type WindIndex = 0 | 1 | 2 | 3; // 0=East, 1=South, 2=West, 3=North

export interface RoomSettings {
  name: string;
  gameLength: 'east' | 'hanchan';
  redFives: boolean;
  kuitan: boolean;
  bonusTiles: boolean;
  turnSeconds: number;
  isRanked: boolean;
  isPublic: boolean;
}

export interface PlayerProfile {
  id: string;
  username: string;
  name: string;
  avatarIndex: number;
  isAdmin?: boolean;
  elo: number;
  rankTier: string;
  rankPoints: number;
  gamesPlayed: number;
  wins: number;
  firstPlaces: number;
  secondPlaces: number;
  thirdPlaces: number;
  fourthPlaces: number;
  riichiCount: number;
  yakumanCount: number;
  createdAt: number;
}

export interface MatchRecord {
  id: string;
  playedAt: number;
  mode: 'ranked' | 'custom';
  gameLength: 'east' | 'hanchan';
  players: {
    id: string;
    name: string;
    score: number;
    placement: number;
    eloDelta: number;
  }[];
}

export interface RoomSeat {
  seatIndex: number;
  playerId: string | null;
  name: string;
  avatarIndex: number;
  elo: number;
  rankTier: string;
  isBot: boolean;
  isReady: boolean;
  isConnected: boolean;
}

export interface ClientRoomState {
  roomId: string;
  code: string;
  hostId: string;
  hubControllerId: string | null;
  status: 'waiting' | 'playing' | 'finished';
  settings: RoomSettings;
  seats: RoomSeat[];
}

export interface PublicRoomSummary {
  roomId: string;
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  settings: RoomSettings;
}

export interface YakuItem {
  id: string;
  name: string;
  japaneseName: string;
  han: number;
  isYakuman?: boolean;
}

export interface HandScoreResult {
  valid: boolean;
  isYakuman: boolean;
  yakumanCount: number;
  han: number;
  fu: number;
  yaku: YakuItem[];
  doraCount: number;
  akadoraCount: number;
  uradoraCount: number;
  bonusCount: number;
  basePoints: number;
  totalPoints: number;
  limitLabel: string;
  payments: {
    fromSeat: number;
    amount: number;
  }[];
}

export interface WinnerSummary {
  seatIndex: number;
  playerName: string;
  winType: 'tsumo' | 'ron';
  winningTile: Tile;
  hand: Tile[];
  melds: Meld[];
  bonusTiles: Tile[];
  scoreResult: HandScoreResult;
  scoreDelta: number[];
}

export interface RoundSummary {
  type: 'win' | 'exhaustive_draw' | 'abortive_draw';
  reason?: string;
  winners: WinnerSummary[];
  tenpaiSeats: number[];
  scoreDeltas: number[];
  scoresAfter: number[];
  doraIndicators: Tile[];
  uradoraIndicators: Tile[];
  nextRoundWind: WindIndex;
  nextRoundNumber: number;
  nextHonba: number;
  matchEnded: boolean;
  finalStandings?: {
    seatIndex: number;
    playerId: string;
    name: string;
    isBot: boolean;
    score: number;
    placement: number;
    umaOka: number;
    eloDelta: number;
    newElo: number;
    newTier: string;
  }[];
}

export interface CallOption {
  type: 'ron' | 'pon' | 'kan' | 'chi';
  tile: Tile;
  chiCombos?: Tile[][];
}

export interface SelfActionOptions {
  canTsumo: boolean;
  canRiichi: boolean;
  riichiDiscardCodes: string[];
  ankanCodes: string[];
  kakanCodes: string[];
  canKyuushu: boolean;
}

export interface ClientPlayerView {
  seatIndex: number;
  playerId: string | null;
  name: string;
  avatarIndex: number;
  elo: number;
  rankTier: string;
  isBot: boolean;
  isConnected: boolean;
  seatWind: WindIndex;
  score: number;
  isRiichi: boolean;
  isDoubleRiichi: boolean;
  isFuriten: boolean;
  handCount: number;
  hand: Tile[];
  drawnTile: Tile | null;
  melds: Meld[];
  bonusTiles: Tile[];
  discards: DiscardEntry[];
  readyNextRound: boolean;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  seatIndex: number;
  text: string;
  timestamp: number;
}

export interface ClientGameState {
  roomId: string;
  code: string;
  settings: RoomSettings;
  mySeat: number;
  isHubDisplay: boolean;
  phase: 'playing' | 'claiming' | 'round_end' | 'match_end';
  roundWind: WindIndex;
  roundNumber: number; // 1..4
  dealerSeat: number;
  honba: number;
  riichiSticks: number;
  liveWallRemaining: number;
  doraIndicators: Tile[];
  currentTurnSeat: number;
  lastDiscard: {
    seatIndex: number;
    tile: Tile;
  } | null;
  turnDeadline: number;
  players: ClientPlayerView[];
  pendingCalls: CallOption[];
  selfActions: SelfActionOptions | null;
  waits: { code: string; remaining: number }[];
  roundSummary: RoundSummary | null;
  chat: ChatMessage[];
}

export type ClientToServerMessage =
  | { type: 'auth:token'; token: string }
  | { type: 'queue:join' }
  | { type: 'queue:leave' }
  | { type: 'room:create'; settings: Partial<RoomSettings>; asHub?: boolean }
  | { type: 'room:join'; code: string }
  | { type: 'room:leave' }
  | { type: 'room:add_bot' }
  | { type: 'room:remove_bot'; seatIndex: number }
  | { type: 'room:update_settings'; settings: Partial<RoomSettings> }
  | { type: 'room:start' }
  | { type: 'game:discard'; tileId: string; declareRiichi?: boolean }
  | { type: 'game:self_action'; action: 'tsumo' | 'ankan' | 'kakan' | 'kyuushu'; tileCode?: string }
  | { type: 'game:call'; action: 'ron' | 'pon' | 'kan' | 'chi' | 'pass'; chiTileIds?: string[] }
  | { type: 'game:ready_next' }
  | { type: 'game:chat'; text: string };

export type ServerToClientMessage =
  | { type: 'auth:ok'; profile: PlayerProfile; queueSize: number }
  | { type: 'auth:kicked'; reason: string }
  | { type: 'queue:update'; inQueue: boolean; queueSize: number }
  | { type: 'room:state'; room: ClientRoomState | null }
  | { type: 'game:state'; game: ClientGameState }
  | { type: 'game:chat'; message: ChatMessage }
  | { type: 'error'; message: string };
