import { GameDifficulty, MonsterGrade, MonsterTemplate } from '../types/game';

export const DIFFICULTY_CONFIG: Record<
  GameDifficulty,
  { id: GameDifficulty; label: string; icon: string; color: string; desc: string; mobHpMult: number; expMult: number; dropMult: number }
> = {
  easy: {
    id: 'easy',
    label: 'Dễ',
    icon: '🌿',
    color: '#4ade80',
    desc: 'Quái −30% HP • Trải nghiệm cốt truyện nhẹ nhàng',
    mobHpMult: 0.7,
    expMult: 1.0,
    dropMult: 1.0,
  },
  normal: {
    id: 'normal',
    label: 'Thường',
    icon: '⚔️',
    color: '#fbbf24',
    desc: 'Chuẩn 100% Con Đường Tơ Lụa (Mặc định)',
    mobHpMult: 1.0,
    expMult: 1.0,
    dropMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: 'Khó',
    icon: '🔥',
    color: '#f87171',
    desc: 'Quái +50% HP • EXP ×1,2 • Rơi đồ ×1,3',
    mobHpMult: 1.5,
    expMult: 1.2,
    dropMult: 1.3,
  },
};

export function formatRespawnDuration(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins > 0) return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
  return `${secs} giây`;
}

export const MONSTER_GRADE_CONFIG: Record<
  MonsterGrade,
  {
    label: string;
    shortBadge: string;
    color: string;
    scale: number;
    hpMult: number;
    atkMult: number;
    expMult: number;
    spMult: number;
    goldMult: number;
    rareDropMult: number;
  }
> = {
  general: { label: 'Thường', shortBadge: '', color: '#e5e7eb', scale: 1.0, hpMult: 1, atkMult: 1, expMult: 1, spMult: 1, goldMult: 1, rareDropMult: 1 },
  champion: { label: 'Thủ Lĩnh', shortBadge: 'Thủ Lĩnh', color: '#38bdf8', scale: 1.25, hpMult: 16.0, atkMult: 1.25, expMult: 3.5, spMult: 3.5, goldMult: 3.5, rareDropMult: 3.5 },
  giant: { label: 'Khổng Lồ', shortBadge: 'Khổng Lồ', color: '#ef4444', scale: 1.75, hpMult: 30.0, atkMult: 1.45, expMult: 15, spMult: 15, goldMult: 13, rareDropMult: 16 },
  party: { label: 'Nhóm', shortBadge: '⚔️ Nhóm', color: '#c084fc', scale: 1.18, hpMult: 18.0, atkMult: 1.35, expMult: 7, spMult: 7, goldMult: 6, rareDropMult: 5 },
  giant_party: { label: 'Khổng Lồ Nhóm', shortBadge: '⚔️ Khổng Lồ Nhóm', color: '#f97316', scale: 1.95, hpMult: 36.0, atkMult: 1.65, expMult: 26, spMult: 28, goldMult: 26, rareDropMult: 28 },
  elite: { label: 'Tinh Anh', shortBadge: 'Tinh Anh', color: '#facc15', scale: 1.3, hpMult: 22.0, atkMult: 1.35, expMult: 6, spMult: 6, goldMult: 5.5, rareDropMult: 6 },
  unique: { label: 'Độc Nhất (Unique)', shortBadge: '👑 UNIQUE', color: '#fbbf24', scale: 2.25, hpMult: 1, atkMult: 1, expMult: 1, spMult: 1, goldMult: 1, rareDropMult: 50 },
};

