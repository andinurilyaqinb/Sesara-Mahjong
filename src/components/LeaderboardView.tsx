import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Trophy } from 'lucide-react';
import type { MatchRecord, PlayerProfile } from '../shared/mahjongTypes.ts';

interface LeaderboardViewProps {
  profile: PlayerProfile;
  onUpdateProfile: (name: string) => void;
  onLogout: () => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  profile,
  onUpdateProfile,
  onLogout,
}) => {
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editName, setEditName] = useState(profile.name);
  const [savedNotice, setSavedNotice] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [lbRes, profRes] = await Promise.all([
        fetch('/api/leaderboard'),
        fetch(`/api/profile/${encodeURIComponent(profile.id)}`),
      ]);
      if (lbRes.ok) {
        const d = (await lbRes.json()) as { players: PlayerProfile[] };
        setLeaderboard(d.players ?? []);
      }
      if (profRes.ok) {
        const d = (await profRes.json()) as { matches: MatchRecord[] };
        setMatches(d.matches ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [profile.id, profile.elo, profile.gamesPlayed]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    onUpdateProfile(editName.trim());
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.firstPlaces / profile.gamesPlayed) * 100)
      : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-10">
      {/* Header + Personal Profile Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 bg-[#141B18] border border-white/10 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src="/src/assets/images/mahjong_emblem_master_1796913368619.jpg"
                alt="Lambang Pemain Mahjong"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover border border-[#D4A853]/40 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs text-[#D4A853] font-medium">{profile.rankTier}</div>
                <h1 className="font-display text-2xl font-bold text-[#FAF6EE] truncate">
                  {profile.name}
                </h1>
                <div className="text-xs text-[#B8B2A6] font-mono tabular-nums mt-0.5 truncate">
                  @{profile.username} · {profile.elo} Elo
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-white/15 text-xs text-[#E85D4A] hover:bg-[#E85D4A]/10 cursor-pointer shrink-0"
            >
              Keluar Akun
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
            <div>
              <div className="text-xs text-[#8E887C]">Juara 1</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#10B981] mt-1">
                {winRate}%
              </div>
            </div>
            <div>
              <div className="text-xs text-[#8E887C]">Riichi</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#FAF6EE] mt-1">
                {profile.riichiCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#8E887C]">Yakuman</div>
              <div className="font-mono tabular-nums text-lg font-bold text-[#D4A853] mt-1">
                {profile.yakumanCount}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="space-y-2">
            <label className="block text-xs text-[#B8B2A6]">Ubah Nama Tampilan</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={24}
                className="flex-1 min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3 py-2 text-sm text-[#FAF6EE] focus:outline-none focus:border-[#D4A853]"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {savedNotice ? 'Tersimpan' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>

        {/* Recent Personal Matches */}
        <div className="lg:col-span-7 bg-[#141B18] border border-white/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#FAF6EE]">
              Riwayat Pertandingan Terbaru Anda
            </h2>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B2A6] hover:text-white cursor-pointer"
              title="Muat Ulang"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {matches.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8E887C] border border-dashed border-white/10 rounded-lg">
              Belum ada riwayat pertandingan. Selesaikan satu meja Ranked atau Kustom untuk mencatat skor dan Elo Anda.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {matches.map((m) => {
                const me = m.players.find((p) => p.id === profile.id);
                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-lg bg-[#0E1311] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#FAF6EE]">
                        Peringkat #{me?.placement ?? '-'} ·{' '}
                        {m.mode === 'ranked' ? 'Ranked' : 'Room Kustom'} ({m.gameLength === 'hanchan' ? 'Hanchan' : 'Timur'})
                      </div>
                      <div className="text-[#8E887C] mt-0.5">
                        {m.players.map((p) => `${p.name} (${p.score.toLocaleString('id-ID')})`).join(' · ')}
                      </div>
                    </div>
                    {me && (
                      <span
                        className={`font-mono font-semibold ${
                          me.eloDelta >= 0 ? 'text-[#10B981]' : 'text-[#E85D4A]'
                        }`}
                      >
                        {me.eloDelta >= 0 ? `+${me.eloDelta}` : me.eloDelta} Elo
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Global Ranking Leaderboard Table */}
      <div className="bg-[#141B18] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#D4A853]" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
                Klasemen Peringkat Global
              </h2>
              <p className="text-xs text-[#B8B2A6]">
                Tingkatan Dan & Elo dihitung berdasarkan posisi akhir dan skor meja Riichi.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-[#8E887C]">
                <th className="py-3.5 px-6 font-medium">Posisi</th>
                <th className="py-3.5 px-4 font-medium">Pemain</th>
                <th className="py-3.5 px-4 font-medium">Tingkat</th>
                <th className="py-3.5 px-4 font-medium text-right">Elo</th>
                <th className="py-3.5 px-4 font-medium text-right">Main</th>
                <th className="py-3.5 px-4 font-medium text-right">Juara #1</th>
                <th className="py-3.5 px-6 font-medium text-right">Total Riichi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {leaderboard.map((p, idx) => {
                const isMe = p.id === profile.id;
                const rate = p.gamesPlayed > 0 ? Math.round((p.firstPlaces / p.gamesPlayed) * 100) : 0;
                return (
                  <tr
                    key={p.id}
                    className={isMe ? 'bg-[#D4A853]/10' : 'hover:bg-white/[0.02]'}
                  >
                    <td className="py-3.5 px-6 font-mono tabular-nums font-bold text-[#D4A853]">
                      #{idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#FAF6EE]">
                      {p.name}
                      {isMe && <span className="ml-2 text-xs text-[#D4A853] font-normal">(Anda)</span>}
                    </td>
                    <td className="py-3.5 px-4 text-[#E5E0D5]">{p.rankTier}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#FAF6EE]">
                      {p.elo}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#B8B2A6]">
                      {p.gamesPlayed}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#10B981]">
                      {p.firstPlaces} ({rate}%)
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums text-[#B8B2A6]">
                      {p.riichiCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
