import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  LogOut,
  MessageSquare,
  Monitor,
  Send,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CallOption,
  ClientGameState,
  ClientPlayerView,
  Meld,
  Tile,
} from '../shared/mahjongTypes.ts';
import { getDoraFromIndicator, WIND_KANJI, WIND_LABELS_ID } from '../shared/riichiEvaluator.ts';
import { MahjongTile, getTileLabelId } from './MahjongTile.tsx';
import {
  isSoundEnabled,
  playCallChime,
  playRiichiChime,
  playTileClick,
  playWinFanfare,
  setSoundEnabled,
} from '../utils/soundFx.ts';

interface MahjongTableProps {
  game: ClientGameState;
  onDiscard: (tileId: string, declareRiichi?: boolean) => void;
  onSelfAction: (action: 'tsumo' | 'ankan' | 'kakan' | 'kyuushu', tileCode?: string) => void;
  onCall: (action: 'ron' | 'pon' | 'kan' | 'chi' | 'pass', chiTileIds?: string[]) => void;
  onReadyNext: () => void;
  onSendChat: (text: string) => void;
  onLeaveMatch: () => void;
}

function makeCodeTile(code: string): Tile {
  const rank = parseInt(code[0], 10);
  const s = code[1];
  const suit =
    s === 'm'
      ? 'man'
      : s === 'p'
      ? 'pin'
      : s === 's'
      ? 'sou'
      : s === 'f'
      ? 'flower'
      : rank <= 4
      ? 'wind'
      : 'dragon';
  return { id: `preview_${code}`, code, suit, rank };
}

const MeldStrip: React.FC<{ meld: Meld; size?: 'xs' | 'sm' }> = ({ meld, size = 'sm' }) => {
  return (
    <div className="inline-flex items-end gap-0.5 bg-black/25 px-1.5 py-1 rounded border border-white/10">
      {meld.tiles.map((t, idx) => {
        const isFaceDownAnkan = meld.type === 'ankan' && (idx === 0 || idx === 3);
        const isCalledRotated = meld.type !== 'ankan' && meld.calledTileId === t.id;
        return (
          <MahjongTile
            key={t.id}
            tile={t}
            faceDown={isFaceDownAnkan}
            rotated={isCalledRotated}
            size={size}
          />
        );
      })}
    </div>
  );
};

const RiverDiscards: React.FC<{
  player: ClientPlayerView;
  lastDiscardTileId?: string;
  compact?: boolean;
}> = ({ player, lastDiscardTileId, compact = false }) => {
  const visible = player.discards.filter((d) => !d.wasCalled);
  return (
    <div className={`grid grid-cols-6 gap-0.5 ${compact ? 'max-w-[168px]' : 'max-w-[216px]'}`}>
      {visible.map((entry) => (
        <MahjongTile
          key={entry.tile.id}
          tile={entry.tile}
          size={compact ? 'xs' : 'sm'}
          rotated={entry.isRiichi}
          highlighted={entry.tile.id === lastDiscardTileId}
          dimmed={entry.isTsumogiri && entry.tile.id !== lastDiscardTileId}
        />
      ))}
    </div>
  );
};