function makeMob(
  id: string,
  name: string,
  level: number,
  zoneIds: string[],
  shape: MonsterTemplate['shape'],
  color: string,
  accentColor: string,
  aggressive = false
): MonsterTemplate {
  // Unified Lv1 -> Lv120 curve: preserves exact Phase 3 Lv1-10 pacing while scaling smoothly with Degree D1..D12
  const earlyScale = Math.pow(1.068, level - 1);
  const earlyAtkMult =
    level <= 10
      ? 2.15 - ((level - 1) / 9) * 0.2
      : level < 18
      ? 1.95 - ((level - 10) / 8) * 0.95
      : 1.0;

  let baseHp: number;
  if (level <= 10) {
    baseHp = Math.round(95 * earlyScale * (1 + level * 0.08));
  } else {
    const degF = 1 + (level - 1) * 0.095;
    const ramp = level <= 20 ? 0.62 + ((level - 10) / 10) * 0.56 : level <= 75 ? 1.18 : Math.max(1.0, 1.18 - ((level - 75) / 45) * 0.18);
    baseHp = Math.round(585 * Math.pow(1.485, degF - 1.85) * (1 + (level - 10) * 0.011) * ramp);
  }

  let basePhyAtk: number;
  let baseMagAtk: number;
  if (level <= 15) {
    basePhyAtk = Math.round(11 * earlyScale * (1 + level * 0.025) * earlyAtkMult);
    baseMagAtk = Math.round(10 * earlyScale * (1 + level * 0.025) * earlyAtkMult);
  } else {
    const scaledAtk = (22 + level * 8.4) * (1 + Math.pow(level / 100, 1.35) * 0.45);
    basePhyAtk = Math.round(scaledAtk);
    baseMagAtk = Math.round(scaledAtk * 0.94);
  }

  const baseDef = Math.round(6 + level * 10.5 + Math.pow(level, 1.35) * 0.6);

  return {
    id,
    name,
    level,
    zoneIds,
    color,
    accentColor,
    shape,
    radius: level > 85 ? 23 : level > 40 ? 20 : 18,
    baseHp,
    basePhyAtk,
    baseMagAtk,
    basePhyDef: baseDef,
    baseMagDef: baseDef,
    moveSpeed: 92 + Math.min(55, level * 0.45),
    attackRange: shape === 'bandit' || shape === 'serpent' || shape === 'ghost' || shape === 'wasp' ? 125 : 64,
    attackSpeed: 0.72,
    aggroRange: aggressive ? 235 : 140,
    expReward: Math.round(38 * Math.pow(1.072, level - 1) * (1 + level * 0.05)),
    spExpReward: Math.round(62 * Math.pow(1.045, level - 1)),
    goldMin: Math.round(28 * Math.pow(1.06, level - 1)),
    goldMax: Math.round(58 * Math.pow(1.06, level - 1)),
    aggressive,
  };
}

