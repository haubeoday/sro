export interface FgwDungeonDef {
  star: number;
  name: string;
  reqLevel: number;
  holeTemplateId: string;
  mobLevel: number;
  bossName: string;
  talismanDropChance: number;
  advElixirChance: number;
  description: string;
}

export const FGW_DUNGEONS: FgwDungeonDef[] = [
  {
    star: 1,
    name: 'Làng Togui Bị Lãng Quên (1★)',
    reqLevel: 25,
    holeTemplateId: 'dim_hole_1',
    mobLevel: 38,
    bossName: 'Tù Trưởng Togui Cổ Đại',
    talismanDropChance: 0.45,
    advElixirChance: 0.15,
    description: '4 ải quái Togui + Rương Kho Báu + Boss cuối. Rớt Bùa Cổ & Đồ SOS/SOM.',
  },
  {
    star: 2,
    name: 'Xác Tàu Đắm Đại Dương (2★)',
    reqLevel: 55,
    holeTemplateId: 'dim_hole_2',
    mobLevel: 68,
    bossName: 'Hải Tặc Vương Sereness',
    talismanDropChance: 0.65,
    advElixirChance: 0.3,
    description: '4 ải Thủy Thủ Bóng Ma + Rương Báu + Sereness. Tỉ lệ cao rớt Bùa Cổ & Dược Nâng Cao A.',
  },
  {
    star: 3,
    name: 'Hỏa Diệm Sơn (Flame Mountain 3★)',
    reqLevel: 80,
    holeTemplateId: 'dim_hole_3',
    mobLevel: 92,
    bossName: 'Ma Vương Hỏa Diệm',
    talismanDropChance: 0.85,
    advElixirChance: 0.5,
    description: '4 ải Viêm Ma dày đặc + Rương Thần + Boss Hỏa Diệm. Săn Bùa Cổ & Dược Bậc A/B.',
  },
  {
    star: 4,
    name: 'Hỏa Diệm Sơn Cực Hạn (4★)',
    reqLevel: 95,
    holeTemplateId: 'dim_hole_4',
    mobLevel: 112,
    bossName: 'Hỏa Đế Cổ Đại',
    talismanDropChance: 1.0,
    advElixirChance: 0.8,
    description: 'Chắc chắn 100% rớt Bùa Cổ chưa sở hữu + Dược Nâng Cao Bậc B (+2) & Đồ SUN!',
  },
];

export interface ArenaModeDef {
  id: '1v1' | '4v4';
  name: string;
  desc: string;
  enemyCount: number;
  allyCount: number;
  coinReward: number;
  goldReward: number;
}

export const ARENA_MODES: ArenaModeDef[] = [
  {
    id: '1v1',
    name: 'Tỷ Võ Đơn Đấu (1v1)',
    desc: 'So tài trực tiếp với Anh Hùng AI sử dụng combo chiêu thức thật (Đại Đao / Kiếm Khiên / Pháp Sư).',
    enemyCount: 1,
    allyCount: 0,
    coinReward: 15,
    goldReward: 25000,
  },
  {
    id: '4v4',
    name: 'Đấu Trường Đồng Đội (4v4)',
    desc: 'Chiến đấu cùng 3 đồng đội AI chống lại đội 4 cao thủ AI để nhận thưởng lớn Xu Đấu Trường!',
    enemyCount: 4,
    allyCount: 3,
    coinReward: 40,
    goldReward: 80000,
  },
];

export interface FortressDef {
  townId: string;
  name: string;
  recLevel: number;
  gateHp: number;
  towerHp: number;
  heartHp: number;
  dailyTaxGold: number;
}

export const FORTRESS_LIST: FortressDef[] = [
  {
    townId: 'T1',
    name: 'Pháo Đài Trường An (Jangan Fortress)',
    recLevel: 40,
    gateHp: 85000,
    towerHp: 65000,
    heartHp: 140000,
    dailyTaxGold: 150000,
  },
  {
    townId: 'T2',
    name: 'Pháo Đài Đôn Hoàng (Bandit Fortress)',
    recLevel: 70,
    gateHp: 420000,
    towerHp: 320000,
    heartHp: 750000,
    dailyTaxGold: 450000,
  },
  {
    townId: 'T3',
    name: 'Pháo Đài Hòa Điền (Hotan Fortress)',
    recLevel: 95,
    gateHp: 1600000,
    towerHp: 1200000,
    heartHp: 2800000,
    dailyTaxGold: 1250000,
  },
];
