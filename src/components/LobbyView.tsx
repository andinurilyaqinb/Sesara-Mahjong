import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bot,
  Check,
  Copy,
  Link2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Users,
  BookOpen,
  Trophy,
} from 'lucide-react';
import type {
  ClientRoomState,
  PlayerProfile,
  PublicRoomSummary,
  RoomSettings,
} from '../shared/mahjongTypes.ts';
import { WIND_KANJI, WIND_LABELS_ID } from '../shared/riichiEvaluator.ts';

interface LobbyViewProps {
  profile: PlayerProfile;
  inQueue: boolean;
  queueSize: number;
  room: ClientRoomState | null;
  errorMsg: string | null;
  onJoinQueue: () => void;
  onLeaveQueue: () => void;
  onCreateRoom: (settings: Partial<RoomSettings>, asHub?: boolean) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onAddBot: () => void;
  onRemoveBot: (seatIndex: number) => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onStartRoom: () => void;
  onNavigate: (tab: 'lobby' | 'ranking' | 'rules') => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  profile,
  inQueue,
  queueSize,
  room,
  errorMsg,
  onJoinQueue,
  onLeaveQueue,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onAddBot,
  onRemoveBot,
  onUpdateSettings,
  onStartRoom,
  onNavigate,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState(`Meja ${profile.name}`);
  const [gameLength, setGameLength] = useState<'east' | 'hanchan'>('east');
  const [redFives, setRedFives] = useState(true);
  const [kuitan, setKuitan] = useState(true);
  const [bonusTiles, setBonusTiles] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const fetchPublicRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms ?? []);
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (!room) {
      fetchPublicRooms();
      setQrDataUrl('');
      return;
    }

    const inviteUrl = `${window.location.origin}/?room=${room.code}`;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111714', light: '#FAF6EE' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [room]);

  // Waiting Room View
  if (room) {
    const isHost = room.hostId === profile.id;
    const isHubScreen = room.hubControllerId === profile.id;
    const occupiedCount = room.seats.filter((s) => s.playerId !== null).length;

    const copyCode = () => {
      navigator.clipboard?.writeText(room.code).catch(() => {});
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    };

    const copyInviteLink = () => {
      const url = `${window.location.origin}/?room=${room.code}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    };

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Waiting Room Header + QR Code Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-[#141B18] border border-white/10 rounded-2xl p-5 sm:p-6">
          <div className="lg:col-span-8 flex flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4A853] font-medium">
                <span>{isHubScreen ? 'Layar Meja Pusat Sesara Mahjong' : 'Ruang Tunggu Room Kustom'}</span>
                <span aria-hidden="true">·</span>
                <span>{occupiedCount}/4 HP Terhubung</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF6EE] mt-1">
                {room.settings.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#B8B2A6] mt-2 leading-relaxed">
                {isHubScreen
                  ? 'Biarkan layar ini di tengah meja (TV/Laptop). Minta hingga 4 pemain memindai kode QR atau membuka tautan undangan di HP masing-masing menggunakan akun mereka.'
                  : 'Bagikan kode room atau pindai QR di sebelah untuk menghubungkan HP teman ke meja ini (1 HP = 1 Pemain).'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={copyCode}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1311] border border-[#D4A853]/45 text-sm font-mono font-semibold text-[#D4A853] hover:bg-[#1A241F] cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                Kode: {room.code}
              </button>
              <button
                type="button"
                onClick={copyInviteLink}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E1311] border border-white/15 text-xs font-medium text-[#E5E0D5] hover:border-white/30 cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4 text-[#10B981]" /> : <Link2 className="w-4 h-4" />}
                {copiedLink ? 'Tautan Disalin' : 'Salin Tautan HP'}
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#E85D4A] hover:bg-[#E85D4A]/10 cursor-pointer"
              >
                Keluar Room
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col items-center justify-center bg-[#0E1311] border border-white/10 rounded-xl p-4 text-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QR Room ${room.code}`}
                className="w-36 h-36 sm:w-40 sm:h-40 rounded-lg border border-[#D4A853]/30"
              />
            ) : (
              <div className="w-36 h-36 rounded-lg bg-white/5 flex items-center justify-center text-xs text-[#8E887C]">
                Menyiapkan QR...
              </div>
            )}
            <p className="text-[11px] text-[#B8B2A6] mt-2">
              Pindai QR dari kamera HP untuk masuk ke kursi pemain
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-[#C83E2B]/15 border border-[#C83E2B]/40 text-xs text-[#F5C2B8]">
            {errorMsg}
          </div>
        )}

        {/* 4 Seats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {room.seats.map((seat) => {
            const occupied = seat.playerId !== null;
            return (
              <div
                key={seat.seatIndex}
                className={`rounded-xl p-5 border flex flex-col justify-between min-h-[164px] ${
                  occupied
                    ? 'bg-[#151D19] border-[#D4A853]/35'
                    : 'bg-[#101613] border-dashed border-white/15'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-[#D4A853]">
                    {WIND_KANJI[seat.seatIndex]} {WIND_LABELS_ID[seat.seatIndex]}
                  </span>
                  {seat.seatIndex === 0 && (
                    <span className="text-xs text-[#D4A853] font-medium">Bandar Awal</span>
                  )}
                </div>

                {occupied ? (
                  <div className="my-3">
                    <div className="flex items-center gap-2">
                      {seat.isBot ? (
                        <Bot className="w-4 h-4 text-[#D4A853] shrink-0" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-[#10B981] shrink-0" />
                      )}
                      <span className="font-semibold text-[#FAF6EE] truncate">{seat.name}</span>
                    </div>
                    <div className="text-xs text-[#B8B2A6] font-mono tabular-nums mt-1">
                      {seat.rankTier} · {seat.elo} Elo
                    </div>
                  </div>
                ) : (
                  <div className="my-3 text-xs text-[#8E887C]">
                    Menunggu HP pemain bergabung via QR / kode <span className="font-mono text-[#E5E0D5]">{room.code}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  {occupied ? (
                    <>
                      <span className="text-xs text-[#10B981]">
                        {seat.isBot ? 'Bot Siap' : 'HP Terhubung'}
                      </span>
                      {isHost && seat.isBot && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(seat.seatIndex)}
                          className="min-h-[36px] inline-flex items-center gap-1 text-xs text-[#E85D4A] hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Bot
                        </button>
                      )}
                    </>
                  ) : isHost ? (
                    <button
                      type="button"
                      onClick={onAddBot}
                      className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[#D4A853] hover:text-[#FAF6EE] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Isi Kursi dengan Bot AI
                    </button>
                  ) : (
                    <span className="text-xs text-[#8E887C]">Kursi Kosong</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Host Rule Controls & Start Button */}
        <div className="bg-[#151D19] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {isHost ? (
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#E5E0D5]">
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={room.settings.redFives}
                  onChange={(e) => onUpdateSettings({ redFives: e.target.checked })}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Akadora (5 Merah)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={room.settings.kuitan}
                  onChange={(e) => onUpdateSettings({ kuitan: e.target.checked })}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Open Tanyao (Kuitan)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={room.settings.bonusTiles}
                  onChange={(e) => onUpdateSettings({ bonusTiles: e.target.checked })}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Ubin Bonus Bunga/Musim
              </label>
              <select
                value={room.settings.gameLength}
                onChange={(e) => onUpdateSettings({ gameLength: e.target.value as 'east' | 'hanchan' })}
                className="min-h-[40px] bg-[#0E1311] border border-white/15 rounded px-2.5 py-1 text-xs text-[#FAF6EE]"
              >
                <option value="east">Tonpuusen (4 Ronde Timur)</option>
                <option value="hanchan">Hanchan (8 Ronde Timur+Selatan)</option>
              </select>
            </div>
          ) : (
            <p className="text-xs text-[#B8B2A6]">
              Menunggu host memulai pertandingan ({occupiedCount}/4 kursi terisi).
            </p>
          )}

          {isHost && (
            <button
              type="button"
              disabled={occupiedCount < 4}
              onClick={onStartRoom}
              className={`min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                occupiedCount === 4
                  ? 'bg-[#D4A853] hover:bg-[#E1B765] text-[#111714]'
                  : 'bg-white/10 text-[#8E887C] cursor-not-allowed'
              }`}
            >
              <Play className="w-4 h-4" />
              Mulai Permainan ({occupiedCount}/4)
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-10">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#141C18] min-h-[320px] flex items-center">
        <img
          src="/src/assets/images/mahjong_parlor_hero_1796913369328.jpg"
          alt="Suasana ruang permainan Sesara Mahjong modern"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0E1311] via-[#0E1311]/88 to-[#0E1311]/30" />

        <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4A853] font-medium">
            <span>Sesara Mahjong</span>
            <span aria-hidden="true">·</span>
            <span>1 Akun = 1 HP Pemain</span>
            <span aria-hidden="true">·</span>
            <span>Aturan Riichi Modern</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#FAF6EE] leading-tight text-balance">
            Mainkan Mahjong Lewat HP Masing-Masing Secara Online
          </h1>

          <p className="text-sm sm:text-base text-[#D2CDC2] leading-relaxed max-w-xl">
            Gunakan aplikasi ini sebagai <strong>Meja Pusat bersama QR Code</strong> untuk 4 HP teman, atau langsung bermain jarak jauh dari HP masing-masing lewat Matchmaking Ranked.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {inQueue ? (
              <div className="flex flex-wrap items-center gap-3 bg-[#17221C] border border-[#D4A853]/50 rounded-xl px-4 py-2.5">
                <span className="text-sm font-medium text-[#FAF6EE]">
                  Mencari 4 pemain online... <strong className="font-mono text-[#D4A853]">{queueSize}/4</strong> di antrean
                </span>
                <button
                  type="button"
                  onClick={onLeaveQueue}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#C83E2B] hover:bg-[#D94A36] text-xs font-semibold text-white cursor-pointer"
                >
                  Batalkan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onJoinQueue}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                Matchmaking Otomatis (Ranked)
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onCreateRoom(
                  {
                    name: `Meja Pusat ${profile.name}`,
                    gameLength,
                    redFives,
                    kuitan,
                    bonusTiles,
                    isPublic: false,
                  },
                  true
                )
              }
              className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1A2620] hover:bg-[#23332B] border border-[#D4A853]/45 text-sm font-semibold text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Monitor className="w-4 h-4 text-[#D4A853]" />
              Buka Layar Meja Pusat (Mode QR)
            </button>

            <button
              type="button"
              onClick={() => onNavigate('rules')}
              className="min-h-[48px] inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              Panduan
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#F5C2B8] bg-[#C83E2B]/20 border border-[#C83E2B]/40 rounded-lg px-3 py-2 inline-block">
              {errorMsg}
            </p>
          )}
        </div>
      </section>

      {/* Player Quick Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-white/10 py-5">
        <div>
          <div className="text-xs text-[#8E887C]">Akun Aktif</div>
          <div className="font-display text-xl font-semibold text-[#FAF6EE] mt-1 truncate">
            {profile.name}
          </div>
          <div className="text-[11px] font-mono text-[#8E887C]">@{profile.username}</div>
        </div>
        <div>
          <div className="text-xs text-[#8E887C]">Peringkat</div>
          <div className="font-display text-xl font-semibold text-[#D4A853] mt-1">
            {profile.rankTier}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8E887C]">Poin Elo</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-[#FAF6EE] mt-1">
            {profile.elo}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-[#8E887C]">Kemenangan #1</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-[#10B981] mt-1">
              {profile.firstPlaces} / {profile.gamesPlayed}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ranking')}
            className="min-h-[44px] px-2 text-xs text-[#D4A853] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            Klasemen
          </button>
        </div>
      </section>

      {/* Two-Column Custom Room & Public Tables */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Create / Join Custom Room */}
        <div className="lg:col-span-7 bg-[#141B18] border border-white/10 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
              Gabung / Buat Room Kustom (HP)
            </h2>
            <p className="text-xs text-[#B8B2A6] mt-1">
              Masukkan kode meja dari Layar Pusat atau teman Anda untuk langsung masuk sebagai pemain di HP Anda.
            </p>
          </div>

          {/* Join by Code */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinCode.trim()) onJoinRoom(joinCode.trim());
            }}
            className="flex flex-col sm:flex-row gap-3 pb-6 border-b border-white/10"
          >
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Kode room (contoh: SSR482)"
              maxLength={8}
              className="flex-1 min-h-[46px] bg-[#0E1311] border border-white/15 rounded-lg px-4 py-2.5 text-sm font-mono uppercase text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
            />
            <button
              type="submit"
              className="min-h-[46px] px-5 py-2.5 rounded-lg bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Gabung Lewat HP
            </button>
          </form>

          {/* Create Room Form */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 text-xs">
                <span className="text-[#B8B2A6]">Nama Meja</span>
                <input
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  maxLength={32}
                  className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2 text-sm text-[#FAF6EE] focus:outline-none focus:border-[#D4A853]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="text-[#B8B2A6]">Durasi Pertandingan</span>
                <select
                  value={gameLength}
                  onChange={(e) => setGameLength(e.target.value as 'east' | 'hanchan')}
                  className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2 text-sm text-[#FAF6EE] focus:outline-none focus:border-[#D4A853]"
                >
                  <option value="east">Tonpuusen (4 Ronde Timur)</option>
                  <option value="hanchan">Hanchan (8 Ronde Timur & Selatan)</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#E5E0D5]">
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={redFives}
                  onChange={(e) => setRedFives(e.target.checked)}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Akadora (5 Merah = +1 Dora)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={kuitan}
                  onChange={(e) => setKuitan(e.target.checked)}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Kuitan (Tanyao Terbuka)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={bonusTiles}
                  onChange={(e) => setBonusTiles(e.target.checked)}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Ubin Bonus Musim & Bunga
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-[#D4A853] w-4 h-4"
                />
                Tampilkan di Daftar Room Publik
              </label>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  onCreateRoom(
                    {
                      name: roomName,
                      gameLength,
                      redFives,
                      kuitan,
                      bonusTiles,
                      isPublic,
                    },
                    false
                  )
                }
                className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[#FAF6EE] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#D4A853]" />
                Buat Room (Saya Ikut Main)
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateRoom(
                    {
                      name: roomName,
                      gameLength,
                      redFives,
                      kuitan,
                      bonusTiles,
                      isPublic: false,
                    },
                    true
                  )
                }
                className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
                Buat Layar Meja Pusat (QR)
              </button>
            </div>
          </div>
        </div>

        {/* Open Public Rooms */}
        <div className="lg:col-span-5 bg-[#141B18] border border-white/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#FAF6EE]">
                Room Publik Tersedia
              </h2>
              <p className="text-xs text-[#B8B2A6] mt-0.5">
                Ketuk meja terbuka untuk langsung duduk dari HP Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchPublicRooms}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B2A6] hover:text-white cursor-pointer"
              title="Muat Ulang Daftar Room"
            >
              <RefreshCw className={`w-4 h-4 ${loadingRooms ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {publicRooms.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8E887C] border border-dashed border-white/10 rounded-lg">
              Belum ada room publik yang menunggu. Buat room kustom, buka Layar Meja Pusat, atau gunakan Matchmaking Otomatis!
            </div>
          ) : (
            <div className="space-y-2.5">
              {publicRooms.map((r) => (
                <div
                  key={r.roomId}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-[#0E1311] border border-white/10"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#FAF6EE] truncate">{r.name}</div>
                    <div className="text-xs text-[#8E887C] mt-0.5">
                      Host: {r.hostName} · <span className="font-mono text-[#D4A853]">{r.code}</span> ·{' '}
                      {r.playerCount}/4 Pemain
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinRoom(r.code)}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Masuk
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
