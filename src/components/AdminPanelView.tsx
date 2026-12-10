import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, RotateCcw, Search, Shield, Trash2, XCircle } from 'lucide-react';
import type { PlayerProfile } from '../shared/mahjongTypes.ts';

interface AdminRoomSeat {
  seatIndex: number;
  name: string;
  isBot: boolean;
  connected: boolean;
}

interface AdminRoomSummary {
  roomId: string;
  code: string;
  name: string;
  status: string;
  gameLength: 'east' | 'hanchan';
  isRanked: boolean;
  isHub: boolean;
  playerCount: number;
  humanCount: number;
  seats: AdminRoomSeat[];
}

interface AdminPanelViewProps {
  authToken: string;
  currentProfile: PlayerProfile;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  authToken,
  currentProfile,
}) => {
  const [rooms, setRooms] = useState<AdminRoomSummary[]>([]);
  const [queueSize, setQueueSize] = useState(0);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRoomId, setConfirmRoomId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as {
        rooms?: AdminRoomSummary[];
        queueSize?: number;
        players?: PlayerProfile[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Gagal memuat data admin.');
        return;
      }
      setRooms(data.rooms ?? []);
      setQueueSize(data.queueSize ?? 0);
      setPlayers(data.players ?? []);
    } catch {
      setError('Tidak dapat terhubung ke server Sesara Mahjong.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCloseRoom = async (roomId: string) => {
    setBusyId(roomId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(roomId)}/close`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal menutup meja.');
        return;
      }
      setConfirmRoomId(null);
      setFeedback('Meja berhasil ditutup dan pemain dikembalikan ke lobi.');
      await loadOverview();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPlayer = async (playerId: string, username: string) => {
    setBusyId(playerId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/players/${encodeURIComponent(playerId)}/reset`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal mereset statistik pemain.');
        return;
      }
      setFeedback(`Skor Elo dan statistik @${username} berhasil direset ke 1200.`);
      await loadOverview();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePlayer = async (playerId: string, username: string) => {
    setBusyId(playerId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/players/${encodeURIComponent(playerId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal menghapus akun pemain.');
        return;
      }
      setConfirmDeleteId(null);
      setFeedback(`Akun @${username} berhasil dihapus.`);
      await loadOverview();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.username.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.rankTier.toLowerCase().includes(q)
    );
  }, [players, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#D4A853] font-semibold">
            <Shield className="w-4 h-4" />
            <span>Panel Admin · @{currentProfile.username}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF6EE] mt-1">
            Pengelolaan Meja & Akun Pemain
          </h2>
          <p className="text-xs sm:text-sm text-[#B8B2A6] mt-1 tabular-nums">
            {rooms.length} Meja Aktif · {queueSize} Antrean Ranked · {players.length} Akun Terdaftar
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141B18] hover:bg-[#1B2420] border border-white/15 text-xs font-semibold text-[#FAF6EE] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang Data
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#D4A853]/15 border border-[#D4A853]/40 text-xs text-[#FAF6EE]">
          {feedback}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-[#C83E2B]/15 border border-[#C83E2B]/40 text-xs text-[#F5C2B8]">
          {error}
        </div>
      )}

      {/* Active Rooms Section */}
      <section className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#FAF6EE]">
            Meja Bermain Aktif
          </h3>
          <span className="text-xs text-[#B8B2A6] tabular-nums">{rooms.length} meja</span>
        </div>

        {rooms.length === 0 ? (
          <p className="text-sm text-[#8E887C] py-6 text-center border border-dashed border-white/10 rounded-lg">
            Belum ada meja yang sedang aktif saat ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rooms.map((r) => (
              <div
                key={r.roomId}
                className="bg-[#0E1311] border border-white/10 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#FAF6EE]">{r.name}</div>
                    <div className="text-xs text-[#B8B2A6] mt-0.5 tabular-nums">
                      Kode <span className="font-mono text-[#D4A853]">{r.code}</span> ·{' '}
                      {r.isRanked ? 'Ranked' : 'Kustom'} ·{' '}
                      {r.isHub ? 'Layar Pusat' : 'Langsung'} ·{' '}
                      {r.gameLength === 'hanchan' ? 'Hanchan' : 'Tonpuusen'}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#D4A853] tabular-nums shrink-0">
                    {r.status === 'waiting'
                      ? 'Menunggu'
                      : r.status === 'playing'
                      ? 'Berlangsung'
                      : 'Selesai'}{' '}
                    ({r.playerCount}/4)
                  </span>
                </div>

                <div className="text-xs text-[#8E887C]">
                  Pemain:{' '}
                  {r.seats.length === 0
                    ? 'Kosong'
                    : r.seats
                        .map((s) => `${s.name}${s.isBot ? ' (Bot)' : s.connected ? '' : ' (Terputus)'}`)
                        .join(' · ')}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {confirmRoomId === r.roomId ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === r.roomId}
                        onClick={() => void handleCloseRoom(r.roomId)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#C83E2B] hover:bg-[#D94D39] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Konfirmasi Tutup
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRoomId(null)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-[#D2CDC2] cursor-pointer"
                      >
                        Batal
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRoomId(r.roomId)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#C83E2B]/15 hover:bg-[#C83E2B]/25 border border-[#C83E2B]/40 text-[#F5C2B8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Tutup Meja
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Registered Players Table */}
      <section className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-[#FAF6EE]">
            Daftar Akun Pemain
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8E887C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari username atau nama..."
              className="w-full min-h-[42px] bg-[#0E1311] border border-white/15 rounded-lg pl-9 pr-3 text-xs text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[#8E887C] text-xs">
                <th className="py-2.5 pr-4 font-medium">Akun</th>
                <th className="py-2.5 px-3 font-medium">Peringkat</th>
                <th className="py-2.5 px-3 font-medium text-right">Elo</th>
                <th className="py-2.5 px-3 font-medium text-right">Main</th>
                <th className="py-2.5 pl-3 font-medium text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredPlayers.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-[#FAF6EE]">{p.name}</div>
                    <div className="text-xs font-mono text-[#8E887C]">@{p.username}</div>
                  </td>
                  <td className="py-3 px-3 text-[#D2CDC2] whitespace-nowrap">{p.rankTier}</td>
                  <td className="py-3 px-3 text-right font-mono text-[#D4A853] tabular-nums">
                    {p.elo}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#B8B2A6] tabular-nums">
                    {p.gamesPlayed}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    {p.isAdmin ? (
                      <span className="text-xs font-semibold text-[#D4A853]">Akun Admin</span>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleResetPlayer(p.id, p.username)}
                          className="min-h-[38px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-[#D2CDC2] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset Skor
                        </button>

                        {confirmDeleteId === p.id ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleDeletePlayer(p.id, p.username)}
                              className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#C83E2B] hover:bg-[#D94D39] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Yakin Hapus?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-[#D2CDC2] cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#C83E2B]/15 hover:bg-[#C83E2B]/25 border border-[#C83E2B]/40 text-xs text-[#F5C2B8] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPlayers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-[#8E887C]">
                    Tidak ada akun pemain yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
