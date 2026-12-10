import type {
  HandScoreResult,
  Meld,
  Tile,
  TileSuit,
  WindIndex,
  YakuItem,
} from './mahjongTypes.ts';

export const TILE_CODES: string[] = [
  '1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m',
  '1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p',
  '1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s',
  '1z', '2z', '3z', '4z', '5z', '6z', '7z',
];

const CODE_TO_INDEX = new Map<string, number>(
  TILE_CODES.map((c, idx) => [c, idx])
);

const TERMINAL_INDICES = new Set([0, 8, 9, 17, 18, 26]);
const HONOR_INDICES = new Set([27, 28, 29, 30, 31, 32, 33]);
const TERMINAL_OR_HONOR_INDICES = new Set([...TERMINAL_INDICES, ...HONOR_INDICES]);
const GREEN_INDICES = new Set([19, 20, 21, 23, 25, 32]); // 2s,3s,4s,6s,8s,6z(Green Dragon)

export function tileCodeToIndex(code: string): number {
  return CODE_TO_INDEX.get(code) ?? -1;
}

export function indexToTileCode(idx: number): string {
  return TILE_CODES[idx] ?? '';
}

export function parseTileCode(code: string): { suit: TileSuit; rank: number } {
  const rank = parseInt(code[0], 10);
  const s = code[1];
  if (s === 'm') return { suit: 'man', rank };
  if (s === 'p') return { suit: 'pin', rank };
  if (s === 's') return { suit: 'sou', rank };
  if (s === 'f') return { suit: 'flower', rank };
  if (rank >= 1 && rank <= 4) return { suit: 'wind', rank };
  return { suit: 'dragon', rank };
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const ia = tileCodeToIndex(a.code);
    const ib = tileCodeToIndex(b.code);
    if (ia !== ib) return ia - ib;
    if (Boolean(a.isRed) !== Boolean(b.isRed)) return a.isRed ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
}

export function createDeck(options: { redFives: boolean; bonusTiles: boolean }): Tile[] {
  const deck: Tile[] = [];
  let seq = 0;

  for (const code of TILE_CODES) {
    const { suit, rank } = parseTileCode(code);
    for (let copy = 0; copy < 4; copy++) {
      const isRed =
        options.redFives &&
        copy === 0 &&
        rank === 5 &&
        (suit === 'man' || suit === 'pin' || suit === 'sou');
      deck.push({
        id: `t_${seq++}_${code}${isRed ? 'r' : ''}`,
        code,
        suit,
        rank,
        ...(isRed ? { isRed: true } : {}),
      });
    }
  }

  if (options.bonusTiles) {
    for (let rank = 1; rank <= 8; rank++) {
      const code = `${rank}f`;
      deck.push({
        id: `t_${seq++}_${code}`,
        code,
        suit: 'flower',
        rank,
      });
    }
  }

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

export function getDoraFromIndicator(indicatorCode: string): string {
  const idx = tileCodeToIndex(indicatorCode);
  if (idx < 0) return '';
  if (idx < 27) {
    const suitBase = Math.floor(idx / 9) * 9;
    const rankOffset = idx % 9;
    return TILE_CODES[suitBase + ((rankOffset + 1) % 9)];
  }
  if (idx <= 30) {
    // Winds: 27..30
    return TILE_CODES[27 + ((idx - 27 + 1) % 4)];
  }
  // Dragons: 31..33
  return TILE_CODES[31 + ((idx - 31 + 1) % 3)];
}

interface ConcealedMeld {
  type: 'shuntsu' | 'koutsu';
  index: number; // lowest tile index for shuntsu, tile index for koutsu
}

interface HandDecomposition {
  pairIndex: number;
  concealedMelds: ConcealedMeld[];
}

function findMeldsRecursive(
  counts: number[],
  neededMelds: number,
  startIdx: number,
  current: ConcealedMeld[],
  results: HandDecomposition[],
  pairIndex: number
): void {
  if (neededMelds === 0) {
    results.push({ pairIndex, concealedMelds: [...current] });
    return;
  }

  let i = startIdx;
  while (i < 34 && counts[i] === 0) i++;
  if (i >= 34) return;

  // Try koutsu (triplet)
  if (counts[i] >= 3) {
    counts[i] -= 3;
    current.push({ type: 'koutsu', index: i });
    findMeldsRecursive(counts, neededMelds - 1, i, current, results, pairIndex);
    current.pop();
    counts[i] += 3;
  }

  // Try shuntsu (sequence) - only for suits 0..26 and rank <= 7 (i % 9 <= 6)
  if (i < 27 && i % 9 <= 6 && counts[i] >= 1 && counts[i + 1] >= 1 && counts[i + 2] >= 1) {
    counts[i]--;
    counts[i + 1]--;
    counts[i + 2]--;
    current.push({ type: 'shuntsu', index: i });
    findMeldsRecursive(counts, neededMelds - 1, i, current, results, pairIndex);
    current.pop();
    counts[i]++;
    counts[i + 1]++;
    counts[i + 2]++;
  }
}

export function decomposeStandardHand(counts: number[], openMeldCount: number): HandDecomposition[] {
  const neededMelds = 4 - openMeldCount;
  const total = counts.reduce((acc, n) => acc + n, 0);
  if (total !== neededMelds * 3 + 2) return [];

  const results: HandDecomposition[] = [];
  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      findMeldsRecursive(counts, neededMelds, 0, [], results, i);
      counts[i] += 2;
    }
  }
  return results;
}