export const MahjongTable: React.FC<MahjongTableProps> = ({
  game,
  onDiscard,
  onSelfAction,
  onCall,
  onReadyNext,
  onSendChat,
  onLeaveMatch,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [riichiMode, setRiichiMode] = useState(false);
  const [chiPicker, setChiPicker] = useState<CallOption | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [controllerMode, setControllerMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false
  );

  const isHub = game.isHubDisplay;
  const mySeat = game.mySeat;
  const bottomPlayer = game.players[mySeat];
  const rightPlayer = game.players[(mySeat + 1) % 4];
  const topPlayer = game.players[(mySeat + 2) % 4];
  const leftPlayer = game.players[(mySeat + 3) % 4];

  const isMyTurn = !isHub && game.phase === 'playing' && game.currentTurnSeat === mySeat;

  // Countdown timer
  useEffect(() => {
    const update = () => {
      const rem = Math.max(0, Math.ceil((game.turnDeadline - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = setInterval(update, 400);
    return () => clearInterval(id);
  }, [game.turnDeadline]);

  useEffect(() => {
    setSelectedTileId(null);
    setRiichiMode(false);
    setChiPicker(null);
  }, [game.currentTurnSeat, game.phase, game.liveWallRemaining]);

  useEffect(() => {
    if (game.pendingCalls.length > 0) {
      playCallChime();
    }
  }, [game.pendingCalls.length]);

  useEffect(() => {
    if (game.roundSummary?.type === 'win') {
      playWinFanfare();
    }
  }, [game.roundSummary]);

  const activeDoraCodes = useMemo(
    () => game.doraIndicators.map((ind) => getDoraFromIndicator(ind.code)),
    [game.doraIndicators]
  );

  const selectedTileObj = useMemo(() => {
    if (!selectedTileId || isHub) return null;
    if (bottomPlayer.drawnTile?.id === selectedTileId) return bottomPlayer.drawnTile;
    return bottomPlayer.hand.find((t) => t.id === selectedTileId) ?? null;
  }, [selectedTileId, isHub, bottomPlayer.drawnTile, bottomPlayer.hand]);

  const confirmDiscardSelected = () => {
    if (!isMyTurn || !selectedTileObj) return;
    if (bottomPlayer.isRiichi && bottomPlayer.drawnTile && selectedTileObj.id !== bottomPlayer.drawnTile.id) {
      return;
    }
    if (riichiMode) {
      if (!game.selfActions?.riichiDiscardCodes.includes(selectedTileObj.code)) return;
      playRiichiChime();
      onDiscard(selectedTileObj.id, true);
      setRiichiMode(false);
      setSelectedTileId(null);
      return;
    }
    playTileClick();
    onDiscard(selectedTileObj.id, false);
    setSelectedTileId(null);
  };

  const handleTileClick = (tile: Tile) => {
    if (!isMyTurn) return;

    if (bottomPlayer.isRiichi && bottomPlayer.drawnTile && tile.id !== bottomPlayer.drawnTile.id) {
      return;
    }

    if (riichiMode) {
      const allowed = game.selfActions?.riichiDiscardCodes.includes(tile.code);
      if (!allowed) return;
      playRiichiChime();
      onDiscard(tile.id, true);
      setRiichiMode(false);
      setSelectedTileId(null);
      return;
    }

    // In mobile controller mode: tap once selects, tap again OR tap big bottom button discards
    if (selectedTileId === tile.id) {
      playTileClick();
      onDiscard(tile.id, false);
      setSelectedTileId(null);
    } else {
      setSelectedTileId(tile.id);
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(game.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText);
    setChatText('');
  };

  const renderSeatPlate = (p: ClientPlayerView, isMeLabel = false) => {
    const isActiveTurn = game.phase === 'playing' && game.currentTurnSeat === p.seatIndex;
    return (
      <div
        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-xs transition-colors ${
          isActiveTurn
            ? 'bg-[#D4A853]/20 border-[#D4A853]/75 text-[#FAF6EE]'
            : 'bg-black/45 border-white/10 text-[#E5E0D5]'
        }`}
      >
        <span className="w-6 h-6 rounded flex items-center justify-center bg-[#18221D] border border-[#D4A853]/40 font-display font-bold text-[#D4A853]">
          {WIND_KANJI[p.seatWind]}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold truncate max-w-[110px]">
              {isMeLabel ? `${p.name} (Anda)` : p.name}
            </span>
            {p.seatIndex === game.dealerSeat && (
              <span className="text-[10px] text-[#D4A853] font-medium">Bandar</span>
            )}
            {p.isRiichi && (
              <span className="text-[10px] text-[#E85D4A] font-semibold">Riichi</span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#B8B2A6] font-mono tabular-nums">
            <span>{p.score.toLocaleString('id-ID')}</span>
            <span aria-hidden="true">·</span>
            <span>{p.rankTier}</span>
          </div>
        </div>
      </div>
    );
  };

  const renderRoundResultModal = () => {
    if ((game.phase !== 'round_end' && game.phase !== 'match_end') || !game.roundSummary) {
      return null;
    }
    const rs = game.roundSummary;
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-2xl bg-[#141B18] border border-[#D4A853]/35 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 my-auto">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs text-[#D4A853] font-medium">
                {rs.matchEnded ? 'Pertandingan Selesai' : 'Hasil Ronde'}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FAF6EE] mt-0.5">
                {rs.type === 'win'
                  ? rs.winners.map((w) => `${w.playerName} Menang (${w.winType.toUpperCase()})`).join(' · ')
                  : rs.reason ?? 'Ronde Berakhir Seri'}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B8B2A6]">Dora:</span>
              {rs.doraIndicators.map((t) => (
                <MahjongTile key={t.id} tile={t} size="xs" />
              ))}
              {rs.uradoraIndicators.length > 0 && (
                <>
                  <span className="text-xs text-[#B8B2A6] ml-2">Uradora:</span>
                  {rs.uradoraIndicators.map((t) => (
                    <MahjongTile key={t.id} tile={t} size="xs" />
                  ))}
                </>
              )}
            </div>
          </div>

          {rs.winners.map((w) => (
            <div key={w.seatIndex} className="space-y-3 bg-black/30 rounded-xl p-4 border border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 flex-wrap">
                  {w.hand.map((t) => (
                    <MahjongTile key={t.id} tile={t} size="sm" />
                  ))}
                  <span className="mx-1.5 text-xs text-[#D4A853]">+</span>
                  <MahjongTile tile={w.winningTile} size="sm" highlighted />
                </div>
                {w.melds.map((m, idx) => (
                  <MeldStrip key={idx} meld={m} size="xs" />
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                {w.scoreResult.yaku.map((y, idx) => (
                  <div key={`${y.id}_${idx}`} className="flex items-center justify-between text-[#E5E0D5]">
                    <span>
                      {y.name} <span className="text-[#8E887C]">({y.japaneseName})</span>
                    </span>
                    <span className="font-mono text-[#D4A853] font-semibold">
                      {y.isYakuman ? 'Yakuman' : `${y.han} Han`}
                    </span>
                  </div>
                ))}
                {w.scoreResult.doraCount > 0 && (
                  <div className="flex items-center justify-between text-[#E5E0D5]">
                    <span>Dora</span>
                    <span className="font-mono text-[#D4A853]">{w.scoreResult.doraCount} Han</span>
                  </div>
                )}
                {w.scoreResult.akadoraCount > 0 && (
                  <div className="flex items-center justify-between text-[#E5E0D5]">
                    <span>Akadora (5 Merah)</span>
                    <span className="font-mono text-[#D4A853]">{w.scoreResult.akadoraCount} Han</span>
                  </div>
                )}
                {w.scoreResult.uradoraCount > 0 && (
                  <div className="flex items-center justify-between text-[#E5E0D5]">
                    <span>Uradora</span>
                    <span className="font-mono text-[#D4A853]">{w.scoreResult.uradoraCount} Han</span>
                  </div>
                )}
                {w.scoreResult.bonusCount > 0 && (
                  <div className="flex items-center justify-between text-[#E5E0D5]">
                    <span>Ubin Bonus Bunga/Musim</span>
                    <span className="font-mono text-[#D4A853]">{w.scoreResult.bonusCount} Han</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-sm font-semibold text-[#FAF6EE]">
                  {w.scoreResult.isYakuman
                    ? w.scoreResult.limitLabel
                    : `${w.scoreResult.han} Han · ${w.scoreResult.fu} Fu${
                        w.scoreResult.limitLabel ? ` · ${w.scoreResult.limitLabel}` : ''
                      }`}
                </span>
                <span className="font-mono text-lg font-bold text-[#10B981]">
                  +{w.scoreResult.totalPoints.toLocaleString('id-ID')} pts
                </span>
              </div>
            </div>
          ))}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {game.players.map((p) => {
              const delta = rs.scoreDeltas[p.seatIndex] ?? 0;
              const after = rs.scoresAfter[p.seatIndex] ?? p.score;
              return (
                <div
                  key={p.seatIndex}
                  className="bg-white/5 rounded-lg p-3 border border-white/10 text-xs"
                >
                  <div className="font-semibold text-[#FAF6EE] truncate">{p.name}</div>
                  <div className="font-mono tabular-nums text-sm mt-1 text-[#E5E0D5]">
                    {after.toLocaleString('id-ID')}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs mt-0.5 ${
                      delta > 0 ? 'text-[#10B981]' : delta < 0 ? 'text-[#E85D4A]' : 'text-[#8E887C]'
                    }`}
                  >
                    {delta > 0 ? `+${delta.toLocaleString('id-ID')}` : delta.toLocaleString('id-ID')}
                  </div>
                </div>
              );
            })}
          </div>

          {rs.matchEnded && rs.finalStandings && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4A853]">
                <Sparkles className="w-4 h-4" />
                <span>Klasemen Akhir & Perubahan Ranking</span>
              </div>
              <div className="space-y-1.5">
                {rs.finalStandings.map((st) => (
                  <div
                    key={st.seatIndex}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-[#D4A853]">#{st.placement}</span>
                      <span className="font-semibold text-[#FAF6EE]">{st.name}</span>
                      <span className="text-[#8E887C]">{st.newTier}</span>
                    </div>
                    <div className="flex items-center gap-4 font-mono tabular-nums">
                      <span className="text-[#E5E0D5]">{st.score.toLocaleString('id-ID')} pts</span>
                      {!st.isBot && (
                        <span className={st.eloDelta >= 0 ? 'text-[#10B981]' : 'text-[#E85D4A]'}>
                          {st.eloDelta >= 0 ? `+${st.eloDelta}` : st.eloDelta} Elo ({st.newElo})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            {rs.matchEnded ? (
              <button
                type="button"
                onClick={onLeaveMatch}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-sm font-semibold cursor-pointer"
              >
                Kembali ke Lobby
              </button>
            ) : (
              <button
                type="button"
                disabled={!isHub && bottomPlayer.readyNextRound}
                onClick={onReadyNext}
                className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  !isHub && bottomPlayer.readyNextRound
                    ? 'bg-white/10 text-[#B8B2A6] cursor-default'
                    : 'bg-[#D4A853] hover:bg-[#E1B765] text-[#111714]'
                }`}
              >
                {!isHub && bottomPlayer.readyNextRound
                  ? 'Menunggu Pemain Lain...'
                  : 'Lanjut Ronde Berikutnya'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // =========================================================================
  // MOBILE CONTROLLER MODE (Ergonomic 1-Handed Thumb-Zone View for Phones!)
  // =========================================================================
  if (!isHub && controllerMode) {
    const activeTurnPlayer = game.players[game.currentTurnSeat];
    return (
      <div className="min-h-[calc(100vh-56px)] bg-[#0B120E] flex flex-col justify-between select-none">
        {/* Top Compact Status Strip */}
        <div className="px-3 pt-2.5 pb-2 border-b border-white/10 bg-[#101814] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-bold text-[#D4A853] shrink-0">
              {WIND_KANJI[game.roundWind]}{game.roundNumber}
            </span>
            <span className="text-[#B8B2A6] font-mono tabular-nums shrink-0">
              Sisa {game.liveWallRemaining}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              {game.doraIndicators.map((d) => (
                <MahjongTile key={d.id} tile={d} size="xs" />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`font-mono tabular-nums font-bold px-2 py-1 rounded bg-black/40 ${
                secondsLeft <= 5 ? 'text-[#E85D4A]' : 'text-[#D4A853]'
              }`}
            >
              {secondsLeft}s
            </span>
            <button
              type="button"
              onClick={() => setControllerMode(false)}
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-[11px] font-medium text-[#FAF6EE] cursor-pointer"
              title="Lihat Meja Penuh"
            >
              <Monitor className="w-3.5 h-3.5" />
              Meja
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-white/10 text-[#E5E0D5] cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Middle Stretch Zone: 4-Seat Scores + Last Discard + My Melds + Waits */}
        <div className="flex-1 px-3 py-3 space-y-3 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            {game.players.map((p) => {
              const active = game.phase === 'playing' && game.currentTurnSeat === p.seatIndex;
              const isMe = p.seatIndex === mySeat;
              return (
                <div
                  key={p.seatIndex}
                  className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${
                    active
                      ? 'bg-[#D4A853]/20 border-[#D4A853]/70 text-[#FAF6EE]'
                      : isMe
                      ? 'bg-[#16221C] border-white/20 text-[#FAF6EE]'
                      : 'bg-[#121916] border-white/10 text-[#C7C2B6]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-display font-bold text-[#D4A853]">
                        {WIND_KANJI[p.seatWind]}
                      </span>
                      <span className="font-semibold truncate">
                        {isMe ? 'Anda' : p.name}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#8E887C]">
                      {p.seatIndex === game.dealerSeat ? 'Bandar' : WIND_LABELS_ID[p.seatWind]}
                      {p.isRiichi ? ' · Riichi' : ''}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold">
                    {p.score.toLocaleString('id-ID')}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Active Turn & Last Discard Box */}
          <div className="bg-[#121B16] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-3">
            <div className="text-xs space-y-1">
              <div className="text-[#8E887C]">Status Giliran</div>
              <div className="font-semibold text-[#FAF6EE]">
                {isMyTurn
                  ? 'Giliran Anda! Pilih ubin untuk dibuang.'
                  : `Giliran ${activeTurnPlayer?.name ?? '-'}`}
              </div>
              {bottomPlayer.isFuriten && (
                <div className="inline-flex items-center gap-1 text-[#F59E0B] text-[11px]">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Furiten (Hanya Tsumo)
                </div>
              )}
            </div>

            {game.lastDiscard && (
              <div className="flex flex-col items-center gap-1 shrink-0">
                <span className="text-[10px] text-[#8E887C]">Buangan Terakhir</span>
                <MahjongTile tile={game.lastDiscard.tile} size="sm" highlighted />
              </div>
            )}
          </div>

          {/* Tenpai Waits */}
          {game.waits.length > 0 && (
            <div className="bg-[#10261C] border border-[#10B981]/40 rounded-xl px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#10B981]">Tenpai · Menunggu:</span>
              {game.waits.map((w) => (
                <div key={w.code} className="flex items-center gap-1">
                  <MahjongTile tile={makeCodeTile(w.code)} size="xs" />
                  <span className="font-mono text-[11px] text-[#E5E0D5]">×{w.remaining}</span>
                </div>
              ))}
            </div>
          )}

          {/* My Melds & Bonus */}
          {(bottomPlayer.melds.length > 0 || bottomPlayer.bonusTiles.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#8E887C]">Set Terbuka Anda:</span>
              {bottomPlayer.melds.map((m, i) => (
                <MeldStrip key={i} meld={m} size="xs" />
              ))}
              {bottomPlayer.bonusTiles.map((b) => (
                <MahjongTile key={b.id} tile={b} size="xs" />
              ))}
            </div>
          )}
        </div>

        {/* Bottom Thumb Zone: Call Prompts, Hand Tiles, Primary Action Button */}
        <div className="bg-[#101814] border-t border-[#D4A853]/30 px-3 pt-3 pb-4 space-y-3">
          {/* Pending Claim Bar in Thumb Zone */}
          {game.pendingCalls.length > 0 && (
            <div className="bg-[#18221D] border border-[#D4A853]/50 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#FAF6EE]">Klaim Buangan Lawan</span>
                {game.lastDiscard && <MahjongTile tile={game.lastDiscard.tile} size="xs" />}
              </div>

              {!chiPicker ? (
                <div className="grid grid-cols-2 gap-2">
                  {game.pendingCalls.map((opt) => {
                    const labels: Record<CallOption['type'], string> = {
                      ron: 'RON (Menang)',
                      pon: 'PON (3 Kembar)',
                      kan: 'KAN (4 Kembar)',
                      chi: 'CHI (Urutan)',
                    };
                    return (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => {
                          if (opt.type === 'chi' && opt.chiCombos && opt.chiCombos.length > 1) {
                            setChiPicker(opt);
                          } else if (opt.type === 'chi' && opt.chiCombos && opt.chiCombos.length === 1) {
                            playTileClick();
                            onCall('chi', opt.chiCombos[0].map((t) => t.id));
                          } else {
                            playTileClick();
                            onCall(opt.type);
                          }
                        }}
                        className={`min-h-[48px] rounded-xl text-xs font-bold cursor-pointer ${
                          opt.type === 'ron'
                            ? 'bg-[#C83E2B] text-white'
                            : 'bg-[#D4A853] text-[#111714]'
                        }`}
                      >
                        {labels[opt.type]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onCall('pass')}
                    className="min-h-[48px] rounded-xl bg-white/10 text-xs font-semibold text-[#E5E0D5] cursor-pointer"
                  >
                    Lewati
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-[#D4A853]">Pilih kombinasi Chi:</div>
                  <div className="flex flex-wrap gap-2">
                    {chiPicker.chiCombos?.map((combo, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          playTileClick();
                          onCall('chi', combo.map((t) => t.id));
                          setChiPicker(null);
                        }}
                        className="flex items-center gap-1 p-2 rounded-xl bg-white/10 border border-white/20 cursor-pointer"
                      >
                        {combo.map((t) => (
                          <MahjongTile key={t.id} tile={t} size="sm" />
                        ))}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setChiPicker(null)}
                      className="min-h-[44px] px-3 text-xs text-[#B8B2A6]"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Self Actions on Your Turn */}
          {isMyTurn && game.selfActions && (
            <div className="flex flex-wrap gap-2">
              {game.selfActions.canTsumo && (
                <button
                  type="button"
                  onClick={() => onSelfAction('tsumo')}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#C83E2B] text-white text-sm font-bold cursor-pointer"
                >
                  TSUMO (Menang)
                </button>
              )}
              {game.selfActions.canRiichi && (
                <button
                  type="button"
                  onClick={() => setRiichiMode((m) => !m)}
                  className={`flex-1 min-h-[48px] px-4 rounded-xl text-sm font-bold cursor-pointer ${
                    riichiMode ? 'bg-[#E85D4A] text-white' : 'bg-[#D4A853] text-[#111714]'
                  }`}
                >
                  {riichiMode ? 'Batal Riichi' : 'Deklarasi Riichi'}
                </button>
              )}
              {game.selfActions.ankanCodes.map((code) => (
                <button
                  key={`ankan_${code}`}
                  type="button"
                  onClick={() => onSelfAction('ankan', code)}
                  className="min-h-[44px] px-3 rounded-xl bg-white/15 text-white text-xs font-semibold cursor-pointer"
                >
                  Ankan ({code})
                </button>
              ))}
              {game.selfActions.kakanCodes.map((code) => (
                <button
                  key={`kakan_${code}`}
                  type="button"
                  onClick={() => onSelfAction('kakan', code)}
                  className="min-h-[44px] px-3 rounded-xl bg-white/15 text-white text-xs font-semibold cursor-pointer"
                >
                  Kakan ({code})
                </button>
              ))}
              {game.selfActions.canKyuushu && (
                <button
                  type="button"
                  onClick={() => onSelfAction('kyuushu')}
                  className="min-h-[44px] px-3 rounded-xl bg-white/15 text-[#F59E0B] text-xs font-semibold cursor-pointer"
                >
                  Kyuushu
                </button>
              )}
            </div>
          )}

          {/* Wrapped Large Tile Hand for Phone Controller */}
          <div className="flex flex-wrap items-end justify-center gap-1 py-1">
            {bottomPlayer.hand.map((tile) => {
              const isRiichiCandidate =
                riichiMode && game.selfActions?.riichiDiscardCodes.includes(tile.code);
              const dimmed =
                (riichiMode && !isRiichiCandidate) || (isMyTurn && bottomPlayer.isRiichi);
              return (
                <MahjongTile
                  key={tile.id}
                  tile={tile}
                  size="md"
                  selected={selectedTileId === tile.id}
                  highlighted={Boolean(isRiichiCandidate)}
                  isDora={activeDoraCodes.includes(tile.code)}
                  dimmed={dimmed}
                  onClick={isMyTurn ? () => handleTileClick(tile) : undefined}
                />
              );
            })}

            {bottomPlayer.drawnTile && (
              <div className="ml-2 pl-2 border-l-2 border-[#D4A853]/50">
                <MahjongTile
                  tile={bottomPlayer.drawnTile}
                  size="md"
                  selected={selectedTileId === bottomPlayer.drawnTile.id}
                  highlighted={Boolean(
                    riichiMode &&
                      game.selfActions?.riichiDiscardCodes.includes(bottomPlayer.drawnTile.code)
                  )}
                  isDora={activeDoraCodes.includes(bottomPlayer.drawnTile.code)}
                  dimmed={
                    riichiMode &&
                    !game.selfActions?.riichiDiscardCodes.includes(bottomPlayer.drawnTile.code)
                  }
                  onClick={isMyTurn ? () => handleTileClick(bottomPlayer.drawnTile!) : undefined}
                />
              </div>
            )}
          </div>

          {/* Primary Confirm Discard Thumb CTA */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isMyTurn || !selectedTileObj}
              onClick={confirmDiscardSelected}
              className={`flex-1 min-h-[48px] rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                isMyTurn && selectedTileObj
                  ? riichiMode
                    ? 'bg-[#E85D4A] text-white'
                    : 'bg-[#D4A853] text-[#111714]'
                  : 'bg-white/10 text-[#8E887C] cursor-not-allowed'
              }`}
            >
              {selectedTileObj
                ? `${riichiMode ? 'Riichi & Buang' : 'Buang'} ${getTileLabelId(selectedTileObj)}`
                : isMyTurn
                ? 'Ketuk Ubin di Atas untuk Membuang'
                : 'Menunggu Giliran Lawan...'}
            </button>
            <button
              type="button"
              onClick={onLeaveMatch}
              className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl bg-white/10 text-[#E85D4A] cursor-pointer"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {renderRoundResultModal()}
      </div>
    );
  }

  // =========================================================================
  // FULL TABLE VIEW (Desktop Remote Play OR Center Hub Display Screen!)
  // =========================================================================
  return (
    <div className="relative w-full min-h-[calc(100vh-64px)] bg-[#0A100D] flex flex-col justify-between overflow-hidden select-none">
      {/* Felt Table Surface */}
      <div
        className="absolute inset-2 sm:inset-3 rounded-2xl border-4 border-[#2C1E16] shadow-[inset_0_0_90px_rgba(0,0,0,0.72),0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 45%, rgba(20, 88, 56, 0.86), rgba(10, 48, 30, 0.94)), url('/src/assets/images/mahjong_table_felt_1796913368084.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* Top HUD Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-4 pb-1">
        <div className="flex items-center gap-3 bg-black/50 backdrop-blur-sm border border-white/10 rounded-lg px-3 py-1.5 text-xs">
          <span className="font-semibold text-[#D4A853]">
            {WIND_LABELS_ID[game.roundWind]} {game.roundNumber}
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-mono tabular-nums text-[#E5E0D5]">
            {game.honba} Honba
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="font-mono tabular-nums text-[#E5E0D5]">
            Sisa {game.liveWallRemaining} ubin
          </span>
          <span aria-hidden="true" className="text-white/30 hidden sm:inline">·</span>
          <button
            type="button"
            onClick={copyRoomCode}
            className="hidden sm:inline-flex items-center gap-1 font-mono text-[#D4A853] hover:text-[#FAF6EE] transition-colors cursor-pointer"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {game.code}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!isHub && (
            <button
              type="button"
              onClick={() => setControllerMode(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/50 border border-[#D4A853]/40 text-xs font-medium text-[#D4A853] hover:bg-black/70 cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              <span className="hidden sm:inline">Mode Kontroler HP</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            className="p-2 rounded-lg bg-black/50 border border-white/10 text-[#E5E0D5] hover:text-white cursor-pointer"
            title={soundOn ? 'Matikan Suara' : 'Nyalakan Suara'}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-medium text-[#E5E0D5] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Obrolan</span>
            {game.chat.length > 0 && (
              <span className="font-mono text-[#D4A853]">({game.chat.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={onLeaveMatch}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-medium text-[#E85D4A] hover:bg-[#E85D4A]/15 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Main 4-Seat Table Arena */}
      <div className="relative z-10 flex-1 grid grid-cols-[minmax(90px,1fr)_auto_minmax(90px,1fr)] grid-rows-[auto_1fr_auto] items-center justify-items-center gap-2 px-4 sm:px-8 py-2">
        {/* Top Seat (Seat +2) */}
        <div className="col-start-2 row-start-1 flex flex-col items-center gap-2">
          {renderSeatPlate(topPlayer)}
          <div className="flex items-center gap-0.5">
            {Array.from({ length: topPlayer.handCount }).map((_, idx) => (
              <MahjongTile key={idx} faceDown size="xs" />
            ))}
          </div>
          {(topPlayer.melds.length > 0 || topPlayer.bonusTiles.length > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {topPlayer.melds.map((m, i) => (
                <MeldStrip key={i} meld={m} size="xs" />
              ))}
              {topPlayer.bonusTiles.map((b) => (
                <MahjongTile key={b.id} tile={b} size="xs" />
              ))}
            </div>
          )}
        </div>

        {/* Left Seat (Seat +3) */}
        <div className="col-start-1 row-start-2 flex flex-col items-start gap-2 justify-self-start">
          {renderSeatPlate(leftPlayer)}
          <div className="flex flex-wrap gap-0.5 max-w-[140px]">
            {Array.from({ length: leftPlayer.handCount }).map((_, idx) => (
              <MahjongTile key={idx} faceDown size="xs" />
            ))}
          </div>
          {leftPlayer.melds.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {leftPlayer.melds.map((m, i) => (
                <MeldStrip key={i} meld={m} size="xs" />
              ))}
            </div>
          )}
          <RiverDiscards player={leftPlayer} lastDiscardTileId={game.lastDiscard?.tile.id} compact />
        </div>

        {/* Center Compass + Discards + Dora */}
        <div className="col-start-2 row-start-2 flex flex-col items-center gap-3">
          <div className="min-h-[44px] flex items-end justify-center">
            <RiverDiscards player={topPlayer} lastDiscardTileId={game.lastDiscard?.tile.id} compact />
          </div>

          <div className="w-[240px] sm:w-[300px] bg-[#121916]/90 border border-[#D4A853]/35 rounded-xl p-3 shadow-2xl">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold text-[#FAF6EE]">
                  {WIND_KANJI[game.roundWind]}{game.roundNumber}
                </span>
                <span className="text-[#B8B2A6]">
                  Stick: <strong className="font-mono text-[#FAF6EE]">{game.riichiSticks}</strong>
                </span>
              </div>
              <div className="font-mono tabular-nums text-xs">
                <span className={secondsLeft <= 5 ? 'text-[#E85D4A] font-bold' : 'text-[#D4A853]'}>
                  {secondsLeft}s
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between py-2">
              <span className="text-[11px] text-[#B8B2A6]">Indikator Dora</span>
              <div className="flex items-center gap-1">
                {game.doraIndicators.map((ind) => (
                  <MahjongTile key={ind.id} tile={ind} size="xs" />
                ))}
                {Array.from({ length: Math.max(0, 5 - game.doraIndicators.length) }).map((_, i) => (
                  <MahjongTile key={`empty_${i}`} faceDown size="xs" />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10 text-[11px]">
              {[topPlayer, leftPlayer, rightPlayer, bottomPlayer].map((p) => {
                const active = game.currentTurnSeat === p.seatIndex;
                return (
                  <div
                    key={p.seatIndex}
                    className={`flex items-center justify-between px-2 py-1 rounded ${
                      active ? 'bg-[#D4A853]/20 text-[#FAF6EE]' : 'bg-white/5 text-[#C7C2B6]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="text-[#D4A853] font-bold mr-1">{WIND_KANJI[p.seatWind]}</span>
                      {!isHub && p.seatIndex === mySeat ? 'Anda' : p.name.split(' ')[0]}
                    </span>
                    <span className="font-mono tabular-nums">{p.score.toLocaleString('id-ID')}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="min-h-[54px] flex items-start justify-center">
            <RiverDiscards player={bottomPlayer} lastDiscardTileId={game.lastDiscard?.tile.id} />
          </div>
        </div>

        {/* Right Seat (Seat +1) */}
        <div className="col-start-3 row-start-2 flex flex-col items-end gap-2 justify-self-end">
          {renderSeatPlate(rightPlayer)}
          <div className="flex flex-wrap justify-end gap-0.5 max-w-[140px]">
            {Array.from({ length: rightPlayer.handCount }).map((_, idx) => (
              <MahjongTile key={idx} faceDown size="xs" />
            ))}
          </div>
          {rightPlayer.melds.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1">
              {rightPlayer.melds.map((m, i) => (
                <MeldStrip key={i} meld={m} size="xs" />
              ))}
            </div>
          )}
          <RiverDiscards player={rightPlayer} lastDiscardTileId={game.lastDiscard?.tile.id} compact />
        </div>
      </div>

      {/* Bottom Zone: Either Hub Seat 0 Display OR Interactive Player Hand */}
      {isHub ? (
        <div className="relative z-20 px-4 sm:px-8 pb-5 pt-2 flex flex-col items-center gap-2.5">
          {renderSeatPlate(bottomPlayer)}
          <div className="flex items-center gap-0.5">
            {Array.from({ length: bottomPlayer.handCount }).map((_, idx) => (
              <MahjongTile key={idx} faceDown size="sm" />
            ))}
          </div>
          {(bottomPlayer.melds.length > 0 || bottomPlayer.bonusTiles.length > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {bottomPlayer.melds.map((m, i) => (
                <MeldStrip key={i} meld={m} size="xs" />
              ))}
              {bottomPlayer.bonusTiles.map((b) => (
                <MahjongTile key={b.id} tile={b} size="xs" />
              ))}
            </div>
          )}
          <p className="text-xs text-[#D4A853] bg-black/55 border border-[#D4A853]/30 rounded-lg px-4 py-1.5">
            Layar Meja Pusat Sesara Mahjong · Kode {game.code} · Setiap pemain mengontrol ubin lewat HP masing-masing
          </p>
        </div>
      ) : (
        <div className="relative z-20 px-3 sm:px-6 pb-4 pt-1 flex flex-col items-center gap-2.5">
          {game.pendingCalls.length > 0 && (
            <div className="bg-[#161E1B]/95 border border-[#D4A853]/50 rounded-xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-[#E5E0D5]">
                <span>Klaim ubin buangan:</span>
                {game.lastDiscard && <MahjongTile tile={game.lastDiscard.tile} size="xs" />}
              </div>

              {!chiPicker ? (
                <div className="flex flex-wrap items-center gap-2">
                  {game.pendingCalls.map((opt) => {
                    const labels: Record<CallOption['type'], string> = {
                      ron: 'Ron (Menang)',
                      pon: 'Pon (3 Kembar)',
                      kan: 'Kan (4 Kembar)',
                      chi: 'Chi (Urutan)',
                    };
                    const isRon = opt.type === 'ron';
                    return (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => {
                          if (opt.type === 'chi' && opt.chiCombos && opt.chiCombos.length > 1) {
                            setChiPicker(opt);
                          } else if (opt.type === 'chi' && opt.chiCombos && opt.chiCombos.length === 1) {
                            playTileClick();
                            onCall('chi', opt.chiCombos[0].map((t) => t.id));
                          } else {
                            playTileClick();
                            onCall(opt.type);
                          }
                        }}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isRon
                            ? 'bg-[#C83E2B] hover:bg-[#D94A36] text-white'
                            : 'bg-[#D4A853] hover:bg-[#E1B765] text-[#111714]'
                        }`}
                      >
                        {labels[opt.type]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onCall('pass')}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 text-[#E5E0D5] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Lewati
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#D4A853]">Pilih kombinasi Chi:</span>
                  {chiPicker.chiCombos?.map((combo, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        playTileClick();
                        onCall('chi', combo.map((t) => t.id));
                        setChiPicker(null);
                      }}
                      className="flex items-center gap-0.5 p-1 rounded-lg bg-white/10 hover:bg-[#D4A853]/30 border border-white/15 cursor-pointer"
                    >
                      {combo.map((t) => (
                        <MahjongTile key={t.id} tile={t} size="xs" />
                      ))}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setChiPicker(null)}
                    className="px-3 py-1.5 text-xs text-[#B8B2A6] hover:text-white cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold text-[#D4A853] text-sm">
                {WIND_KANJI[bottomPlayer.seatWind]} Anda ({bottomPlayer.name})
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#FAF6EE]">
                {bottomPlayer.score.toLocaleString('id-ID')} pts
              </span>
              {bottomPlayer.seatIndex === game.dealerSeat && (
                <span className="text-[#D4A853] font-medium">Bandar</span>
              )}
              {bottomPlayer.isRiichi && <span className="text-[#E85D4A] font-semibold">Riichi Aktif</span>}
              {bottomPlayer.isFuriten && (
                <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Furiten (Hanya Tsumo)
                </span>
              )}
            </div>

            {game.waits.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[#10B981] font-semibold">Tenpai · Menunggu:</span>
                <div className="flex items-center gap-1">
                  {game.waits.map((w) => (
                    <div key={w.code} className="flex items-center gap-0.5">
                      <MahjongTile tile={makeCodeTile(w.code)} size="xs" />
                      <span className="font-mono text-[10px] text-[#B8B2A6]">×{w.remaining}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isMyTurn && game.selfActions && (
              <div className="flex flex-wrap items-center gap-2">
                {game.selfActions.canTsumo && (
                  <button
                    type="button"
                    onClick={() => onSelfAction('tsumo')}
                    className="px-4 py-1.5 rounded-lg bg-[#C83E2B] hover:bg-[#D94A36] text-white font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Tsumo (Menang)
                  </button>
                )}
                {game.selfActions.canRiichi && (
                  <button
                    type="button"
                    onClick={() => setRiichiMode((m) => !m)}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      riichiMode
                        ? 'bg-[#E85D4A] text-white'
                        : 'bg-[#D4A853] hover:bg-[#E1B765] text-[#111714]'
                    }`}
                  >
                    {riichiMode ? 'Pilih Ubin Riichi (Batal)' : 'Deklarasi Riichi'}
                  </button>
                )}
                {game.selfActions.ankanCodes.map((code) => (
                  <button
                    key={`ankan_${code}`}
                    type="button"
                    onClick={() => onSelfAction('ankan', code)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium cursor-pointer whitespace-nowrap"
                  >
                    Ankan ({code})
                  </button>
                ))}
                {game.selfActions.kakanCodes.map((code) => (
                  <button
                    key={`kakan_${code}`}
                    type="button"
                    onClick={() => onSelfAction('kakan', code)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium cursor-pointer whitespace-nowrap"
                  >
                    Kakan ({code})
                  </button>
                ))}
                {game.selfActions.canKyuushu && (
                  <button
                    type="button"
                    onClick={() => onSelfAction('kyuushu')}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-[#F59E0B] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Kyuushu Kyuuhai
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="w-full flex flex-wrap items-end justify-center gap-3 sm:gap-5">
            <div className="flex items-end gap-0.5 sm:gap-1 overflow-x-auto py-2 px-1">
              {bottomPlayer.hand.map((tile) => {
                const isRiichiCandidate =
                  riichiMode && game.selfActions?.riichiDiscardCodes.includes(tile.code);
                const dimmed =
                  (riichiMode && !isRiichiCandidate) || (isMyTurn && bottomPlayer.isRiichi);
                return (
                  <MahjongTile
                    key={tile.id}
                    tile={tile}
                    size="lg"
                    selected={selectedTileId === tile.id}
                    highlighted={Boolean(isRiichiCandidate)}
                    isDora={activeDoraCodes.includes(tile.code)}
                    dimmed={dimmed}
                    onClick={isMyTurn ? () => handleTileClick(tile) : undefined}
                    title={`${getTileLabelId(tile)}${isMyTurn ? ' · Klik 2x untuk buang' : ''}`}
                  />
                );
              })}

              {bottomPlayer.drawnTile && (
                <div className="ml-2.5 sm:ml-4 pl-2 border-l border-white/15">
                  <MahjongTile
                    tile={bottomPlayer.drawnTile}
                    size="lg"
                    selected={selectedTileId === bottomPlayer.drawnTile.id}
                    highlighted={Boolean(
                      riichiMode &&
                        game.selfActions?.riichiDiscardCodes.includes(bottomPlayer.drawnTile.code)
                    )}
                    isDora={activeDoraCodes.includes(bottomPlayer.drawnTile.code)}
                    dimmed={
                      riichiMode &&
                      !game.selfActions?.riichiDiscardCodes.includes(bottomPlayer.drawnTile.code)
                    }
                    onClick={isMyTurn ? () => handleTileClick(bottomPlayer.drawnTile!) : undefined}
                    title={`Ubin Tarikan: ${getTileLabelId(bottomPlayer.drawnTile)}`}
                  />
                </div>
              )}
            </div>

            {(bottomPlayer.melds.length > 0 || bottomPlayer.bonusTiles.length > 0) && (
              <div className="flex items-end gap-2 pb-2">
                {bottomPlayer.melds.map((m, i) => (
                  <MeldStrip key={i} meld={m} size="sm" />
                ))}
                {bottomPlayer.bonusTiles.map((b) => (
                  <MahjongTile key={b.id} tile={b} size="sm" />
                ))}
              </div>
            )}
          </div>

          {isMyTurn && (
            <p className="text-[11px] text-[#B8B2A6]">
              {riichiMode
                ? 'Pilih salah satu ubin yang ditandai merah untuk mendeklarasikan Riichi.'
                : selectedTileId
                ? 'Klik sekali lagi ubin yang terangkat untuk membuangnya ke tengah meja.'
                : 'Giliran Anda · Klik ubin untuk memilih, lalu klik lagi untuk membuang.'}
            </p>
          )}
        </div>
      )}

      {/* Chat Drawer */}
      {chatOpen && (
        <div className="fixed right-4 bottom-24 z-40 w-80 bg-[#141B18] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <span className="text-xs font-semibold text-[#FAF6EE]">Obrolan Meja</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="text-xs text-[#B8B2A6] hover:text-white cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <div className="h-52 overflow-y-auto p-3 space-y-2 text-xs">
            {game.chat.length === 0 ? (
              <p className="text-[#8E887C] text-center py-8">Belum ada pesan di meja ini.</p>
            ) : (
              game.chat.map((c) => (
                <div key={c.id} className="leading-relaxed">
                  <span className="font-semibold text-[#D4A853]">{c.senderName}: </span>
                  <span className="text-[#E5E0D5]">{c.text}</span>
                </div>
              ))
            )}
          </div>
          <div className="px-3 pb-2 flex flex-wrap gap-1.5">
            {['Salam kenal!', 'Bagus sekali!', 'Hati-hati Riichi!'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSendChat(preset)}
                className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-[11px] text-[#C7C2B6] cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
          <form onSubmit={handleChatSubmit} className="flex border-t border-white/10">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Tulis pesan..."
              className="flex-1 bg-transparent px-3 py-2 text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-2 text-[#D4A853] hover:text-[#FAF6EE] cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {renderRoundResultModal()}
    </div>
  );
};
