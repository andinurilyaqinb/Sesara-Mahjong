import React from 'react';
import type { Tile } from '../shared/mahjongTypes.ts';

interface MahjongTileProps {
  tile?: Tile;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  rotated?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  isDora?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<MahjongTileProps['size']>, string> = {
  xs: 'w-6 h-8 rounded-[3px]',
  sm: 'w-8 h-11 rounded-[4px]',
  md: 'w-11 h-15 rounded-[6px]',
  lg: 'w-12 h-16 sm:w-14 sm:h-[76px] rounded-[7px]',
};

const MAN_KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WIND_KANJI = ['', '東', '南', '西', '北'];
const WIND_LATIN = ['', 'E', 'S', 'W', 'N'];
const FLOWER_SYMBOLS = ['', '春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];

export function getTileLabelId(tile: Tile): string {
  if (tile.suit === 'man') return `${tile.rank} Karakter${tile.isRed ? ' (Merah)' : ''}`;
  if (tile.suit === 'pin') return `${tile.rank} Lingkaran${tile.isRed ? ' (Merah)' : ''}`;
  if (tile.suit === 'sou') return `${tile.rank} Bambu${tile.isRed ? ' (Merah)' : ''}`;
  if (tile.suit === 'wind') {
    const names = ['', 'Angin Timur', 'Angin Selatan', 'Angin Barat', 'Angin Utara'];
    return names[tile.rank] ?? 'Angin';
  }
  if (tile.suit === 'dragon') {
    const names = ['', '', '', '', '', 'Naga Putih', 'Naga Hijau', 'Naga Merah'];
    return names[tile.rank] ?? 'Naga';
  }
  return `Bunga/Musim ${FLOWER_SYMBOLS[tile.rank] ?? tile.rank}`;
}

function renderPinDots(rank: number, isRed?: boolean): React.ReactNode {
  const red = '#C83E2B';
  const blue = '#1E3A6D';
  const green = '#146C43';

  const dotPositions: Record<number, { cx: number; cy: number; r: number; fill: string }[]> = {
    1: [
      { cx: 32, cy: 44, r: 17, fill: isRed ? red : blue },
      { cx: 32, cy: 44, r: 10, fill: red },
      { cx: 32, cy: 44, r: 4, fill: '#FAF6EE' },
    ],
    2: [
      { cx: 32, cy: 25, r: 9.5, fill: isRed ? red : green },
      { cx: 32, cy: 63, r: 9.5, fill: isRed ? red : blue },
    ],
    3: [
      { cx: 18, cy: 21, r: 8, fill: isRed ? red : blue },
      { cx: 32, cy: 44, r: 8, fill: red },
      { cx: 46, cy: 67, r: 8, fill: isRed ? red : green },
    ],
    4: [
      { cx: 20, cy: 26, r: 8.5, fill: isRed ? red : blue },
      { cx: 44, cy: 26, r: 8.5, fill: isRed ? red : green },
      { cx: 20, cy: 62, r: 8.5, fill: isRed ? red : green },
      { cx: 44, cy: 62, r: 8.5, fill: isRed ? red : blue },
    ],
    5: [
      { cx: 18, cy: 23, r: 7.5, fill: isRed ? red : blue },
      { cx: 46, cy: 23, r: 7.5, fill: isRed ? red : green },
      { cx: 32, cy: 44, r: 7.5, fill: red },
      { cx: 18, cy: 65, r: 7.5, fill: isRed ? red : green },
      { cx: 46, cy: 65, r: 7.5, fill: isRed ? red : blue },
    ],
    6: [
      { cx: 20, cy: 21, r: 7.2, fill: isRed ? red : green },
      { cx: 44, cy: 21, r: 7.2, fill: isRed ? red : green },
      { cx: 20, cy: 46, r: 7.2, fill: red },
      { cx: 44, cy: 46, r: 7.2, fill: red },
      { cx: 20, cy: 67, r: 7.2, fill: red },
      { cx: 44, cy: 67, r: 7.2, fill: red },
    ],
    7: [
      { cx: 17, cy: 19, r: 6.4, fill: isRed ? red : green },
      { cx: 32, cy: 26, r: 6.4, fill: isRed ? red : green },
      { cx: 47, cy: 33, r: 6.4, fill: isRed ? red : green },
      { cx: 20, cy: 52, r: 6.8, fill: red },
      { cx: 44, cy: 52, r: 6.8, fill: red },
      { cx: 20, cy: 70, r: 6.8, fill: red },
      { cx: 44, cy: 70, r: 6.8, fill: red },
    ],
    8: [
      { cx: 20, cy: 18, r: 6.5, fill: isRed ? red : blue },
      { cx: 44, cy: 18, r: 6.5, fill: isRed ? red : blue },
      { cx: 20, cy: 36, r: 6.5, fill: isRed ? red : blue },
      { cx: 44, cy: 36, r: 6.5, fill: isRed ? red : blue },
      { cx: 20, cy: 54, r: 6.5, fill: isRed ? red : blue },
      { cx: 44, cy: 54, r: 6.5, fill: isRed ? red : blue },
      { cx: 20, cy: 72, r: 6.5, fill: isRed ? red : blue },
      { cx: 44, cy: 72, r: 6.5, fill: isRed ? red : blue },
    ],
    9: [
      { cx: 16, cy: 20, r: 6.2, fill: isRed ? red : green },
      { cx: 32, cy: 20, r: 6.2, fill: isRed ? red : green },
      { cx: 48, cy: 20, r: 6.2, fill: isRed ? red : green },
      { cx: 16, cy: 44, r: 6.2, fill: red },
      { cx: 32, cy: 44, r: 6.2, fill: red },
      { cx: 48, cy: 44, r: 6.2, fill: red },
      { cx: 16, cy: 68, r: 6.2, fill: isRed ? red : blue },
      { cx: 32, cy: 68, r: 6.2, fill: isRed ? red : blue },
      { cx: 48, cy: 68, r: 6.2, fill: isRed ? red : blue },
    ],
  };

  const dots = dotPositions[rank] ?? [];
  return (
    <g>
      {dots.map((d, idx) => (
        <g key={idx}>
          <circle cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          {rank !== 1 && (
            <>
              <circle cx={d.cx} cy={d.cy} r={d.r * 0.56} fill="none" stroke="#FAF6EE" strokeWidth="1.2" />
              <circle cx={d.cx} cy={d.cy} r={d.r * 0.22} fill="#FAF6EE" />
            </>
          )}
        </g>
      ))}
    </g>
  );
}

function renderBambooStalk(x: number, y: number, h: number, color: string): React.ReactNode {
  return (
    <g key={`${x}_${y}`}>
      <rect x={x - 3} y={y} width={6} height={h} rx={2.5} fill={color} />
      <line x1={x - 3.5} y1={y + h * 0.5} x2={x + 3.5} y2={y + h * 0.5} stroke="#FAF6EE" strokeWidth="1.6" />
      <line x1={x} y1={y + 2} x2={x} y2={y + h - 2} stroke="#FAF6EE" strokeWidth="1" opacity="0.6" />
    </g>
  );
}

function renderSouzu(rank: number, isRed?: boolean): React.ReactNode {
  const green = isRed ? '#C83E2B' : '#146C43';
  const red = '#C83E2B';
  const blue = isRed ? '#C83E2B' : '#1E3A6D';

  if (rank === 1) {
    // Stylized jade & crimson peacock crest
    return (
      <g>
        <circle cx="32" cy="46" r="16" fill="#E8F0EA" stroke={green} strokeWidth="2" />
        <path d="M32 24 C25 31, 22 42, 32 58 C42 42, 39 31, 32 24 Z" fill={green} />
        <path d="M32 30 C28 36, 28 45, 32 54 C36 45, 36 36, 32 30 Z" fill={red} />
        <circle cx="32" cy="27" r="4" fill={blue} />
        <path d="M20 56 Q32 68 44 56" fill="none" stroke={green} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    );
  }

  const layouts: Record<number, { x: number; y: number; h: number; c: string }[]> = {
    2: [
      { x: 32, y: 18, h: 22, c: green },
      { x: 32, y: 48, h: 22, c: green },
    ],
    3: [
      { x: 32, y: 17, h: 22, c: green },
      { x: 21, y: 47, h: 22, c: green },
      { x: 43, y: 47, h: 22, c: green },
    ],
    4: [
      { x: 21, y: 18, h: 22, c: green },
      { x: 43, y: 18, h: 22, c: green },
      { x: 21, y: 48, h: 22, c: green },
      { x: 43, y: 48, h: 22, c: green },
    ],
    5: [
      { x: 18, y: 18, h: 22, c: green },
      { x: 46, y: 18, h: 22, c: green },
      { x: 32, y: 33, h: 22, c: red },
      { x: 18, y: 48, h: 22, c: green },
      { x: 46, y: 48, h: 22, c: green },
    ],
    6: [
      { x: 19, y: 18, h: 22, c: green },
      { x: 32, y: 18, h: 22, c: green },
      { x: 45, y: 18, h: 22, c: green },
      { x: 19, y: 48, h: 22, c: green },
      { x: 32, y: 48, h: 22, c: green },
      { x: 45, y: 48, h: 22, c: green },
    ],
    7: [
      { x: 32, y: 13, h: 17, c: red },
      { x: 19, y: 34, h: 17, c: green },
      { x: 32, y: 34, h: 17, c: green },
      { x: 45, y: 34, h: 17, c: green },
      { x: 19, y: 55, h: 17, c: green },
      { x: 32, y: 55, h: 17, c: green },
      { x: 45, y: 55, h: 17, c: green },
    ],
    8: [
      { x: 16, y: 18, h: 21, c: green },
      { x: 26, y: 18, h: 21, c: green },
      { x: 38, y: 18, h: 21, c: green },
      { x: 48, y: 18, h: 21, c: green },
      { x: 16, y: 48, h: 21, c: green },
      { x: 26, y: 48, h: 21, c: green },
      { x: 38, y: 48, h: 21, c: green },
      { x: 48, y: 48, h: 21, c: green },
    ],
    9: [
      { x: 18, y: 13, h: 17, c: red },
      { x: 32, y: 13, h: 17, c: blue },
      { x: 46, y: 13, h: 17, c: green },
      { x: 18, y: 34, h: 17, c: red },
      { x: 32, y: 34, h: 17, c: blue },
      { cx: 0, x: 46, y: 34, h: 17, c: green } as unknown as { x: number; y: number; h: number; c: string },
      { x: 18, y: 55, h: 17, c: red },
      { x: 32, y: 55, h: 17, c: blue },
      { x: 46, y: 55, h: 17, c: green },
    ],
  };

  return <g>{(layouts[rank] ?? []).map((s) => renderBambooStalk(s.x, s.y, s.h, s.c))}</g>;
}

export const MahjongTile: React.FC<MahjongTileProps> = ({
  tile,
  faceDown = false,
  size = 'md',
  rotated = false,
  selected = false,
  highlighted = false,
  isDora = false,
  dimmed = false,
  onClick,
  title,
}) => {
  const sizeClass = SIZE_CLASSES[size];

  if (faceDown || !tile) {
    return (
      <div
        className={`${sizeClass} relative shrink-0 select-none bg-[#1B5E42] border border-[#0D3826] shadow-[0_3px_0_#0D3826,0_4px_8px_rgba(0,0,0,0.45)] ${
          rotated ? 'rotate-90 mx-1.5' : ''
        }`}
        aria-hidden="true"
      >
        <div className="absolute inset-1 rounded-[3px] border border-[#D4A853]/30 bg-gradient-to-br from-[#237453] to-[#154A33]" />
      </div>
    );
  }

  const interactive = Boolean(onClick);
  const cornerLabel =
    tile.suit === 'man'
      ? `${tile.rank}m`
      : tile.suit === 'pin'
      ? `${tile.rank}p`
      : tile.suit === 'sou'
      ? `${tile.rank}s`
      : tile.suit === 'wind'
      ? WIND_LATIN[tile.rank]
      : tile.suit === 'flower'
      ? `F${tile.rank}`
      : '';

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={onClick}
      title={title ?? getTileLabelId(tile)}
      className={`${sizeClass} relative shrink-0 select-none text-left transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-[#D4A853] ${
        interactive ? 'cursor-pointer hover:-translate-y-1.5 active:translate-y-0' : 'cursor-default'
      } ${selected ? '-translate-y-2.5 ring-2 ring-[#D4A853]' : ''} ${
        highlighted ? 'ring-2 ring-[#E85D4A]' : ''
      } ${dimmed ? 'opacity-45' : ''} ${rotated ? 'rotate-90 mx-2' : ''} bg-[#FAF6EE] border ${
        tile.isRed ? 'border-[#C83E2B]/60' : 'border-[#D5CCB8]'
      } shadow-[0_3px_0_#C7BDAA,0_4px_8px_rgba(0,0,0,0.38)]`}
    >
      {/* Subtle ivory inner highlight */}
      <div className="absolute inset-0.5 rounded-[4px] bg-gradient-to-b from-white/70 to-[#F2EBD9]/50 pointer-events-none" />

      {/* Top-left subtle corner index for fast recognition */}
      {cornerLabel && size !== 'xs' && (
        <span
          className={`absolute top-0.5 left-1 text-[9px] leading-none font-mono font-semibold pointer-events-none ${
            tile.isRed ? 'text-[#C83E2B]' : 'text-[#5A5346]/75'
          }`}
        >
          {cornerLabel}
        </span>
      )}

      {/* Dora or Red Five indicator dot */}
      {(isDora || tile.isRed) && (
        <span
          className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full pointer-events-none ${
            tile.isRed ? 'bg-[#C83E2B]' : 'bg-[#D4A853]'
          }`}
        />
      )}

      <svg viewBox="0 0 64 88" className="w-full h-full relative z-10">
        {tile.suit === 'man' && (
          <g>
            <text
              x="32"
              y="38"
              textAnchor="middle"
              fontSize="28"
              fontWeight="700"
              fill={tile.isRed ? '#C83E2B' : '#1E252B'}
              fontFamily="serif"
            >
              {MAN_KANJI[tile.rank]}
            </text>
            <text
              x="32"
              y="72"
              textAnchor="middle"
              fontSize="24"
              fontWeight="700"
              fill="#C83E2B"
              fontFamily="serif"
            >
              萬
            </text>
          </g>
        )}

        {tile.suit === 'pin' && renderPinDots(tile.rank, tile.isRed)}

        {tile.suit === 'sou' && renderSouzu(tile.rank, tile.isRed)}

        {tile.suit === 'wind' && (
          <text
            x="32"
            y="57"
            textAnchor="middle"
            fontSize="36"
            fontWeight="700"
            fill="#1D2B3A"
            fontFamily="serif"
          >
            {WIND_KANJI[tile.rank]}
          </text>
        )}

        {tile.suit === 'dragon' && tile.rank === 5 && (
          <rect
            x="14"
            y="18"
            width="36"
            height="52"
            rx="4"
            fill="none"
            stroke="#1E3A6D"
            strokeWidth="3.2"
          />
        )}

        {tile.suit === 'dragon' && tile.rank === 6 && (
          <text
            x="32"
            y="58"
            textAnchor="middle"
            fontSize="36"
            fontWeight="700"
            fill="#146C43"
            fontFamily="serif"
          >
            發
          </text>
        )}

        {tile.suit === 'dragon' && tile.rank === 7 && (
          <text
            x="32"
            y="58"
            textAnchor="middle"
            fontSize="36"
            fontWeight="700"
            fill="#C83E2B"
            fontFamily="serif"
          >
            中
          </text>
        )}

        {tile.suit === 'flower' && (
          <g>
            <circle cx="32" cy="44" r="20" fill="#FDF2F4" stroke="#B5495B" strokeWidth="1.8" />
            <text
              x="32"
              y="54"
              textAnchor="middle"
              fontSize="26"
              fontWeight="700"
              fill={tile.rank <= 4 ? '#B5495B' : '#146C43'}
              fontFamily="serif"
            >
              {FLOWER_SYMBOLS[tile.rank]}
            </text>
          </g>
        )}
      </svg>
    </button>
  );
};