export function isChiitoitsu(counts: number[], openMeldCount: number): boolean {
  if (openMeldCount > 0) return false;
  let pairs = 0;
  for (let i = 0; i < 34; i++) {
    if (counts[i] === 2) pairs++;
    else if (counts[i] !== 0) return false;
  }
  return pairs === 7;
}

export function isKokushiMusou(counts: number[], openMeldCount: number): { valid: boolean; thirteenWait: boolean } {
  if (openMeldCount > 0) return { valid: false, thirteenWait: false };
  let total = 0;
  let pairCount = 0;
  for (let i = 0; i < 34; i++) {
    total += counts[i];
    if (TERMINAL_OR_HONOR_INDICES.has(i)) {
      if (counts[i] === 0) return { valid: false, thirteenWait: false };
      if (counts[i] === 2) pairCount++;
    } else if (counts[i] > 0) {
      return { valid: false, thirteenWait: false };
    }
  }
  return { valid: total === 14 && pairCount === 1, thirteenWait: false };
}

export function toCounts(tiles: Tile[]): number[] {
  const counts = new Array<number>(34).fill(0);
  for (const t of tiles) {
    const idx = tileCodeToIndex(t.code);
    if (idx >= 0) counts[idx]++;
  }
  return counts;
}

export function canCompleteShape(hand: Tile[], openMelds: Meld[], extraTileCode: string): boolean {
  const counts = toCounts(hand);
  const extraIdx = tileCodeToIndex(extraTileCode);
  if (extraIdx < 0 || counts[extraIdx] >= 4) return false;
  counts[extraIdx]++;

  const openCount = openMelds.length;
  if (isChiitoitsu(counts, openCount)) return true;
  if (isKokushiMusou(counts, openCount).valid) return true;
  return decomposeStandardHand(counts, openCount).length > 0;
}

export function getWinningWaits(hand: Tile[], openMelds: Meld[]): string[] {
  const counts = toCounts(hand);
  for (const m of openMelds) {
    for (const t of m.tiles) {
      const idx = tileCodeToIndex(t.code);
      if (idx >= 0) counts[idx]++;
    }
  }

  const handCounts = toCounts(hand);
  const waits: string[] = [];
  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 4) continue;
    const testHandCounts = [...handCounts];
    testHandCounts[i]++;
    const openCount = openMelds.length;
    if (
      isChiitoitsu(testHandCounts, openCount) ||
      isKokushiMusou(testHandCounts, openCount).valid ||
      decomposeStandardHand(testHandCounts, openCount).length > 0
    ) {
      waits.push(TILE_CODES[i]);
    }
  }
  return waits;
}

export function getRiichiDiscardCodes(hand: Tile[], melds: Meld[]): string[] {
  // Riichi is only allowed when hand is closed (only ankan allowed)
  const hasOpenMeld = melds.some((m) => m.type !== 'ankan');
  if (hasOpenMeld) return [];

  const uniqueCodes = Array.from(new Set(hand.map((t) => t.code)));
  const validDiscards: string[] = [];
  for (const code of uniqueCodes) {
    const idx = hand.findIndex((t) => t.code === code);
    if (idx < 0) continue;
    const remaining = hand.filter((_, i) => i !== idx);
    if (getWinningWaits(remaining, melds).length > 0) {
      validDiscards.push(code);
    }
  }
  return validDiscards;
}

export interface WinEvalContext {
  concealedHand: Tile[]; // 14 - 3*melds tiles (includes winningTile)
  melds: Meld[];
  winningTile: Tile;
  winType: 'tsumo' | 'ron';
  seatWind: WindIndex;
  roundWind: WindIndex;
  isRiichi: boolean;
  isDoubleRiichi: boolean;
  isIppatsu: boolean;
  isHaiteiOrHoutei: boolean;
  isRinshan: boolean;
  isChankan: boolean;
  isTenhou: boolean;
  isChiihou: boolean;
  doraIndicators: Tile[];
  uradoraIndicators: Tile[];
  bonusTiles: Tile[];
  honba: number;
  riichiSticks: number;
  seatIndex: number;
  dealerSeat: number;
  loserSeat?: number; // for Ron
  kuitan: boolean;
}

function ceil100(n: number): number {
  return Math.ceil(n / 100) * 100;
}

function getAllTilesInHand(concealedHand: Tile[], melds: Meld[]): Tile[] {
  const all = [...concealedHand];
  for (const m of melds) {
    all.push(...m.tiles);
  }
  return all;
}

function getMeldBaseIndex(m: Meld): number {
  const sorted = sortTiles(m.tiles);
  return tileCodeToIndex(sorted[0].code);
}

function isWindIndex(idx: number, wind: WindIndex): boolean {
  return idx === 27 + wind;
}

function isYakuhaiIndex(idx: number, seatWind: WindIndex, roundWind: WindIndex): number {
  if (idx >= 31 && idx <= 33) return 1; // Dragons
  let count = 0;
  if (isWindIndex(idx, seatWind)) count++;
  if (isWindIndex(idx, roundWind)) count++;
  return count;
}