export const MONSTER_TEMPLATES: MonsterTemplate[] = [
  // ==================== MAP 1: TRƯỜNG AN — JANGAN (LV 1 – LV 20 STRICT CAP!) ====================
  // 1. Cánh Đồng Cổng Đông (K1: Lv 1–3)
  makeMob('mangyang', 'Cỏ Độc (Mangyang)', 1, ['K1'], 'slime', '#4ade80', '#166534', false),
  makeMob('small_eye_ghost', 'Quỷ Mắt Nhỏ (Small-Eye Ghost)', 2, ['K1'], 'ghost', '#a78bfa', '#fef08a', false),
  makeMob('big_eye_ghost', 'Quỷ Mắt To (Big-Eye Ghost)', 3, ['K1'], 'ghost', '#818cf8', '#f97316', false),

  // 2. Thảo Nguyên Cổng Nam (K2: Lv 4–7)
  makeMob('weasel', 'Chồn Hoang (Weasel)', 4, ['K2'], 'beast', '#d97706', '#78350f', false),
  makeMob('old_weasel', 'Chồn Già (Old Weasel)', 5, ['K2'], 'beast', '#92400e', '#451a03', false),
  makeMob('water_ghost_slave', 'Thủy Quỷ Nô (Water Ghost Slave)', 6, ['K2'], 'ghost', '#38bdf8', '#0c4a6e', true),
  makeMob('broken_stone_ghost', 'Thạch Quỷ Vỡ (Broken Stone Ghost)', 7, ['K2'], 'golem', '#a8a29e', '#57534e', false),

  // 3. Bãi Đá & Trại Lục Lâm Cổng Tây (K3: Lv 8–12)
  makeMob('stone_ghost', 'Thạch Quỷ (Stone Ghost)', 8, ['K3'], 'golem', '#78716c', '#292524', false),
  makeMob('bandit_archer', 'Cung Thủ Lục Lâm (Bandit Archer)', 10, ['K3'], 'bandit', '#15803d', '#14532d', true),
  makeMob('river_bandit', 'Đạo Tặc Bờ Sông (Bandit)', 11, ['K3'], 'bandit', '#b45309', '#78350f', true),
  makeMob('bandit_subordinate', 'Tiểu Đội Trưởng Lục Lâm', 12, ['K3'], 'bandit', '#dc2626', '#450a0a', true),

  // 4. Rừng Trúc & Đồi Hổ Cổng Bắc (K4: Lv 13–16)
  makeMob('young_tiger', 'Hổ Non (Young Tiger)', 13, ['K4'], 'beast', '#fb923c', '#7c2d12', false),
  makeMob('tiger', 'Hổ Rừng (Tiger)', 14, ['K4'], 'beast', '#ea580c', '#431407', true),
  makeMob('white_tiger', 'Hổ Trắng (White Tiger)', 15, ['K4'], 'beast', '#f1f5f9', '#64748b', true),
  makeMob('black_tiger', 'Hổ Đen (Black Tiger)', 16, ['K4'], 'beast', '#334155', '#f97316', true),

  // 5. Khu Mộ Cổ Đông Bắc (K5: Lv 17–20)
  makeMob('chakji', 'Xích Quỷ (Chakji)', 17, ['K5'], 'skeleton', '#ef4444', '#7f1d1d', true),
  makeMob('ghost_bug', 'Bọ Ma (Ghost Bug)', 18, ['K5'], 'spider', '#a855f7', '#3b0764', true),
  makeMob('yeoha', 'Dã Xoa (Yeoha)', 19, ['K5'], 'ghost', '#c084fc', '#4c1d95', true),
  makeMob('decayed_yeoha', 'Dã Xoa Hủ Bại (Decayed Yeoha)', 20, ['K5'], 'ghost', '#65a30d', '#365314', true),

  // ==================== MAP 2: ĐÔN HOÀNG — DONWHANG (LV 21 – LV 40) ====================
  // 1. Bến Phà & Rìa Sa Mạc Đông (K6: Lv 21–25)
  makeMob('scorpion', 'Bọ Cạp Sa Mạc (Scorpion)', 22, ['K6'], 'spider', '#ca8a04', '#713f12', false),
  makeMob('red_scorpion', 'Bọ Cạp Đỏ (Red Scorpion)', 24, ['K6'], 'spider', '#dc2626', '#7f1d1d', true),
  makeMob('hell_hound_pup', 'Khuyển Địa Ngục Con (Hell Hound)', 25, ['K6'], 'beast', '#991b1b', '#f97316', true),

  // 2. Cồn Cát Bắc & Nam (K7, K8: Lv 26–32)
  makeMob('hyungno_ghost', 'Hung Nô Bóng Ma (Hyungno Ghost)', 26, ['K7', 'K8'], 'skeleton', '#a16207', '#451a03', true),
  makeMob('gun_powder', 'Hỏa Dược Quỷ (Gun Powder)', 28, ['K7'], 'slime', '#f97316', '#dc2626', true),
  makeMob('earth_ghost', 'Thổ Quỷ (Earth Ghost)', 30, ['K7', 'K8'], 'golem', '#92400e', '#451a03', true),
  makeMob('earth_taoist', 'Thổ Đạo Sĩ (Earth Taoist)', 32, ['K7', 'K8'], 'boss_humanoid', '#b45309', '#fef08a', true),

  // 3. Doanh Trại Hắc Đạo & Hang Đá Đôn Hoàng (K9, K10: Lv 34–40)
  makeMob('hyeongcheon', 'Hình Thiên (Hyeongcheon)', 34, ['K8', 'K9'], 'golem', '#b91c1c', '#fbbf24', true),
  makeMob('black_robber', 'Hắc Đạo Tặc (Black Robber)', 35, ['K9'], 'bandit', '#334155', '#dc2626', true),
  makeMob('black_robber_archer', 'Cung Thủ Hắc Đạo (Black Robber Archer)', 36, ['K9'], 'bandit', '#475569', '#f59e0b', true),
  makeMob('desert_ong', 'Ong Sa Mạc (Ong)', 37, ['K9', 'K10'], 'wasp', '#eab308', '#422006', false),
  makeMob('blood_ong', 'Huyết Ong (Blood Ong)', 38, ['K9', 'K10'], 'wasp', '#dc2626', '#450a0a', true),
  makeMob('cave_bat', 'Dơi Quỷ Hang Đá (Cave Bat)', 39, ['K10'], 'bird', '#7e22ce', '#3b0764', true),
  makeMob('maong', 'Ma Vương Thạch Quái (Maong)', 40, ['K10'], 'golem', '#581c87', '#ef4444', true),

  // ==================== MAP 3: HÒA ĐIỀN & TUYẾT SƠN KARAKORAM (LV 41 – LV 70) ====================
  // 1. Ốc Đảo & Rừng Hoa Độc phía Nam (K11, K12: Lv 41–55)
  makeMob('red_eye_ghost', 'Hồng Nhãn Quỷ (Red Eye Ghost)', 42, ['K11'], 'ghost', '#e11d48', '#881337', true),
  makeMob('mujigi', 'Vũ Cơ (Mujigi)', 45, ['K11'], 'boss_humanoid', '#0d9488', '#fde047', false),
  makeMob('ujigi', 'U Cơ (Ujigi)', 48, ['K11'], 'boss_humanoid', '#7c3aed', '#f472b6', true),
  makeMob('ishade', 'Băng Ảnh (Ishade)', 51, ['K12'], 'ghost', '#38bdf8', '#e0f2fe', true),
  makeMob('hashade', 'Hỏa Ảnh (Hashade)', 54, ['K12'], 'ghost', '#f97316', '#fef08a', true),
  makeMob('blood_devil_flower', 'Hoa Ăn Thịt Đẫm Máu (Blood Devil Flower)', 55, ['K12'], 'flower', '#db2777', '#16a34a', true),

  // 2. Chân Núi & Đỉnh Tuyết Sơn Karakoram (K13, K14, K15: Lv 57–70)
  makeMob('ice_spider', 'Thạch Nhện Băng (Ice Spider)', 57, ['K13'], 'spider', '#7dd3fc', '#0369a1', true),
  makeMob('penon_warrior', 'Chiến Binh Penon (Penon Warrior)', 60, ['K13'], 'bandit', '#38bdf8', '#1e3a8a', true),
  makeMob('planars', 'Tư Tế Planars', 63, ['K13', 'K14'], 'boss_humanoid', '#67e8f9', '#155e75', true),
  makeMob('yeti', 'Người Tuyết (Yeti)', 66, ['K14', 'K15'], 'yeti', '#f8fafc', '#38bdf8', true),
  makeMob('devil_yeti', 'Quỷ Tuyết Khổng Lồ (Devil Yeti)', 70, ['K15'], 'yeti', '#bae6fd', '#dc2626', true),

  // ==================== MAP 4: TAKLAMAKAN & NÚI LÔI THẦN (LV 71 – LV 100) ====================
  // 1. Sa Mạc Tử Thần (K16, K17: Lv 72–85)
  makeMob('antelope', 'Linh Dương Sa Mạc (Antelope)', 72, ['K16'], 'beast', '#d97706', '#fef3c7', false),
  makeMob('niya_soldier', 'Lính Niya (Niya Soldier)', 75, ['K16'], 'skeleton', '#b45309', '#451a03', true),
  makeMob('niya_sniper', 'Cung Thủ Niya (Niya Sniper)', 78, ['K16', 'K17'], 'bandit', '#c2410c', '#fde047', true),
  makeMob('niya_mage', 'Pháp Sư Niya (Niya Mage)', 81, ['K17'], 'boss_humanoid', '#9333ea', '#3b0764', true),
  makeMob('niya_general', 'Tướng Quân Niya (Niya General)', 85, ['K17'], 'golem', '#b91c1c', '#fbbf24', true),

  // 2. Đỉnh Núi Lôi Thần (K18, K19, K20: Lv 89–100)
  makeMob('wing_tribe', 'Chiến Binh Cánh Chim (Wing Tribe)', 89, ['K18', 'K20'], 'bird', '#818cf8', '#312e81', true),
  makeMob('rocky', 'Nham Thạch Quái (Rocky)', 93, ['K18', 'K19'], 'golem', '#6366f1', '#1e1b4b', true),
  makeMob('demon_eye', 'Mắt Quỷ Lôi Thần (Demon Eye)', 96, ['K19', 'K20'], 'ghost', '#e879f9', '#701a75', true),
  makeMob('shaur', 'Thần Điểu Hộ Vệ (Shaur)', 100, ['K20'], 'bird', '#f59e0b', '#38bdf8', true),

  // ==================== MAP 5: LĂNG MỘ TẦN THỦY HOÀNG (LV 85 – LV 105) ====================
  makeMob('terracotta_soldier', 'Binh Mã Dũng (Terracotta Soldier)', 86, ['K21'], 'terracotta', '#a8a29e', '#78350f', true),
  makeMob('terracotta_archer', 'Cung Thủ Đất Nung', 90, ['K21'], 'terracotta', '#b45309', '#451a03', true),
  makeMob('tomb_snake', 'Xà Lân (Tomb Snake)', 94, ['K21', 'K23'], 'serpent', '#10b981', '#064e3b', true),
  makeMob('tomb_royal_guard', 'Cấm Vệ Quân Tần (Royal Guard)', 98, ['K22', 'K22B', 'K23'], 'terracotta', '#9333ea', '#fbbf24', true),
  makeMob('gen_huyen_lang', 'Đại Tướng Huyền Lang', 102, ['K22', 'K22B'], 'boss_humanoid', '#334155', '#38bdf8', true),
  makeMob('gen_phi_quynh', 'Đại Tướng Phi Quỳnh', 102, ['K22', 'K22B'], 'boss_humanoid', '#be185d', '#fbcfe8', true),
  makeMob('gen_luu_hao', 'Đại Tướng Lưu Hào', 102, ['K22', 'K22B'], 'boss_humanoid', '#b45309', '#fde047', true),
  makeMob('gen_ho_phi', 'Đại Tướng Hộ Phi', 102, ['K22', 'K22B', 'K23'], 'boss_humanoid', '#7c2d12', '#f97316', true),

  // ==================== MAP 6: SAMARKAND & ALEXANDRIA (LV 101 – LV 120) ====================
  makeMob('desert_cavalry', 'Kỵ Sĩ Sa Mạc (Samarkand)', 103, ['K24'], 'bandit', '#4f46e5', '#fde047', true),
  makeMob('persian_warrior', 'Chiến Binh Ba Tư', 107, ['K24'], 'bandit', '#0d9488', '#fbbf24', true),
  makeMob('ancient_sphinx', 'Nhân Sư Cổ Đại (Sphinx)', 111, ['K24', 'K25B'], 'sphinx', '#d97706', '#fef08a', true),
  makeMob('anubis_guard', 'Thủ Vệ Anubis', 115, ['K25', 'K25B'], 'boss_humanoid', '#1e293b', '#fbbf24', true),
  makeMob('sandstorm_demon', 'Ác Quỷ Bão Cát', 118, ['K25', 'K25B'], 'dragon', '#ea580c', '#7c2d12', true),
  makeMob('temple_guardian', 'Thần Vệ Đền Cổ Alexandria', 120, ['K25', 'K25B'], 'sphinx', '#f59e0b', '#dc2626', true),

  // ==================== 10 BOSS UNIQUE HUYỀN THOẠI TRẢI KHẮP 6 BẢN ĐỒ ====================
  {
    id: 'boss_tiger_girl',
    name: 'Hổ Nữ Vương (Tiger Girl)',
    level: 20,
    zoneIds: ['K4'],
    isUnique: true,
    uniqueCode: 'TIGER_GIRL',
    color: '#fb923c',
    accentColor: '#fef08a',
    shape: 'boss_humanoid',
    radius: 36,
    baseHp: 280000,
    basePhyAtk: 740,
    baseMagAtk: 680,
    basePhyDef: 340,
    baseMagDef: 320,
    moveSpeed: 130,
    attackRange: 105,
    attackSpeed: 0.9,
    aggroRange: 300,
    expReward: 26000,
    spExpReward: 18000,
    goldMin: 18000,
    goldMax: 35000,
    aggressive: true,
    summonId: 'black_tiger',
    respawnSeconds: 180,
    bossSkills: [
      { name: 'Mãnh Hổ Gầm (Choáng)', cooldown: 10, aoeRadius: 210, dmgMult: 2.1, status: 'stun' },
      { name: 'Triệu Hồi Hổ Đen', cooldown: 22, aoeRadius: 150, dmgMult: 1.5, phaseHpPct: 60 },
    ],
  },
  {
    id: 'boss_cerberus',
    name: 'Khuyển Địa Ngục (Cerberus)',
    level: 24,
    zoneIds: ['K6'],
    isUnique: true,
    uniqueCode: 'CERBERUS',
    color: '#b91c1c',
    accentColor: '#f97316',
    shape: 'beast',
    radius: 38,
    baseHp: 420000,
    basePhyAtk: 900,
    baseMagAtk: 840,
    basePhyDef: 400,
    baseMagDef: 380,
    moveSpeed: 140,
    attackRange: 110,
    attackSpeed: 0.95,
    aggroRange: 320,
    expReward: 42000,
    spExpReward: 26000,
    goldMin: 26000,
    goldMax: 48000,
    aggressive: true,
    summonId: 'hell_hound_pup',
    respawnSeconds: 210,
    bossSkills: [
      { name: 'Tam Đầu Phun Lửa', cooldown: 9, aoeRadius: 240, dmgMult: 2.1, status: 'burn' },
      { name: 'Huyết Nha Xé Xác', cooldown: 13, aoeRadius: 140, dmgMult: 1.9, status: 'bleed' },
    ],
  },
  {
    id: 'boss_captain_ivy',
    name: 'Thuyền Trưởng Ivy (Captain Ivy)',
    level: 30,
    zoneIds: ['K6'],
    isUnique: true,
    uniqueCode: 'CAPTAIN_IVY',
    color: '#10b981',
    accentColor: '#6ee7b7',
    shape: 'boss_humanoid',
    radius: 36,
    baseHp: 620000,
    basePhyAtk: 1140,
    baseMagAtk: 1220,
    basePhyDef: 500,
    baseMagDef: 520,
    moveSpeed: 135,
    attackRange: 210,
    attackSpeed: 0.9,
    aggroRange: 330,
    expReward: 78000,
    spExpReward: 42000,
    goldMin: 42000,
    goldMax: 75000,
    aggressive: true,
    summonId: 'hyungno_ghost',
    respawnSeconds: 240,
    bossSkills: [
      { name: 'Đạn Độc U Minh', cooldown: 8, aoeRadius: 220, dmgMult: 2.15, status: 'poison' },
      { name: 'Triệu Hồi Thủy Thủ Bóng Ma', cooldown: 20, aoeRadius: 180, dmgMult: 1.5, phaseHpPct: 55 },
    ],
  },
  {
    id: 'boss_uruchi',
    name: 'Ô Lỗ Kỳ (Uruchi)',
    level: 40,
    zoneIds: ['K9'],
    isUnique: true,
    uniqueCode: 'URUCHI',
    color: '#d97706',
    accentColor: '#fde047',
    shape: 'boss_humanoid',
    radius: 40,
    baseHp: 880000,
    basePhyAtk: 1580,
    baseMagAtk: 1450,
    basePhyDef: 680,
    baseMagDef: 640,
    moveSpeed: 140,
    attackRange: 135,
    attackSpeed: 0.95,
    aggroRange: 340,
    expReward: 185000,
    spExpReward: 85000,
    goldMin: 90000,
    goldMax: 165000,
    aggressive: true,
    summonId: 'black_robber',
    respawnSeconds: 270,
    bossSkills: [
      { name: 'Bá Thương Xung Kích', cooldown: 9, aoeRadius: 260, dmgMult: 2.15, status: 'knockdown' },
      { name: 'Hiệu Lệnh Hắc Đạo Tặc', cooldown: 22, aoeRadius: 200, dmgMult: 1.5, phaseHpPct: 50 },
    ],
  },
  {
    id: 'boss_isyutaru',
    name: 'Băng Nữ Hoàng (Isyutaru)',
    level: 60,
    zoneIds: ['K15'],
    isUnique: true,
    uniqueCode: 'ISYUTARU',
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    shape: 'boss_humanoid',
    radius: 42,
    baseHp: 2650000,
    basePhyAtk: 2450,
    baseMagAtk: 2700,
    basePhyDef: 1020,
    baseMagDef: 1100,
    moveSpeed: 135,
    attackRange: 240,
    attackSpeed: 0.92,
    aggroRange: 360,
    expReward: 780000,
    spExpReward: 240000,
    goldMin: 260000,
    goldMax: 480000,
    aggressive: true,
    summonId: 'yeti',
    respawnSeconds: 300,
    bossSkills: [
      { name: 'Bão Tuyết Đóng Băng Toàn Vùng', cooldown: 10, aoeRadius: 310, dmgMult: 2.2, status: 'freeze' },
      { name: 'Triệu Hồi Yeti Tinh Anh', cooldown: 24, aoeRadius: 220, dmgMult: 1.55, phaseHpPct: 60 },
    ],
  },
  {
    id: 'boss_yarkan',
    name: 'Chúa Tể Yarkan (Lord Yarkan)',
    level: 80,
    zoneIds: ['K19'],
    isUnique: true,
    uniqueCode: 'YARKAN',
    color: '#dc2626',
    accentColor: '#fbbf24',
    shape: 'boss_humanoid',
    radius: 44,
    baseHp: 6800000,
    basePhyAtk: 3500,
    baseMagAtk: 3350,
    basePhyDef: 1380,
    baseMagDef: 1320,
    moveSpeed: 148,
    attackRange: 165,
    attackSpeed: 1.0,
    aggroRange: 380,
    expReward: 2900000,
    spExpReward: 680000,
    goldMin: 680000,
    goldMax: 1200000,
    aggressive: true,
    summonId: 'niya_general',
    respawnSeconds: 330,
    bossSkills: [
      { name: 'Trảm Sóng Âm Hủy Diệt', cooldown: 8.5, aoeRadius: 300, dmgMult: 2.2, status: 'stun' },
      { name: 'Bão Cát Mù Mắt', cooldown: 16, aoeRadius: 340, dmgMult: 1.8, status: 'slow_all', phaseHpPct: 50 },
    ],
  },
  {
    id: 'boss_shaitan',
    name: 'Ma Vương Shaitan (Demon Shaitan)',
    level: 90,
    zoneIds: ['K19'],
    isUnique: true,
    uniqueCode: 'SHAITAN',
    color: '#991b1b',
    accentColor: '#f97316',
    shape: 'dragon',
    radius: 46,
    baseHp: 9600000,
    basePhyAtk: 4100,
    baseMagAtk: 4400,
    basePhyDef: 1560,
    baseMagDef: 1650,
    moveSpeed: 145,
    attackRange: 250,
    attackSpeed: 1.0,
    aggroRange: 400,
    expReward: 5600000,
    spExpReward: 1100000,
    goldMin: 1100000,
    goldMax: 2100000,
    aggressive: true,
    summonId: 'demon_eye',
    respawnSeconds: 360,
    bossSkills: [
      { name: 'Mưa Thiên Thạch Hỏa Ngục', cooldown: 9, aoeRadius: 340, dmgMult: 2.2, status: 'burn' },
      { name: 'Liệt Hỏa Triệu Hồi', cooldown: 22, aoeRadius: 260, dmgMult: 1.75, phaseHpPct: 45 },
    ],
  },
  {
    id: 'boss_roc',
    name: 'Thần Điểu Lôi Ưng (Roc)',
    level: 100,
    zoneIds: ['K20'],
    isUnique: true,
    uniqueCode: 'ROC',
    color: '#fbbf24',
    accentColor: '#38bdf8',
    shape: 'bird',
    radius: 56,
    baseHp: 13500000,
    basePhyAtk: 4850,
    baseMagAtk: 5200,
    basePhyDef: 1800,
    baseMagDef: 1900,
    moveSpeed: 162,
    attackRange: 310,
    attackSpeed: 1.05,
    aggroRange: 440,
    expReward: 14000000,
    spExpReward: 2400000,
    goldMin: 2600000,
    goldMax: 4800000,
    aggressive: true,
    summonId: 'shaur',
    respawnSeconds: 420,
    bossSkills: [
      { name: 'Bão Sét Toàn Sân (Lôi Thần Giáng Thế)', cooldown: 10, aoeRadius: 400, dmgMult: 2.2, status: 'shock', phaseHpPct: 75 },
      { name: 'Cuồng Phong Xé Trời', cooldown: 13, aoeRadius: 360, dmgMult: 2.05, status: 'knockdown', phaseHpPct: 40 },
    ],
  },
  {
    id: 'boss_medusa',
    name: 'Bạch Linh Xà Nữ (Medusa)',
    level: 105,
    zoneIds: ['K23'],
    isUnique: true,
    uniqueCode: 'MEDUSA',
    color: '#9333ea',
    accentColor: '#34d399',
    shape: 'serpent',
    radius: 50,
    baseHp: 16800000,
    basePhyAtk: 5200,
    baseMagAtk: 5600,
    basePhyDef: 1950,
    baseMagDef: 2050,
    moveSpeed: 150,
    attackRange: 280,
    attackSpeed: 1.02,
    aggroRange: 420,
    expReward: 16500000,
    spExpReward: 2600000,
    goldMin: 3000000,
    goldMax: 5500000,
    aggressive: true,
    summonId: 'tomb_royal_guard',
    respawnSeconds: 420,
    bossSkills: [
      { name: 'Ánh Nhìn Hóa Đá', cooldown: 11, aoeRadius: 320, dmgMult: 2.15, status: 'petrify', phaseHpPct: 75 },
      { name: 'Mưa Độc Bạch Xà', cooldown: 9.5, aoeRadius: 360, dmgMult: 2.0, status: 'poison', phaseHpPct: 40 },
      { name: 'Cuồng Nộ Điện Chính', cooldown: 15, aoeRadius: 390, dmgMult: 2.25, status: 'stun', phaseHpPct: 15 },
    ],
  },
  {
    id: 'boss_pharaoh',
    name: 'Pharaoh Cổ Đại Tối Thượng (Endgame)',
    level: 120,
    zoneIds: ['K25'],
    isUnique: true,
    uniqueCode: 'PHARAOH',
    color: '#f59e0b',
    accentColor: '#38bdf8',
    shape: 'sphinx',
    radius: 58,
    baseHp: 29500000,
    basePhyAtk: 6400,
    baseMagAtk: 6800,
    basePhyDef: 2280,
    baseMagDef: 2380,
    moveSpeed: 165,
    attackRange: 320,
    attackSpeed: 1.08,
    aggroRange: 460,
    expReward: 42000000,
    spExpReward: 6000000,
    goldMin: 6800000,
    goldMax: 14000000,
    aggressive: true,
    summonId: 'anubis_guard',
    respawnSeconds: 480,
    bossSkills: [
      { name: 'Lời Nguyền Kim Tự Tháp', cooldown: 10, aoeRadius: 420, dmgMult: 2.15, status: 'burn', phaseHpPct: 75 },
      { name: 'Bão Cát Hủy Diệt', cooldown: 13, aoeRadius: 390, dmgMult: 2.05, status: 'slow_all', phaseHpPct: 40 },
      { name: 'Thần Lực Thái Dương', cooldown: 16, aoeRadius: 460, dmgMult: 2.25, status: 'stun', phaseHpPct: 15 },
    ],
  },
];

