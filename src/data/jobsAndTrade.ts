import { JobType } from '../types/game';

export interface TradeGoodDef {
  id: string;
  name: string;
  originTownId: string;
  icon: string;
  buyPrice: number;
}

export const TRADE_GOODS: TradeGoodDef[] = [
  { id: 'silk_jangan', name: 'Tơ Lụa Trường An', originTownId: 'T1', icon: '🧵', buyPrice: 400 },
  { id: 'porcelain_jangan', name: 'Gốm Sứ Cung Đình', originTownId: 'T1', icon: '🏺', buyPrice: 550 },
  { id: 'tea_donwhang', name: 'Trà Cổ Đôn Hoàng', originTownId: 'T2', icon: '🍵', buyPrice: 650 },
  { id: 'spice_donwhang', name: 'Gia Vị Tây Vực', originTownId: 'T2', icon: '🌶️', buyPrice: 700 },
  { id: 'jade_hotan', name: 'Ngọc Bích Hòa Điền', originTownId: 'T3', icon: '🟢', buyPrice: 950 },
  { id: 'carpet_hotan', name: 'Thảm Ba Tư Hoàng Gia', originTownId: 'T3', icon: '🧶', buyPrice: 1100 },
];

export interface TradeStarConfig {
  stars: number;
  label: string;
  goodsCapacity: number;
  profitMult: number; // 2.0 to 5.0 (200% - 500%)
  ambushWaves: number;
  thievesPerWave: number;
  jobExpBase: number;
}

export const TRADE_STAR_CONFIGS: TradeStarConfig[] = [
  { stars: 1, label: '1 Sao (An Toàn)', goodsCapacity: 10, profitMult: 2.0, ambushWaves: 1, thievesPerWave: 2, jobExpBase: 350 },
  { stars: 2, label: '2 Sao (Vừa Phải)', goodsCapacity: 20, profitMult: 2.6, ambushWaves: 2, thievesPerWave: 3, jobExpBase: 850 },
  { stars: 3, label: '3 Sao (Nguy Hiểm)', goodsCapacity: 35, profitMult: 3.4, ambushWaves: 3, thievesPerWave: 4, jobExpBase: 1800 },
  { stars: 4, label: '4 Sao (Huyết Chiến)', goodsCapacity: 55, profitMult: 4.2, ambushWaves: 4, thievesPerWave: 5, jobExpBase: 3600 },
  { stars: 5, label: '5 Sao (Đại Thương Gia)', goodsCapacity: 80, profitMult: 5.0, ambushWaves: 5, thievesPerWave: 6, jobExpBase: 7200 },
];

export const JOB_RANKS: Record<JobType, string[]> = {
  none: ['Chưa Gia Nhập'],
  trader: [
    'Thương Tập Sự (Cấp 1)',
    'Tiểu Thương (Cấp 2)',
    'Thương Gia (Cấp 3)',
    'Phú Hộ Tơ Lụa (Cấp 4)',
    'Đại Thương Nhân (Cấp 5)',
    'Thương Hội Trưởng (Cấp 6)',
    'Thiên Hạ Đệ Nhất Phú Hào (Cấp 7)',
  ],
  hunter: [
    'Tân Binh Bảo Tiêu (Cấp 1)',
    'Tiêu Sư (Cấp 2)',
    'Hộ Vệ Thương Lộ (Cấp 3)',
    'Tổng Tiêu Đầu (Cấp 4)',
    'Thần Ưng Bảo Tiêu (Cấp 5)',
    'Thống Lĩnh Bảo Tiêu (Cấp 6)',
    'Thiên Hạ Đệ Nhất Tiêu Vương (Cấp 7)',
  ],
  thief: [
    'Lục Lâm Tiểu Tặc (Cấp 1)',
    'Sơn Tặc Sa Mạc (Cấp 2)',
    'Hắc Đạo Đầu Lĩnh (Cấp 3)',
    'Đoạt Mệnh Đạo Tặc (Cấp 4)',
    'Huyết Lang Tặc Tướng (Cấp 5)',
    'Hắc Phong Trại Chủ (Cấp 6)',
    'Thiên Hạ Đệ Nhất Đạo Vương (Cấp 7)',
  ],
};

export const JOB_LABELS: Record<JobType, { name: string; color: string; icon: string }> = {
  none: { name: 'Tự Do', color: '#94a3b8', icon: '⚖️' },
  trader: { name: 'Thương Nhân (Trader)', color: '#fbbf24', icon: '🐪' },
  hunter: { name: 'Bảo Tiêu (Hunter)', color: '#38bdf8', icon: '🛡️' },
  thief: { name: 'Đạo Tặc (Thief)', color: '#ef4444', icon: '🗡️' },
};

export function getJobRankTitle(job: JobType, jobLevel: number): string {
  const arr = JOB_RANKS[job] || JOB_RANKS.none;
  return arr[Math.max(0, Math.min(arr.length - 1, jobLevel - 1))];
}