function calculatePayments(
  basePoints: number,
  winType: 'tsumo' | 'ron',
  seatIndex: number,
  dealerSeat: number,
  loserSeat: number | undefined,
  honba: number,
  riichiSticks: number
): { totalPoints: number; payments: { fromSeat: number; amount: number }[] } {
  const isDealer = seatIndex === dealerSeat;
  const payments: { fromSeat: number; amount: number }[] = [];

  if (winType === 'ron') {
    const raw = isDealer ? ceil100(basePoints * 6) : ceil100(basePoints * 4);
    const totalFromLoser = raw + honba * 300;
    const target = loserSeat ?? (seatIndex + 1) % 4;
    payments.push({ fromSeat: target, amount: totalFromLoser });
    return { totalPoints: totalFromLoser + riichiSticks * 1000, payments };
  }

  // Tsumo
  let totalFromPlayers = 0;
  for (let s = 0; s < 4; s++) {
    if (s === seatIndex) continue;
    let amt = 0;
    if (isDealer) {
      amt = ceil100(basePoints * 2) + honba * 100;
    } else {
      amt = (s === dealerSeat ? ceil100(basePoints * 2) : ceil100(basePoints)) + honba * 100;
    }
    payments.push({ fromSeat: s, amount: amt });
    totalFromPlayers += amt;
  }

  return { totalPoints: totalFromPlayers + riichiSticks * 1000, payments };
}

function getLimitInfo(han: number, fu: number, isYakuman: boolean, yakumanCount: number): { basePoints: number; label: string } {
  if (isYakuman) {
    return {
      basePoints: 8000 * yakumanCount,
      label: yakumanCount > 1 ? `${yakumanCount}x Yakuman` : 'Yakuman',
    };
  }
  if (han >= 13) return { basePoints: 8000, label: 'Kazoe Yakuman' };
  if (han >= 11) return { basePoints: 6000, label: 'Sanbaiman' };
  if (han >= 8) return { basePoints: 4000, label: 'Baiman' };
  if (han >= 6) return { basePoints: 3000, label: 'Haneman' };
  if (han === 5 || (han === 4 && fu >= 40) || (han === 3 && fu >= 70)) {
    return { basePoints: 2000, label: 'Mangan' };
  }
  const raw = fu * Math.pow(2, han + 2);
  return { basePoints: Math.min(2000, raw), label: '' };
}

function countDora(allTiles: Tile[], indicators: Tile[]): number {
  const doraCodes = indicators.map((ind) => getDoraFromIndicator(ind.code));
  let count = 0;
  for (const t of allTiles) {
    for (const dc of doraCodes) {
      if (t.code === dc) count++;
    }
  }
  return count;
}

