import React, { useCallback, useEffect, useState } from 'react';
import { LogIn, ShieldCheck, Smartphone, UserPlus } from 'lucide-react';
import type { PlayerProfile } from '../shared/mahjongTypes.ts';

interface AuthGateProps {
  inviteCode: string | null;
  noticeMsg: string | null;
  onAuthenticated: (token: string, profile: PlayerProfile) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  inviteCode,
  noticeMsg,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>('register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminNeedsClaim, setAdminNeedsClaim] = useState<boolean | null>(null);
  const [adminUsername, setAdminUsername] = useState('admin_sesara');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAdminStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/admin-status');
      if (!res.ok) return;
      const data = (await res.json()) as { needsClaim?: boolean; username?: string };
      if (typeof data.needsClaim === 'boolean') {
        setAdminNeedsClaim(data.needsClaim);
      }
      if (data.username) {
        setAdminUsername(data.username);
      }
    } catch {
      // ignore transient network check
    }
  }, []);

  useEffect(() => {
    void fetchAdminStatus();
  }, [fetchAdminStatus]);

  const switchMode = (nextMode: 'login' | 'register' | 'admin') => {
    setMode(nextMode);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    if (nextMode === 'admin') {
      void fetchAdminStatus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'admin' && adminNeedsClaim) {
      if (password.length < 6) {
        setError('Kata sandi admin minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi admin tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let endpoint = '/api/auth/login';
      let body: Record<string, string | undefined>;

      if (mode === 'register') {
        endpoint = '/api/auth/register';
        body = { username, name: displayName || username, password };
      } else if (mode === 'admin') {
        if (adminNeedsClaim) {
          endpoint = '/api/auth/admin-claim';
          body = { password, name: displayName.trim() || undefined };
        } else {
          endpoint = '/api/auth/login';
          body = { username: adminUsername, password };
        }
      } else {
        endpoint = '/api/auth/login';
        body = { username, password };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        token?: string;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.token || !data.profile) {
        setError(data.error ?? 'Gagal memproses akun.');
        if (mode === 'admin') {
          void fetchAdminStatus();
        }
        return;
      }
      onAuthenticated(data.token, data.profile);
    } catch {
      setError('Tidak dapat terhubung ke server Sesara Mahjong.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E1311] text-[#F5F2EB] flex flex-col justify-center px-4 py-8">
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Editorial Brand Intro */}
        <div className="lg:col-span-6 space-y-5">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/mahjong_emblem_master_1796913368619.jpg"
              alt="Lambang Sesara Mahjong"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-[#D4A853]/40"
            />
            <div>
              <h1 className="font-display text-3xl font-bold text-[#FAF6EE]">
                Sesara Mahjong
              </h1>
              <p className="text-xs text-[#D4A853]">
                Riichi Mahjong Online · 1 HP = 1 Pemain
              </p>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#D2CDC2] leading-relaxed">
            Setiap pemain masuk dengan <strong>1 akun unik</strong> di HP masing-masing untuk mengontrol ubin, mendeklarasikan Riichi, atau mengklaim Chi, Pon, dan Kan secara real-time.
          </p>

          <div className="space-y-2.5 text-xs text-[#B8B2A6] border-t border-white/10 pt-4">
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
              <span>
                <strong>Mode Kontroler HP + Layar Pusat:</strong> Buka Meja Pusat di laptop/TV untuk menampilkan papan utama & kode QR, lalu sambungkan hingga 4 HP teman.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
              <span>
                <strong>Mode Online Langsung:</strong> Main dari jarak jauh langsung lewat HP masing-masing dengan matchmaking otomatis dan klasemen Elo.
              </span>
            </div>
          </div>
        </div>

        {/* Right: Auth Card */}
        <div className="lg:col-span-6 bg-[#141B18] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
          {inviteCode && (
            <div className="p-3 rounded-lg bg-[#D4A853]/15 border border-[#D4A853]/40 text-xs text-[#FAF6EE]">
              Anda diundang bergabung ke meja <strong className="font-mono text-[#D4A853]">{inviteCode}</strong>. Masuk atau buat akun pemain untuk langsung masuk ke kursi.
            </div>
          )}

          {noticeMsg && (
            <div className="p-3 rounded-lg bg-[#C83E2B]/15 border border-[#C83E2B]/40 text-xs text-[#F5C2B8]">
              {noticeMsg}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0E1311] rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`min-h-[44px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#D4A853] text-[#111714]'
                  : 'text-[#B8B2A6] hover:text-white'
              }`}
            >
              Buat Akun
            </button>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[44px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#D4A853] text-[#111714]'
                  : 'text-[#B8B2A6] hover:text-white'
              }`}
            >
              Masuk Akun
            </button>
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className={`min-h-[44px] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'admin'
                  ? 'bg-[#D4A853] text-[#111714]'
                  : 'text-[#B8B2A6] hover:text-white'
              }`}
            >
              Admin
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'admin' ? (
              <>
                <div className="p-3.5 rounded-lg bg-[#0E1311] border border-[#D4A853]/30 text-xs space-y-1">
                  <div className="font-semibold text-[#D4A853]">
                    {adminNeedsClaim
                      ? 'Aktivasi Akun Admin (Pertama Kali)'
                      : 'Masuk Panel Pengelola Sesara Mahjong'}
                  </div>
                  <p className="text-[#B8B2A6] leading-relaxed">
                    {adminNeedsClaim
                      ? 'Buat kata sandi baru untuk mengaktifkan akun admin resmi. Setelah diklaim, hanya kata sandi Anda (atau ADMIN_PASSCODE di Secrets) yang dapat mengakses panel Admin.'
                      : 'Masukkan kata sandi Admin Sesara untuk memantau meja aktif dan mengelola akun pemain.'}
                  </p>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <span className="text-[#B8B2A6]">Username Admin</span>
                  <input
                    type="text"
                    readOnly
                    value={adminUsername}
                    className="w-full min-h-[44px] bg-[#0E1311]/70 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm font-mono text-[#D4A853] focus:outline-none cursor-default"
                  />
                </label>

                {adminNeedsClaim && (
                  <label className="block space-y-1.5 text-xs">
                    <span className="text-[#B8B2A6]">Nama Tampilan Admin (opsional)</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Admin Sesara"
                      maxLength={24}
                      className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                    />
                  </label>
                )}

                <label className="block space-y-1.5 text-xs">
                  <span className="text-[#B8B2A6]">
                    {adminNeedsClaim ? 'Buat Kata Sandi Admin (min. 6 karakter)' : 'Kata Sandi Admin'}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={adminNeedsClaim ? 6 : 1}
                    maxLength={64}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                  />
                </label>

                {adminNeedsClaim && (
                  <label className="block space-y-1.5 text-xs">
                    <span className="text-[#B8B2A6]">Ulangi Kata Sandi Admin</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={64}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                    />
                  </label>
                )}
              </>
            ) : (
              <>
                <label className="block space-y-1.5 text-xs">
                  <span className="text-[#B8B2A6]">Username Akun (huruf kecil/angka, tanpa spasi)</span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    placeholder="contoh: andi_sesara"
                    maxLength={20}
                    className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                  />
                </label>

                {mode === 'register' && (
                  <label className="block space-y-1.5 text-xs">
                    <span className="text-[#B8B2A6]">Nama Tampilan di Meja</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="contoh: Andi Pratama"
                      maxLength={24}
                      className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                    />
                  </label>
                )}

                <label className="block space-y-1.5 text-xs">
                  <span className="text-[#B8B2A6]">Kata Sandi / PIN (min. 4 karakter)</span>
                  <input
                    type="password"
                    required
                    minLength={4}
                    maxLength={64}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••"
                    className="w-full min-h-[44px] bg-[#0E1311] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#FAF6EE] placeholder:text-[#6E695F] focus:outline-none focus:border-[#D4A853]"
                  />
                </label>
              </>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-[#C83E2B]/15 border border-[#C83E2B]/40 text-xs text-[#F5C2B8]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {mode === 'admin' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : mode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {submitting
                ? 'Memproses...'
                : mode === 'admin'
                ? adminNeedsClaim
                  ? 'Aktifkan & Masuk sebagai Admin'
                  : 'Masuk sebagai Admin'
                : mode === 'register'
                ? 'Daftar & Masuk sebagai Pemain'
                : 'Masuk ke Sesara Mahjong'}
            </button>

            <p className="text-[11px] text-[#8E887C] text-center">
              Aturan 1 akun per HP: masuk di perangkat baru akan otomatis mengeluarkan sesi di perangkat lama.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
