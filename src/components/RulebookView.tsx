import React, { useState } from 'react';
import type { Tile } from '../shared/mahjongTypes.ts';
import { MahjongTile, getTileLabelId } from './MahjongTile.tsx';

function makeTile(code: string, isRed = false): Tile {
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
  return { id: `guide_${code}${isRed ? 'r' : ''}`, code, suit, rank, isRed };
}

const MAN_TILES = ['1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m'].map((c) => makeTile(c));
const PIN_TILES = ['1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p'].map((c) => makeTile(c));
const SOU_TILES = ['1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s'].map((c) => makeTile(c));
const HONOR_TILES = ['1z', '2z', '3z', '4z', '5z', '6z', '7z'].map((c) => makeTile(c));
const BONUS_TILES = ['1f', '2f', '3f', '4f', '5f', '6f', '7f', '8f'].map((c) => makeTile(c));

export const RulebookView: React.FC = () => {
  const [activeTileInfo, setActiveTileInfo] = useState<string>('Klik salah satu ubin di bawah untuk melihat nama dan fungsinya.');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-12">
      {/* Intro & Visual Showcase */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <p className="text-xs text-[#D4A853] font-medium">
            Panduan Lengkap & Ilustrasi Visual
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FAF6EE] leading-tight text-balance">
            Aturan Resmi Mahjong & Riichi Modern
          </h1>
          <p className="text-sm sm:text-base text-[#D2CDC2] leading-relaxed">
            Mahjong dimainkan oleh 4 orang dengan tujuan menyusun <strong>14 ubin</strong> menjadi{' '}
            <strong>4 set kombinasi</strong> dan <strong>1 pasang (pair)</strong> untuk menang. Setiap pemain memulai dengan 13 ubin, lalu bergiliran berlawanan arah jarum jam mengambil 1 ubin dan membuang 1 ubin yang tidak dibutuhkan.
          </p>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-white/10 bg-[#141B18]">
          <img
            src="/src/assets/images/mahjong_tiles_showcase_1796913367475.jpg"
            alt="Ilustrasi ubin Mahjong tradisional di atas meja kayu"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover min-h-[220px]"
          />
        </div>
      </section>

      {/* Section 1: Jenis Ubin Utama */}
      <section className="space-y-6 border-t border-white/10 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
              01. Jenis Ubin Utama (136 Ubin Riichi + 8 Ubin Bonus Opsional)
            </h2>
            <p className="text-xs text-[#B8B2A6] mt-1">{activeTileInfo}</p>
          </div>
        </div>

        <div className="space-y-5 bg-[#141B18] border border-white/10 rounded-xl p-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#FAF6EE]">
              Ubin Angka — Lingkaran (Dots / Pinzu 1–9)
            </h3>
            <div className="flex flex-wrap gap-2">
              {PIN_TILES.map((t) => (
                <MahjongTile
                  key={t.id}
                  tile={t}
                  size="md"
                  onClick={() => setActiveTileInfo(`${getTileLabelId(t)} — Ubin Lingkaran (Pinzu)`)}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="text-sm font-semibold text-[#FAF6EE]">
              Ubin Angka — Bambu (Bamboo / Souzu 1–9)
            </h3>
            <div className="flex flex-wrap gap-2">
              {SOU_TILES.map((t) => (
                <MahjongTile
                  key={t.id}
                  tile={t}
                  size="md"
                  onClick={() => setActiveTileInfo(`${getTileLabelId(t)} — Ubin Bambu (Souzu)`)}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="text-sm font-semibold text-[#FAF6EE]">
              Ubin Angka — Karakter (Characters / Manzu 1–9)
            </h3>
            <div className="flex flex-wrap gap-2">
              {MAN_TILES.map((t) => (
                <MahjongTile
                  key={t.id}
                  tile={t}
                  size="md"
                  onClick={() => setActiveTileInfo(`${getTileLabelId(t)} — Ubin Karakter (Manzu)`)}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="text-sm font-semibold text-[#FAF6EE]">
              Ubin Spesial (Honor) — 4 Arah Mata Angin & 3 Naga
            </h3>
            <div className="flex flex-wrap gap-2">
              {HONOR_TILES.map((t) => (
                <MahjongTile
                  key={t.id}
                  tile={t}
                  size="md"
                  onClick={() =>
                    setActiveTileInfo(
                      `${getTileLabelId(t)} — Ubin Honor (tidak dapat dibuat Chow/Chi, hanya Pong/Kong/Pair)`
                    )
                  }
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <h3 className="text-sm font-semibold text-[#FAF6EE]">
              Ubin Bonus (Musim & Bunga — Aktifkan di Room Kustom)
            </h3>
            <p className="text-xs text-[#B8B2A6]">
              Saat terambil, ubin musim (春 夏 秋 冬) & bunga (梅 蘭 菊 竹) langsung diletakkan terbuka di samping dan diganti dengan 1 ubin baru dari tumpukan, memberi +1 Han bonus saat menang.
            </p>
            <div className="flex flex-wrap gap-2">
              {BONUS_TILES.map((t) => (
                <MahjongTile
                  key={t.id}
                  tile={t}
                  size="md"
                  onClick={() => setActiveTileInfo(`${getTileLabelId(t)} — Ubin Bonus (+1 Han & tarik pengganti)`)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Bentuk Kombinasi (Set) */}
      <section className="space-y-6 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
            02. Bentuk Kombinasi (4 Set + 1 Pasang = 14 Ubin)
          </h2>
          <p className="text-xs text-[#B8B2A6] mt-1">
            Setiap tangan pemenang wajib membentuk 4 kombinasi set berikut ditambah 1 pasang penutup.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-[#FAF6EE]">Chow / Chi (Urutan 3 Angka)</h3>
            <p className="text-xs text-[#B8B2A6] leading-relaxed">
              Tiga ubin berurutan dengan jenis yang sama (contoh: 2-3-4 Bambu). Jika mengklaim dari buangan lawan, hanya boleh diambil dari pemain tepat di sebelah <strong>kiri</strong> Anda.
            </p>
            <div className="flex gap-1.5 pt-1">
              <MahjongTile tile={makeTile('2s')} size="md" />
              <MahjongTile tile={makeTile('3s')} size="md" />
              <MahjongTile tile={makeTile('4s')} size="md" />
            </div>
          </div>

          <div className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-[#FAF6EE]">Pung / Pong (3 Ubin Kembar Identik)</h3>
            <p className="text-xs text-[#B8B2A6] leading-relaxed">
              Tiga ubin yang sama persis (contoh: tiga ubin Naga Merah). Boleh menyela giliran dengan mengambil buangan dari pemain mana pun di meja.
            </p>
            <div className="flex gap-1.5 pt-1">
              <MahjongTile tile={makeTile('7z')} size="md" />
              <MahjongTile tile={makeTile('7z')} size="md" />
              <MahjongTile tile={makeTile('7z')} size="md" />
            </div>
          </div>

          <div className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-[#FAF6EE]">Kong / Kan (4 Ubin Kembar Identik)</h3>
            <p className="text-xs text-[#B8B2A6] leading-relaxed">
              Empat ubin kembar identik. Pemain langsung menarik 1 ubin pengganti dari dinding mati (Rinshan) dan membuka indikator Dora tambahan.
            </p>
            <div className="flex gap-1.5 pt-1">
              <MahjongTile tile={makeTile('5p')} size="md" />
              <MahjongTile tile={makeTile('5p', true)} size="md" />
              <MahjongTile tile={makeTile('5p')} size="md" />
              <MahjongTile tile={makeTile('5p')} size="md" />
            </div>
          </div>

          <div className="bg-[#141B18] border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-[#FAF6EE]">Pair / Eye (Sepasang Penutup)</h3>
            <p className="text-xs text-[#B8B2A6] leading-relaxed">
              Dua ubin kembar identik sebagai syarat penutup 14 ubin (atau 7 pasang berbeda untuk pola khusus Chiitoitsu).
            </p>
            <div className="flex gap-1.5 pt-1">
              <MahjongTile tile={makeTile('1z')} size="md" />
              <MahjongTile tile={makeTile('1z')} size="md" />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Alur Permainan & Riichi Modern Illustration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border-t border-white/10 pt-8">
        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-white/10 bg-[#141B18]">
          <img
            src="/src/assets/images/mahjong_riichi_illustration_1796913369404.jpg"
            alt="Ilustrasi tangan pemenang Riichi dengan tongkat poin 1000 dan indikator Dora"
            referrerPolicy="no-referrer"
            className="w-full h-auto object-cover"
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
            03. Alur Permainan & Aturan Riichi Modern
          </h2>
          <ol className="space-y-3 text-sm text-[#D2CDC2] leading-relaxed list-decimal list-inside">
            <li>
              <strong>Persiapan:</strong> Seluruh 136 ubin diacak membentuk dinding. Setiap pemain mendapat 13 ubin (Bandar/Timur langsung menarik ubin ke-14). 14 ubin disisihkan sebagai dinding mati dengan 1 indikator <em>Dora</em> terbuka.
            </li>
            <li>
              <strong>Ambil & Buang:</strong> Giliran berjalan berlawanan arah jarum jam (Timur → Selatan → Barat → Utara). Ambil 1 ubin, lalu buang 1 ubin terbuka ke tengah.
            </li>
            <li>
              <strong>Klaim Buangan Lawan:</strong> Prioritas klaim selalu <strong>Ron (Menang) &gt; Pon/Kan &gt; Chi</strong>. Chi hanya dapat diambil dari pemain tepat di sebelah kiri.
            </li>
            <li>
              <strong>Deklarasi Riichi:</strong> Jika tangan masih tertutup (belum Chi/Pon/Daiminkan) dan sudah kurang 1 ubin untuk menang (<em>Tenpai</em>), Anda dapat bertaruh 1.000 poin untuk mendeklarasikan <strong>Riichi</strong> (+1 Han & membuka hadiah <em>Uradora</em> jika menang!).
            </li>
            <li>
              <strong>Syarat Yaku & Furiten:</strong> Dalam Riichi Modern, tangan harus memiliki minimal <strong>1 Yaku</strong> (pola sah) untuk menang. Jika salah satu ubin tunggu sudah pernah Anda buang sendiri, Anda terkena <strong>Furiten</strong> dan hanya boleh menang lewat <em>Tsumo</em> (tarikan sendiri), bukan <em>Ron</em>.
            </li>
          </ol>
        </div>
      </section>

      {/* Section 4: Tabel Yaku Populer */}
      <section className="space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-bold text-[#FAF6EE]">
          04. Daftar Pola Kemenangan (Yaku) Populer
        </h2>
        <div className="bg-[#141B18] border border-white/10 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[#8E887C]">
                <th className="py-3 px-5 font-medium">Nama Yaku</th>
                <th className="py-3 px-4 font-medium">Nilai</th>
                <th className="py-3 px-5 font-medium">Penjelasan Singkat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-[#E5E0D5]">
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Riichi (立直)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">1 Han (Tertutup)</td>
                <td className="py-3 px-5">Deklarasi Tenpai tertutup dengan menaruh tongkat 1.000 poin.</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Tanyao (断么九)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">1 Han</td>
                <td className="py-3 px-5">Seluruh 14 ubin hanya angka 2 hingga 8 (tanpa angka 1, 9, atau Honor).</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Yakuhai (役牌)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">1 Han / set</td>
                <td className="py-3 px-5">Triplet (Pong/Kan) Naga (Putih/Hijau/Merah), Angin Kursi, atau Angin Ronde.</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Pinfu (平和)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">1 Han (Tertutup)</td>
                <td className="py-3 px-5">4 urutan (Chi), pair bukan Yakuhai, dan tunggu dua sisi (contoh: 4-5 tunggu 3/6).</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Toitoi (対々和)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">2 Han</td>
                <td className="py-3 px-5">Seluruh 4 set berupa triplet/quad (Pong/Kan) ditambah 1 pasang.</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Chiitoitsu (七対子)</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">2 Han (Tertutup)</td>
                <td className="py-3 px-5">Tujuh pasang ubin kembar yang berbeda-beda.</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Honitsu / Chinitsu</td>
                <td className="py-3 px-4 font-mono text-[#D4A853]">3 / 6 Han</td>
                <td className="py-3 px-5">Semua ubin berasal dari satu jenis angka saja (+ Honor untuk Honitsu).</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-semibold text-[#FAF6EE]">Yakuman (Kokushi, Daisangen, Suuankou)</td>
                <td className="py-3 px-4 font-mono text-[#E85D4A]">13 Han (Limit)</td>
                <td className="py-3 px-5">Pola langka bernilai maksimal 32.000 poin (48.000 jika Bandar).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