export function evaluateWinningHand(ctx: WinEvalContext): HandScoreResult {
  const invalidResult: HandScoreResult = {
    valid: false,
    isYakuman: false,
    yakumanCount: 0,
    han: 0,
    fu: 0,
    yaku: [],
    doraCount: 0,
    akadoraCount: 0,
    uradoraCount: 0,
    bonusCount: 0,
    basePoints: 0,
    totalPoints: 0,
    limitLabel: '',
    payments: [],
  };

  const isClosed = ctx.melds.every((m) => m.type === 'ankan');
  const openCount = ctx.melds.length;
  const concealedCounts = toCounts(ctx.concealedHand);
  const allTiles = getAllTilesInHand(ctx.concealedHand, ctx.melds);
  const allCounts = toCounts(allTiles);
  const winningIdx = tileCodeToIndex(ctx.winningTile.code);

  const doraCount = countDora(allTiles, ctx.doraIndicators);
  const akadoraCount = allTiles.filter((t) => t.isRed).length;
  const uradoraCount = ctx.isRiichi ? countDora(allTiles, ctx.uradoraIndicators) : 0;
  const bonusCount = ctx.bonusTiles.length;

  const candidates: HandScoreResult[] = [];

  // 1. Check Kokushi Musou (Yakuman)
  const kokushi = isKokushiMusou(concealedCounts, openCount);
  if (kokushi.valid) {
    const yaku: YakuItem[] = [
      { id: 'kokushi', name: '13 Anak Yatim (Kokushi Musou)', japaneseName: '国士無双', han: 13, isYakuman: true },
    ];
    if (ctx.isTenhou) yaku.push({ id: 'tenhou', name: 'Berkah Langit (Tenhou)', japaneseName: '天和', han: 13, isYakuman: true });
    if (ctx.isChiihou) yaku.push({ id: 'chiihou', name: 'Berkah Bumi (Chiihou)', japaneseName: '地和', han: 13, isYakuman: true });
    const yakumanCount = yaku.length;
    const { basePoints, label } = getLimitInfo(13, 0, true, yakumanCount);
    const { totalPoints, payments } = calculatePayments(
      basePoints,
      ctx.winType,
      ctx.seatIndex,
      ctx.dealerSeat,
      ctx.loserSeat,
      ctx.honba,
      ctx.riichiSticks
    );
    return {
      valid: true,
      isYakuman: true,
      yakumanCount,
      han: 13 * yakumanCount,
      fu: 0,
      yaku,
      doraCount: 0,
      akadoraCount: 0,
      uradoraCount: 0,
      bonusCount,
      basePoints,
      totalPoints,
      limitLabel: label,
      payments,
    };
  }

  // 2. Check Chiitoitsu (7 Pairs)
  if (isChiitoitsu(concealedCounts, openCount)) {
    const yaku: YakuItem[] = [
      { id: 'chiitoitsu', name: 'Tujuh Pasang (Chiitoitsu)', japaneseName: '七対子', han: 2 },
    ];
    if (ctx.isDoubleRiichi) {
      yaku.push({ id: 'double_riichi', name: 'Double Riichi', japaneseName: '両立直', han: 2 });
    } else if (ctx.isRiichi) {
      yaku.push({ id: 'riichi', name: 'Riichi', japaneseName: '立直', han: 1 });
    }
    if (ctx.isIppatsu) yaku.push({ id: 'ippatsu', name: 'Ippatsu', japaneseName: '一発', han: 1 });
    if (ctx.winType === 'tsumo') yaku.push({ id: 'tsumo', name: 'Menzen Tsumo', japaneseName: '門前清自摸和', han: 1 });
    if (ctx.isHaiteiOrHoutei) {
      yaku.push(
        ctx.winType === 'tsumo'
          ? { id: 'haitei', name: 'Haitei Raoyue', japaneseName: '海底摸月', han: 1 }
          : { id: 'houtei', name: 'Houtei Raoyui', japaneseName: '河底撈魚', han: 1 }
      );
    }

    const allSimples = allCounts.every((c, idx) => c === 0 || !TERMINAL_OR_HONOR_INDICES.has(idx));
    if (allSimples) yaku.push({ id: 'tanyao', name: 'Semua Sederhana (Tanyao)', japaneseName: '断么九', han: 1 });

    const allTermHonors = allCounts.every((c, idx) => c === 0 || TERMINAL_OR_HONOR_INDICES.has(idx));
    const allHonors = allCounts.every((c, idx) => c === 0 || HONOR_INDICES.has(idx));

    const yakumanList: YakuItem[] = [];
    if (ctx.isTenhou) yakumanList.push({ id: 'tenhou', name: 'Berkah Langit (Tenhou)', japaneseName: '天和', han: 13, isYakuman: true });
    if (ctx.isChiihou) yakumanList.push({ id: 'chiihou', name: 'Berkah Bumi (Chiihou)', japaneseName: '地和', han: 13, isYakuman: true });
    if (allHonors) yakumanList.push({ id: 'tsuuiisou', name: 'Semua Honor (Tsuuiisou)', japaneseName: '字一色', han: 13, isYakuman: true });

    if (yakumanList.length > 0) {
      const { basePoints, label } = getLimitInfo(13, 25, true, yakumanList.length);
      const { totalPoints, payments } = calculatePayments(basePoints, ctx.winType, ctx.seatIndex, ctx.dealerSeat, ctx.loserSeat, ctx.honba, ctx.riichiSticks);
      candidates.push({
        valid: true,
        isYakuman: true,
        yakumanCount: yakumanList.length,
        han: 13 * yakumanList.length,
        fu: 25,
        yaku: yakumanList,
        doraCount: 0,
        akadoraCount: 0,
        uradoraCount: 0,
        bonusCount,
        basePoints,
        totalPoints,
        limitLabel: label,
        payments,
      });
    } else {
      if (allTermHonors) yaku.push({ id: 'honroutou', name: 'Terminal & Honor (Honroutou)', japaneseName: '混老頭', han: 2 });
      const suitsUsed = new Set<number>();
      let hasHonors = false;
      for (let i = 0; i < 34; i++) {
        if (allCounts[i] > 0) {
          if (i < 27) suitsUsed.add(Math.floor(i / 9));
          else hasHonors = true;
        }
      }
      if (suitsUsed.size === 1 && !hasHonors) yaku.push({ id: 'chinitsu', name: 'Satu Jenis Penuh (Chinitsu)', japaneseName: '清一色', han: 6 });
      else if (suitsUsed.size === 1 && hasHonors) yaku.push({ id: 'honitsu', name: 'Satu Jenis + Honor (Honitsu)', japaneseName: '混一色', han: 3 });

      const yakuHan = yaku.reduce((s, y) => s + y.han, 0);
      const totalHan = yakuHan + doraCount + akadoraCount + uradoraCount + bonusCount;
      const { basePoints, label } = getLimitInfo(totalHan, 25, false, 0);
      const { totalPoints, payments } = calculatePayments(basePoints, ctx.winType, ctx.seatIndex, ctx.dealerSeat, ctx.loserSeat, ctx.honba, ctx.riichiSticks);
      candidates.push({
        valid: true,
        isYakuman: false,
        yakumanCount: 0,
        han: totalHan,
        fu: 25,
        yaku,
        doraCount,
        akadoraCount,
        uradoraCount,
        bonusCount,
        basePoints,
        totalPoints,
        limitLabel: label,
        payments,
      });
    }
  }

  // 3. Standard Decompositions (4 Melds + 1 Pair)
  const decomps = decomposeStandardHand(concealedCounts, openCount);
  for (const decomp of decomps) {
    // Combine concealed melds + open melds
    // For Ron: if winning tile completes a concealed koutsu (and not also used in a sequence/pair), that koutsu is treated as open for Sanankou/Suuankou & Fu
    type FullMeld = {
      type: 'shuntsu' | 'koutsu' | 'kan';
      index: number;
      isOpen: boolean;
    };

    const fullMelds: FullMeld[] = [];
    for (const cm of decomp.concealedMelds) {
      fullMelds.push({ type: cm.type, index: cm.index, isOpen: false });
    }
    for (const om of ctx.melds) {
      const idx = getMeldBaseIndex(om);
      if (om.type === 'chi') fullMelds.push({ type: 'shuntsu', index: idx, isOpen: true });
      else if (om.type === 'pon') fullMelds.push({ type: 'koutsu', index: idx, isOpen: true });
      else if (om.type === 'ankan') fullMelds.push({ type: 'kan', index: idx, isOpen: false });
      else fullMelds.push({ type: 'kan', index: idx, isOpen: true });
    }

    // Determine best wait interpretation (important for Pinfu / Fu / Sanankou)
    // Check possible wait types for winningIdx
    const waitOptions: { waitType: 'ryanmen' | 'kanchan' | 'penchan' | 'tanki' | 'shanpon'; ronMeldIdx: number }[] = [];
    if (decomp.pairIndex === winningIdx) {
      waitOptions.push({ waitType: 'tanki', ronMeldIdx: -1 });
    }
    decomp.concealedMelds.forEach((cm, mIdx) => {
      if (cm.type === 'koutsu' && cm.index === winningIdx) {
        waitOptions.push({ waitType: 'shanpon', ronMeldIdx: mIdx });
      } else if (cm.type === 'shuntsu') {
        const rank = cm.index % 9; // 0..6 (1..7)
        if (winningIdx === cm.index + 1) {
          waitOptions.push({ waitType: 'kanchan', ronMeldIdx: mIdx });
        } else if (winningIdx === cm.index) {
          if (rank === 6) waitOptions.push({ waitType: 'penchan', ronMeldIdx: mIdx }); // 7-8-9 waiting on 7
          else waitOptions.push({ waitType: 'ryanmen', ronMeldIdx: mIdx });
        } else if (winningIdx === cm.index + 2) {
          if (rank === 0) waitOptions.push({ waitType: 'penchan', ronMeldIdx: mIdx }); // 1-2-3 waiting on 3
          else waitOptions.push({ waitType: 'ryanmen', ronMeldIdx: mIdx });
        }
      }
    });

    if (waitOptions.length === 0) continue;

    for (const wo of waitOptions) {
      const meldsForEval = fullMelds.map((fm, idx) => {
        if (
          ctx.winType === 'ron' &&
          idx === wo.ronMeldIdx &&
          fm.type === 'koutsu' &&
          !fm.isOpen
        ) {
          return { ...fm, isOpen: true };
        }
        return fm;
      });

      const concealedTriplets = meldsForEval.filter((m) => (m.type === 'koutsu' || m.type === 'kan') && !m.isOpen).length;
      const allTriplets = meldsForEval.every((m) => m.type === 'koutsu' || m.type === 'kan');
      const totalKans = meldsForEval.filter((m) => m.type === 'kan').length;

      // Check Yakuman
      const yakumanList: YakuItem[] = [];
      if (ctx.isTenhou) yakumanList.push({ id: 'tenhou', name: 'Berkah Langit (Tenhou)', japaneseName: '天和', han: 13, isYakuman: true });
      if (ctx.isChiihou) yakumanList.push({ id: 'chiihou', name: 'Berkah Bumi (Chiihou)', japaneseName: '地和', han: 13, isYakuman: true });
      if (concealedTriplets === 4) {
        yakumanList.push({ id: 'suuankou', name: 'Empat Triplet Tertutup (Suuankou)', japaneseName: '四暗刻', han: 13, isYakuman: true });
      }
      const dragonTriplets = meldsForEval.filter((m) => (m.type === 'koutsu' || m.type === 'kan') && m.index >= 31 && m.index <= 33).length;
      if (dragonTriplets === 3) {
        yakumanList.push({ id: 'daisangen', name: 'Tiga Naga Besar (Daisangen)', japaneseName: '大三元', han: 13, isYakuman: true });
      }
      const windTriplets = meldsForEval.filter((m) => (m.type === 'koutsu' || m.type === 'kan') && m.index >= 27 && m.index <= 30).length;
      const windPair = decomp.pairIndex >= 27 && decomp.pairIndex <= 30;
      if (windTriplets === 4) {
        yakumanList.push({ id: 'daisuushii', name: 'Empat Angin Besar (Daisuushii)', japaneseName: '大四喜', han: 26, isYakuman: true });
      } else if (windTriplets === 3 && windPair) {
        yakumanList.push({ id: 'shousuushii', name: 'Empat Angin Kecil (Shousuushii)', japaneseName: '小四喜', han: 13, isYakuman: true });
      }
      if (allCounts.every((c, idx) => c === 0 || HONOR_INDICES.has(idx))) {
        yakumanList.push({ id: 'tsuuiisou', name: 'Semua Honor (Tsuuiisou)', japaneseName: '字一色', han: 13, isYakuman: true });
      }
      if (allCounts.every((c, idx) => c === 0 || TERMINAL_INDICES.has(idx))) {
        yakumanList.push({ id: 'chinroutou', name: 'Semua Terminal (Chinroutou)', japaneseName: '清老頭', han: 13, isYakuman: true });
      }
      if (allCounts.every((c, idx) => c === 0 || GREEN_INDICES.has(idx))) {
        yakumanList.push({ id: 'ryuuiisou', name: 'Semua Hijau (Ryuuiisou)', japaneseName: '緑一色', han: 13, isYakuman: true });
      }
      // Chuuren Poutou
      if (isClosed) {
        for (let s = 0; s < 3; s++) {
          const base = s * 9;
          let sumSuit = 0;
          let ok = true;
          for (let r = 0; r < 9; r++) {
            sumSuit += allCounts[base + r];
            const minReq = r === 0 || r === 8 ? 3 : 1;
            if (allCounts[base + r] < minReq) ok = false;
          }
          if (ok && sumSuit === 14) {
            yakumanList.push({ id: 'chuuren', name: 'Sembilan Gerbang (Chuuren Poutou)', japaneseName: '九蓮宝燈', han: 13, isYakuman: true });
          }
        }
      }

      if (yakumanList.length > 0) {
        const yCount = yakumanList.reduce((acc, y) => acc + (y.id === 'daisuushii' ? 2 : 1), 0);
        const { basePoints, label } = getLimitInfo(13, 0, true, yCount);
        const { totalPoints, payments } = calculatePayments(
          basePoints,
          ctx.winType,
          ctx.seatIndex,
          ctx.dealerSeat,
          ctx.loserSeat,
          ctx.honba,
          ctx.riichiSticks
        );
        candidates.push({
          valid: true,
          isYakuman: true,
          yakumanCount: yCount,
          han: 13 * yCount,
          fu: 0,
          yaku: yakumanList,
          doraCount: 0,
          akadoraCount: 0,
          uradoraCount: 0,
          bonusCount,
          basePoints,
          totalPoints,
          limitLabel: label,
          payments,
        });
        continue;
      }

      // Standard Yaku Evaluation
      const yaku: YakuItem[] = [];

      if (ctx.isDoubleRiichi) {
        yaku.push({ id: 'double_riichi', name: 'Double Riichi', japaneseName: '両立直', han: 2 });
      } else if (ctx.isRiichi) {
        yaku.push({ id: 'riichi', name: 'Riichi', japaneseName: '立直', han: 1 });
      }
      if (ctx.isIppatsu) yaku.push({ id: 'ippatsu', name: 'Ippatsu', japaneseName: '一発', han: 1 });
      if (isClosed && ctx.winType === 'tsumo') {
        yaku.push({ id: 'tsumo', name: 'Menzen Tsumo', japaneseName: '門前清自摸和', han: 1 });
      }
      if (ctx.isRinshan) yaku.push({ id: 'rinshan', name: 'Rinshan Kaihou', japaneseName: '嶺上開花', han: 1 });
      if (ctx.isChankan) yaku.push({ id: 'chankan', name: 'Chankan', japaneseName: '槍槓', han: 1 });
      if (ctx.isHaiteiOrHoutei) {
        yaku.push(
          ctx.winType === 'tsumo'
            ? { id: 'haitei', name: 'Haitei Raoyue', japaneseName: '海底摸月', han: 1 }
            : { id: 'houtei', name: 'Houtei Raoyui', japaneseName: '河底撈魚', han: 1 }
        );
      }

      // Tanyao
      const isAllSimples = allCounts.every((c, idx) => c === 0 || !TERMINAL_OR_HONOR_INDICES.has(idx));
      if (isAllSimples && (isClosed || ctx.kuitan)) {
        yaku.push({ id: 'tanyao', name: 'Semua Sederhana (Tanyao)', japaneseName: '断么九', han: 1 });
      }

      // Pinfu
      const allSequences = meldsForEval.every((m) => m.type === 'shuntsu');
      const pairValue = isYakuhaiIndex(decomp.pairIndex, ctx.seatWind, ctx.roundWind);
      const isPinfu = isClosed && allSequences && pairValue === 0 && wo.waitType === 'ryanmen';
      if (isPinfu) {
        yaku.push({ id: 'pinfu', name: 'Pinfu', japaneseName: '平和', han: 1 });
      }

      // Iipeikou / Ryanpeikou (closed only)
      if (isClosed) {
        const shuntsuMap = new Map<number, number>();
        for (const m of meldsForEval) {
          if (m.type === 'shuntsu') {
            shuntsuMap.set(m.index, (shuntsuMap.get(m.index) ?? 0) + 1);
          }
        }
        let identicalPairs = 0;
        for (const count of shuntsuMap.values()) {
          identicalPairs += Math.floor(count / 2);
        }
        if (identicalPairs === 2) {
          yaku.push({ id: 'ryanpeikou', name: 'Dua Pasang Urutan Kembar (Ryanpeikou)', japaneseName: '二盃口', han: 3 });
        } else if (identicalPairs === 1) {
          yaku.push({ id: 'iipeikou', name: 'Urutan Kembar (Iipeikou)', japaneseName: '一盃口', han: 1 });
        }
      }

      // Yakuhai (Dragons & Seat/Round Wind)
      for (const m of meldsForEval) {
        if (m.type === 'koutsu' || m.type === 'kan') {
          if (m.index === 31) yaku.push({ id: 'haku', name: 'Naga Putih (Haku)', japaneseName: '白', han: 1 });
          if (m.index === 32) yaku.push({ id: 'hatsu', name: 'Naga Hijau (Hatsu)', japaneseName: '發', han: 1 });
          if (m.index === 33) yaku.push({ id: 'chun', name: 'Naga Merah (Chun)', japaneseName: '中', han: 1 });
          if (isWindIndex(m.index, ctx.seatWind)) {
            yaku.push({ id: 'seat_wind', name: 'Angin Kursi (Jikaze)', japaneseName: '自風', han: 1 });
          }
          if (isWindIndex(m.index, ctx.roundWind)) {
            yaku.push({ id: 'round_wind', name: 'Angin Ronde (Bakaze)', japaneseName: '場風', han: 1 });
          }
        }
      }

      // Shousangen (Little Three Dragons)
      if (dragonTriplets === 2 && decomp.pairIndex >= 31 && decomp.pairIndex <= 33) {
        yaku.push({ id: 'shousangen', name: 'Tiga Naga Kecil (Shousangen)', japaneseName: '小三元', han: 2 });
      }

      // Toitoi / Sanankou / Sankantsu
      if (allTriplets) yaku.push({ id: 'toitoi', name: 'Semua Triplet (Toitoi)', japaneseName: '対々和', han: 2 });
      if (concealedTriplets === 3) yaku.push({ id: 'sanankou', name: 'Tiga Triplet Tertutup (Sanankou)', japaneseName: '三暗刻', han: 2 });
      if (totalKans === 3) yaku.push({ id: 'sankantsu', name: 'Tiga Quad (Sankantsu)', japaneseName: '三槓子', han: 2 });

      // Sanshoku Doujun (3-suit same sequence)
      const seqByRank = new Map<number, Set<number>>();
      for (const m of meldsForEval) {
        if (m.type === 'shuntsu') {
          const suit = Math.floor(m.index / 9);
          const rank = m.index % 9;
          if (!seqByRank.has(rank)) seqByRank.set(rank, new Set());
          seqByRank.get(rank)!.add(suit);
        }
      }
      for (const suits of seqByRank.values()) {
        if (suits.size === 3) {
          yaku.push({
            id: 'sanshoku_doujun',
            name: 'Tiga Urutan Sama (Sanshoku Doujun)',
            japaneseName: '三色同順',
            han: isClosed ? 2 : 1,
          });
          break;
        }
      }

      // Sanshoku Doukou (3-suit same triplet)
      const tripByRank = new Map<number, Set<number>>();
      for (const m of meldsForEval) {
        if ((m.type === 'koutsu' || m.type === 'kan') && m.index < 27) {
          const suit = Math.floor(m.index / 9);
          const rank = m.index % 9;
          if (!tripByRank.has(rank)) tripByRank.set(rank, new Set());
          tripByRank.get(rank)!.add(suit);
        }
      }
      for (const suits of tripByRank.values()) {
        if (suits.size === 3) {
          yaku.push({ id: 'sanshoku_doukou', name: 'Tiga Triplet Sama (Sanshoku Doukou)', japaneseName: '三色同刻', han: 2 });
          break;
        }
      }

      // Ittsuu (Pure Straight 123+456+789)
      for (let s = 0; s < 3; s++) {
        const has123 = meldsForEval.some((m) => m.type === 'shuntsu' && m.index === s * 9);
        const has456 = meldsForEval.some((m) => m.type === 'shuntsu' && m.index === s * 9 + 3);
        const has789 = meldsForEval.some((m) => m.type === 'shuntsu' && m.index === s * 9 + 6);
        if (has123 && has456 && has789) {
          yaku.push({
            id: 'ittsuu',
            name: 'Lurus Murni 1-9 (Ittsuu)',
            japaneseName: '一気通貫',
            han: isClosed ? 2 : 1,
          });
          break;
        }
      }

      // Honroutou / Chanta / Junchan
      const allTermHonor = allCounts.every((c, idx) => c === 0 || TERMINAL_OR_HONOR_INDICES.has(idx));
      if (allTermHonor) {
        yaku.push({ id: 'honroutou', name: 'Terminal & Honor (Honroutou)', japaneseName: '混老頭', han: 2 });
      } else {
        const meldHasTerminal = (m: FullMeld) => {
          if (m.type === 'shuntsu') return m.index % 9 === 0 || m.index % 9 === 6;
          return TERMINAL_INDICES.has(m.index);
        };
        const meldHasTermOrHonor = (m: FullMeld) => {
          if (m.type === 'shuntsu') return m.index % 9 === 0 || m.index % 9 === 6;
          return TERMINAL_OR_HONOR_INDICES.has(m.index);
        };
        const hasSequence = meldsForEval.some((m) => m.type === 'shuntsu');
        if (hasSequence && TERMINAL_INDICES.has(decomp.pairIndex) && meldsForEval.every(meldHasTerminal)) {
          yaku.push({
            id: 'junchan',
            name: 'Semua Set Berujung Terminal (Junchan)',
            japaneseName: '純全帯么九',
            han: isClosed ? 3 : 2,
          });
        } else if (hasSequence && TERMINAL_OR_HONOR_INDICES.has(decomp.pairIndex) && meldsForEval.every(meldHasTermOrHonor)) {
          yaku.push({
            id: 'chanta',
            name: 'Semua Set Berujung (Chanta)',
            japaneseName: '混全帯么九',
            han: isClosed ? 2 : 1,
          });
        }
      }

      // Honitsu / Chinitsu
      const suitsUsed = new Set<number>();
      let hasHonors = false;
      for (let i = 0; i < 34; i++) {
        if (allCounts[i] > 0) {
          if (i < 27) suitsUsed.add(Math.floor(i / 9));
          else hasHonors = true;
        }
      }
      if (suitsUsed.size === 1 && !hasHonors) {
        yaku.push({
          id: 'chinitsu',
          name: 'Satu Jenis Penuh (Chinitsu)',
          japaneseName: '清一色',
          han: isClosed ? 6 : 5,
        });
      } else if (suitsUsed.size === 1 && hasHonors) {
        yaku.push({
          id: 'honitsu',
          name: 'Satu Jenis + Honor (Honitsu)',
          japaneseName: '混一色',
          han: isClosed ? 3 : 2,
        });
      }

      if (yaku.length === 0) continue; // No Yaku = invalid win!

      // Fu Calculation
      let fu = 20;
      if (isPinfu) {
        fu = ctx.winType === 'tsumo' ? 20 : 30;
      } else {
        if (isClosed && ctx.winType === 'ron') fu += 10;
        if (ctx.winType === 'tsumo') fu += 2;

        // Melds Fu
        for (const m of meldsForEval) {
          if (m.type === 'shuntsu') continue;
          const isTermHonor = TERMINAL_OR_HONOR_INDICES.has(m.index);
          let mFu = 2;
          if (m.type === 'koutsu') {
            mFu = m.isOpen ? 2 : 4;
          } else {
            mFu = m.isOpen ? 8 : 16;
          }
          if (isTermHonor) mFu *= 2;
          fu += mFu;
        }

        // Pair Fu
        fu += isYakuhaiIndex(decomp.pairIndex, ctx.seatWind, ctx.roundWind) * 2;

        // Wait Fu
        if (wo.waitType === 'kanchan' || wo.waitType === 'penchan' || wo.waitType === 'tanki') {
          fu += 2;
        }

        if (!isClosed && fu === 20) fu = 30;
        fu = Math.ceil(fu / 10) * 10;
      }

      const yakuHan = yaku.reduce((s, y) => s + y.han, 0);
      const totalHan = yakuHan + doraCount + akadoraCount + uradoraCount + bonusCount;
      const { basePoints, label } = getLimitInfo(totalHan, fu, false, 0);
      const { totalPoints, payments } = calculatePayments(
        basePoints,
        ctx.winType,
        ctx.seatIndex,
        ctx.dealerSeat,
        ctx.loserSeat,
        ctx.honba,
        ctx.riichiSticks
      );

      candidates.push({
        valid: true,
        isYakuman: false,
        yakumanCount: 0,
        han: totalHan,
        fu,
        yaku,
        doraCount,
        akadoraCount,
        uradoraCount,
        bonusCount,
        basePoints,
        totalPoints,
        limitLabel: label,
        payments,
      });
    }
  }

  if (candidates.length === 0) return invalidResult;

  candidates.sort((a, b) => {
    if (b.basePoints !== a.basePoints) return b.basePoints - a.basePoints;
    if (b.han !== a.han) return b.han - a.han;
    return b.fu - a.fu;
  });

  return candidates[0];
}