export function getMonsterTemplate(id: string): MonsterTemplate | undefined {
  return MONSTER_TEMPLATES.find((m) => m.id === id);
}

export const UNIQUE_BOSS_TEMPLATES = MONSTER_TEMPLATES.filter((m) => m.isUnique);

export const BOSS_SPAWN_OFFSETS: Record<string, { zoneId: string; rx: number; ry: number }> = {
  boss_tiger_girl: { zoneId: 'K4', rx: 0.5, ry: 0.28 },
  boss_cerberus: { zoneId: 'K6', rx: 0.35, ry: 0.72 },
  boss_captain_ivy: { zoneId: 'K6', rx: 0.68, ry: 0.32 },
  boss_uruchi: { zoneId: 'K9', rx: 0.48, ry: 0.48 },
  boss_isyutaru: { zoneId: 'K15', rx: 0.55, ry: 0.42 },
  boss_yarkan: { zoneId: 'K19', rx: 0.35, ry: 0.42 },
  boss_shaitan: { zoneId: 'K19', rx: 0.68, ry: 0.62 },
  boss_roc: { zoneId: 'K20', rx: 0.54, ry: 0.42 },
  boss_medusa: { zoneId: 'K23', rx: 0.5, ry: 0.42 },
  boss_pharaoh: { zoneId: 'K25', rx: 0.48, ry: 0.58 },
};