export function getChiCombinations(hand: Tile[], discarded: Tile): Tile[][] {
  const idx = tileCodeToIndex(discarded.code);
  if (idx < 0 || idx >= 27) return [];
  const rank = idx % 9; // 0..8
  const suitBase = Math.floor(idx / 9) * 9;
  const combos: Tile[][] = [];

  const findTileByIdx = (targetIdx: number) => hand.find((t) => tileCodeToIndex(t.code) === targetIdx);

  // [rank-2, rank-1, rank]
  if (rank >= 2) {
    const t1 = findTileByIdx(suitBase + rank - 2);
    const t2 = findTileByIdx(suitBase + rank - 1);
    if (t1 && t2) combos.push([t1, t2]);
  }
  // [rank-1, rank, rank+1]
  if (rank >= 1 && rank <= 7) {
    const t1 = findTileByIdx(suitBase + rank - 1);
    const t2 = findTileByIdx(suitBase + rank + 1);
    if (t1 && t2) combos.push([t1, t2]);
  }
  // [rank, rank+1, rank+2]
  if (rank <= 6) {
    const t1 = findTileByIdx(suitBase + rank + 1);
    const t2 = findTileByIdx(suitBase + rank + 2);
    if (t1 && t2) combos.push([t1, t2]);
  }

  return combos;
}

export function getRankTierFromElo(elo: number): string {
  if (elo < 1050) return 'Pemula';
  if (elo < 1200) return 'Kyu 3';
  if (elo < 1350) return 'Kyu 2';
  if (elo < 1500) return 'Kyu 1';
  if (elo < 1700) return 'Dan 1';
  if (elo < 1900) return 'Dan 2';
  if (elo < 2100) return 'Dan 3';
  if (elo < 2350) return 'Dan 4';
  if (elo < 2600) return 'Master';
  return 'Tenhou';
}

export const WIND_LABELS_ID = ['Timur', 'Selatan', 'Barat', 'Utara'] as const;
export const WIND_KANJI = ['東', '南', '西', '北'] as const;
