import {
  ArmorClass,
  BlueStats,
  ElementType,
  ElixirTarget,
  EquipSlot,
  ItemInstance,
  ItemRarity,
  Race,
  WeaponType,
} from '../types/game';

export const CHINESE_WEAPONS: WeaponType[] = ['sword', 'blade', 'spear', 'glaive', 'bow'];
export const EUROPEAN_WEAPONS: WeaponType[] = ['twohand', 'dagger', 'crossbow', 'staff', 'warlock_rod', 'cleric_rod', 'harp'];

export function isWeaponCompatibleWithRace(weaponType: WeaponType | undefined, race: Race): boolean {
  if (!weaponType) return true;
  return race === 'chinese' ? CHINESE_WEAPONS.includes(weaponType) : EUROPEAN_WEAPONS.includes(weaponType);
}

export function isEquipmentCompatibleWithRace(item: ItemInstance, race: Race): boolean {
  if (item.slot === 'weapon' && item.weaponType) {
    return isWeaponCompatibleWithRace(item.weaponType, race);
  }
  return true;
}

export const DEGREE_LEVEL_RANGES: { degree: number; minLv: number; maxLv: number; tierName: string }[] = [
  { degree: 1, minLv: 1, maxLv: 7, tierName: 'Bậc 1 (Tân Thủ)' },
  { degree: 2, minLv: 8, maxLv: 15, tierName: 'Bậc 2 (Thiết Luyện)' },
  { degree: 3, minLv: 16, maxLv: 23, tierName: 'Bậc 3 (Thanh Đồng)' },
  { degree: 4, minLv: 24, maxLv: 31, tierName: 'Bậc 4 (Huyền Thiết)' },
  { degree: 5, minLv: 32, maxLv: 41, tierName: 'Bậc 5 (Bạch Ngân)' },
  { degree: 6, minLv: 42, maxLv: 51, tierName: 'Bậc 6 (Hoàng Kim)' },
  { degree: 7, minLv: 52, maxLv: 63, tierName: 'Bậc 7 (Hàn Băng)' },
  { degree: 8, minLv: 64, maxLv: 75, tierName: 'Bậc 8 (Lôi Quang)' },
  { degree: 9, minLv: 76, maxLv: 89, tierName: 'Bậc 9 (Viêm Long)' },
  { degree: 10, minLv: 90, maxLv: 100, tierName: 'Bậc 10 (Thần Binh)' },
  { degree: 11, minLv: 101, maxLv: 110, tierName: 'Bậc 11 (Tần Hoàng)' },
  { degree: 12, minLv: 111, maxLv: 120, tierName: 'Bậc 12 (Thái Dương Tối Thượng)' },
];

export function getDegreeForLevel(level: number): number {
  for (const d of DEGREE_LEVEL_RANGES) {
    if (level >= d.minLv && level <= d.maxLv) return d.degree;
  }
  return level > 120 ? 12 : 1;
}

export const RARITY_INFO: Record<
  ItemRarity,
  { label: string; shortTag: string; color: string; degreeBonus: number; priceMult: number }
> = {
  normal: { label: 'Thường', shortTag: '', color: '#e5e7eb', degreeBonus: 0, priceMult: 1 },
  magic: { label: 'Ma Thuật', shortTag: '[Xanh]', color: '#60a5fa', degreeBonus: 1, priceMult: 2.2 },
  sos: { label: 'Ấn Tinh Tú (SOS)', shortTag: '[SOS]', color: '#38bdf8', degreeBonus: 5, priceMult: 8 },
  som: { label: 'Ấn Nguyệt Quang (SOM)', shortTag: '[SOM]', color: '#f1f5f9', degreeBonus: 10, priceMult: 20 },
  sun: { label: 'Ấn Thái Dương (SUN)', shortTag: '[SUN]', color: '#fbbf24', degreeBonus: 15, priceMult: 55 },
};

export const WEAPON_META: Record<
  WeaponType,
  { name: string; icon: string; phyRatio: number; magRatio: number; crit: number; twoHanded?: boolean }
> = {
  sword: { name: 'Kiếm', icon: '🗡️', phyRatio: 0.72, magRatio: 1.28, crit: 9 },
  blade: { name: 'Đao', icon: '🔪', phyRatio: 1.18, magRatio: 0.75, crit: 12 },
  spear: { name: 'Thương', icon: '🔱', phyRatio: 0.85, magRatio: 1.38, crit: 10, twoHanded: true },
  glaive: { name: 'Đại Đao', icon: '🪓', phyRatio: 1.38, magRatio: 0.78, crit: 13, twoHanded: true },
  bow: { name: 'Cung', icon: '🏹', phyRatio: 1.22, magRatio: 1.05, crit: 18, twoHanded: true },
  twohand: { name: 'Đại Kiếm Tây Vực', icon: '⚔️', phyRatio: 1.45, magRatio: 0.65, crit: 14, twoHanded: true },
  dagger: { name: 'Dao Găm', icon: '🗡️', phyRatio: 1.28, magRatio: 0.75, crit: 24 },
  crossbow: { name: 'Liên Nỏ', icon: '🏹', phyRatio: 1.35, magRatio: 0.8, crit: 21, twoHanded: true },
  staff: { name: 'Trượng Phép', icon: '🪄', phyRatio: 0.55, magRatio: 1.62, crit: 11, twoHanded: true },
  warlock_rod: { name: 'Gậy Nguyền', icon: '🔮', phyRatio: 0.6, magRatio: 1.45, crit: 10 },
  cleric_rod: { name: 'Quyền Trượng', icon: '✝️', phyRatio: 0.65, magRatio: 1.35, crit: 9 },
  harp: { name: 'Đàn Hạc', icon: '🎵', phyRatio: 0.6, magRatio: 1.38, crit: 11, twoHanded: true },
};

export const ARMOR_CLASS_META: Record<
  ArmorClass,
  { name: string; phyDefMult: number; magDefMult: number; speedBonus: number; mpReduce: number }
> = {
  armor: { name: 'Giáp Nặng', phyDefMult: 1.45, magDefMult: 0.65, speedBonus: 0, mpReduce: 0 },
  protector: { name: 'Giáp Nhẹ', phyDefMult: 1.05, magDefMult: 1.05, speedBonus: 0.1, mpReduce: 0.1 },
  garment: { name: 'Giáp Vải', phyDefMult: 0.65, magDefMult: 1.48, speedBonus: 0.2, mpReduce: 0.2 },
};

const SLOT_LABELS: Record<EquipSlot, { name: string; icon: string }> = {
  weapon: { name: 'Vũ Khí', icon: '⚔️' },
  shield: { name: 'Khiên', icon: '🛡️' },
  head: { name: 'Mũ', icon: '⛑️' },
  chest: { name: 'Áo Giáp', icon: '🦺' },
  shoulder: { name: 'Hộ Vai', icon: '🥋' },
  legs: { name: 'Quần', icon: '👖' },
  hands: { name: 'Găng Tay', icon: '🧤' },
  feet: { name: 'Giày', icon: '🥾' },
  ring1: { name: 'Nhẫn', icon: '💍' },
  ring2: { name: 'Nhẫn', icon: '💍' },
  necklace: { name: 'Dây Chuyền', icon: '📿' },
  earring: { name: 'Hoa Tai', icon: '💎' },
  talisman: { name: 'Hộ Phù', icon: '🧿' },
  avatar_hat: { name: 'Mũ Thời Trang', icon: '👑' },
  avatar_dress: { name: 'Y Phục Thời Trang', icon: '👘' },
  avatar_attach: { name: 'Phụ Kiện Thời Trang', icon: '🪽' },
  devil_spirit: { name: 'Linh Hồn Ác Quỷ', icon: '😈' },
  job_suit: { name: 'Áo Nghề Nghiệp', icon: '🎭' },
};

let uidCounter = 1;
export function genUid(prefix = 'it'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const DEGREE_PREFIXES = [
  '',
  'Tân Thủ',
  'Thiết Luyện',
  'Thanh Đồng',
  'Huyền Thiết',
  'Bạch Ngân',
  'Hoàng Kim',
  'Hàn Băng',
  'Lôi Quang',
  'Viêm Long',
  'Thần Uy',
  'Tần Hoàng',
  'Thái Dương',
];

function rollBlueStats(degree: number, rarity: ItemRarity): BlueStats | undefined {
  if (rarity === 'normal') return undefined;
  const count = rarity === 'magic' ? 1 + Math.floor(Math.random() * 2) : rarity === 'sos' ? 2 : rarity === 'som' ? 3 : 4;
  const stats: BlueStats = {};
  const pool: (keyof BlueStats)[] = ['str', 'int', 'hp', 'mp', 'critBonus', 'lucky', 'resistFire', 'resistCold', 'resistLightning'];
  for (let i = 0; i < count; i++) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick === 'str' || pick === 'int') {
      stats[pick] = Math.max(1, Math.round(degree * 0.9 + Math.random() * degree * 0.6));
    } else if (pick === 'hp' || pick === 'mp') {
      stats[pick] = Math.round((45 + degree * 85) * (rarity === 'sun' ? 1.5 : 1));
    } else if (pick === 'lucky') {
      stats.lucky = Math.min(8, 2 + Math.floor(degree / 3));
    } else if (pick === 'critBonus') {
      stats.critBonus = 2 + Math.floor(degree / 2);
    } else {
      stats[pick] = 6 + degree * 2;
    }
  }
  return stats;
}

export function generateEquipmentItem(params: {
  degree: number;
  slot: EquipSlot;
  rarity?: ItemRarity;
  weaponType?: WeaponType;
  armorClass?: ArmorClass;
  plus?: number;
  customName?: string;
}): ItemInstance {
  const degree = Math.max(1, Math.min(12, Math.round(params.degree)));
  const range = DEGREE_LEVEL_RANGES[degree - 1];
  const rarity: ItemRarity = params.rarity || 'normal';
  const rInfo = RARITY_INFO[rarity];
  const atkEffScale = Math.pow(1.49, degree - 1) * (1 + rInfo.degreeBonus * 0.045);
  const defEffScale = Math.pow(1.32, degree - 1) * (1 + rInfo.degreeBonus * 0.04);
  const whitePercent = rarity === 'sun' ? 85 + Math.floor(Math.random() * 16) : 35 + Math.floor(Math.random() * 66);
  const wpMult = 0.88 + (whitePercent / 100) * 0.28;
  const prefix = DEGREE_PREFIXES[degree] || `D${degree}`;
  const slotInfo = SLOT_LABELS[params.slot];

  let name = params.customName || '';
  let icon = slotInfo.icon;
  let weaponType = params.weaponType;
  let armorClass = params.armorClass;

  const item: ItemInstance = {
    uid: genUid('eq'),
    templateId: `eq_${params.slot}_d${degree}_${weaponType || armorClass || 'std'}`,
    name: '',
    category: 'equipment',
    icon,
    description: `Trang bị Bậc D${degree} (${rInfo.label}).`,
    degree,
    levelReq: range.minLv,
    rarity,
    stackable: false,
    quantity: 1,
    maxStack: 1,
    sellPrice: Math.round(120 * Math.pow(1.65, degree - 1) * rInfo.priceMult),
    buyPrice: Math.round(480 * Math.pow(1.65, degree - 1) * rInfo.priceMult),
    slot: params.slot,
    plus: params.plus || 0,
    whitePercent,
    durability: 100 + degree * 15,
    maxDurability: 100 + degree * 15,
    blueStats: rollBlueStats(degree, rarity),
  };

  if (params.slot === 'weapon') {
    weaponType = weaponType || 'blade';
    const wm = WEAPON_META[weaponType];
    item.weaponType = weaponType;
    item.icon = wm.icon;
    const baseAtk = 28 * atkEffScale * wpMult;
    item.phyAtkMin = Math.max(4, Math.round(baseAtk * wm.phyRatio * 0.88));
    item.phyAtkMax = Math.max(6, Math.round(baseAtk * wm.phyRatio * 1.15));
    item.magAtkMin = Math.max(4, Math.round(baseAtk * wm.magRatio * 0.88));
    item.magAtkMax = Math.max(6, Math.round(baseAtk * wm.magRatio * 1.15));
    item.critRate = wm.crit;
    name = name || `${prefix} ${wm.name}`;
  } else if (params.slot === 'shield') {
    const baseDef = 16 * defEffScale * wpMult;
    item.phyDef = Math.round(baseDef * 1.1);
    item.magDef = Math.round(baseDef * 0.9);
    item.blockRate = 12 + Math.floor(degree * 0.7);
    name = name || `${prefix} Hộ Thuẫn`;
  } else if (['head', 'chest', 'shoulder', 'legs', 'hands', 'feet'].includes(params.slot)) {
    armorClass = armorClass || 'protector';
    const am = ARMOR_CLASS_META[armorClass];
    item.armorClass = armorClass;
    const slotWeight = params.slot === 'chest' ? 1.35 : params.slot === 'legs' ? 1.1 : 0.78;
    const baseDef = 11 * defEffScale * wpMult * slotWeight;
    item.phyDef = Math.round(baseDef * am.phyDefMult);
    item.magDef = Math.round(baseDef * am.magDefMult);
    item.parryRate = Math.round(3 + degree * 0.6);
    name = name || `${prefix} ${slotInfo.name} (${am.name})`;
  } else if (['ring1', 'ring2', 'necklace', 'earring', 'talisman'].includes(params.slot)) {
    const baseMagDef = 14 * defEffScale * wpMult;
    item.magDef = Math.round(baseMagDef);
    item.phyDef = Math.round(baseMagDef * 0.45);
    name = name || `${prefix} ${slotInfo.name}`;
  } else if (params.slot === 'avatar_hat' || params.slot === 'avatar_dress' || params.slot === 'avatar_attach') {
    item.levelReq = 1;
    item.blueStats = { lucky: 3, damagePct: 5, hp: 250 };
    name = name || (params.slot === 'avatar_hat' ? 'Mũ Hoàng Gia Tơ Lụa' : params.slot === 'avatar_dress' ? 'Chiến Bào Long Phụng' : 'Cánh Phượng Hoàng');
    item.description = 'Trang phục Thời Trang (Avatar) — tăng May mắn đập đồ & Sát thương.';
  } else if (params.slot === 'job_suit') {
    item.levelReq = 20;
    item.phyDef = Math.round(25 * defEffScale);
    item.magDef = Math.round(25 * defEffScale);
    name = name || 'Y Phục Nghề Nghiệp';
  }

  item.name = rInfo.shortTag ? `${rInfo.shortTag} ${name}` : name;
  return item;
}

// ==================== CONSUMABLES, ALCHEMY & SPECIAL ITEMS ====================
export function createConsumable(templateId: string, quantity = 1): ItemInstance {
  const catalog: Record<string, Omit<ItemInstance, 'uid' | 'quantity'>> = {
    hp_pot_s: {
      templateId: 'hp_pot_s',
      name: 'Bình Máu Nhỏ (HP)',
      category: 'potion_hp',
      icon: '🧪',
      description: 'Hồi ngay 240 HP.',
      degree: 1,
      levelReq: 1,
      rarity: 'normal',
      stackable: true,
      maxStack: 250,
      sellPrice: 12,
      buyPrice: 35,
      healAmount: 240,
    },
    hp_pot_m: {
      templateId: 'hp_pot_m',
      name: 'Bình Máu Trung (HP)',
      category: 'potion_hp',
      icon: '🧪',
      description: 'Hồi ngay 850 HP.',
      degree: 4,
      levelReq: 20,
      rarity: 'normal',
      stackable: true,
      maxStack: 250,
      sellPrice: 45,
      buyPrice: 130,
      healAmount: 850,
    },
    hp_pot_l: {
      templateId: 'hp_pot_l',
      name: 'Bình Máu Lớn (HP)',
      category: 'potion_hp',
      icon: '❤️‍🩹',
      description: 'Hồi ngay 2600 HP.',
      degree: 7,
      levelReq: 50,
      rarity: 'magic',
      stackable: true,
      maxStack: 250,
      sellPrice: 140,
      buyPrice: 420,
      healAmount: 2600,
    },
    hp_pot_xl: {
      templateId: 'hp_pot_xl',
      name: 'Thần Dược Sinh Mệnh (XL HP)',
      category: 'potion_hp',
      icon: '❤️‍🔥',
      description: 'Hồi ngay 7500 HP.',
      degree: 10,
      levelReq: 85,
      rarity: 'sos',
      stackable: true,
      maxStack: 250,
      sellPrice: 380,
      buyPrice: 1100,
      healAmount: 7500,
    },
    mp_pot_s: {
      templateId: 'mp_pot_s',
      name: 'Bình Nội Lực Nhỏ (MP)',
      category: 'potion_mp',
      icon: '💧',
      description: 'Hồi ngay 220 MP.',
      degree: 1,
      levelReq: 1,
      rarity: 'normal',
      stackable: true,
      maxStack: 250,
      sellPrice: 12,
      buyPrice: 35,
      healAmount: 220,
    },
    mp_pot_m: {
      templateId: 'mp_pot_m',
      name: 'Bình Nội Lực Trung (MP)',
      category: 'potion_mp',
      icon: '💧',
      description: 'Hồi ngay 800 MP.',
      degree: 4,
      levelReq: 20,
      rarity: 'normal',
      stackable: true,
      maxStack: 250,
      sellPrice: 45,
      buyPrice: 130,
      healAmount: 800,
    },
    mp_pot_l: {
      templateId: 'mp_pot_l',
      name: 'Bình Nội Lực Lớn (MP)',
      category: 'potion_mp',
      icon: '🔷',
      description: 'Hồi ngay 2500 MP.',
      degree: 7,
      levelReq: 50,
      rarity: 'magic',
      stackable: true,
      maxStack: 250,
      sellPrice: 140,
      buyPrice: 420,
      healAmount: 2500,
    },
    mp_pot_xl: {
      templateId: 'mp_pot_xl',
      name: 'Tiên Lộ Nội Lực (XL MP)',
      category: 'potion_mp',
      icon: '💠',
      description: 'Hồi ngay 7000 MP.',
      degree: 10,
      levelReq: 85,
      rarity: 'sos',
      stackable: true,
      maxStack: 250,
      sellPrice: 380,
      buyPrice: 1100,
      healAmount: 7000,
    },
    universal_pill: {
      templateId: 'universal_pill',
      name: 'Vạn Năng Giải Độc Hoàn (Universal Pill)',
      category: 'universal_pill',
      icon: '💊',
      description: 'Xóa sạch ngay mọi trạng thái bất lợi (Độc, Băng, Lửa, Tê liệt, Choáng).',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 250,
      sellPrice: 25,
      buyPrice: 80,
    },
    return_scroll: {
      templateId: 'return_scroll',
      name: 'Giấy Về Thành (Return Scroll)',
      category: 'return_scroll',
      icon: '📜',
      description: 'Vận công 5 giây để quay về thành lưu tọa độ gần nhất (bị ngắt nếu dính đòn).',
      degree: 1,
      levelReq: 1,
      rarity: 'normal',
      stackable: true,
      maxStack: 100,
      sellPrice: 30,
      buyPrice: 120,
    },
    stat_reset: {
      templateId: 'stat_reset',
      name: 'Sách Tẩy Điểm Tiềm Năng',
      category: 'stat_reset',
      icon: '📘',
      description: 'Tẩy toàn bộ điểm STR / INT đã cộng để thử nghiệm đường Build mới!',
      degree: 1,
      levelReq: 1,
      rarity: 'sos',
      stackable: true,
      maxStack: 10,
      sellPrice: 500,
      buyPrice: 2500,
    },
    pet_food: {
      templateId: 'pet_food',
      name: 'Thức Ăn Thú Nuôi',
      category: 'pet_food',
      icon: '🍖',
      description: 'Phục hồi +50 Độ No cho Thú Chiến Đấu.',
      degree: 1,
      levelReq: 1,
      rarity: 'normal',
      stackable: true,
      maxStack: 200,
      sellPrice: 20,
      buyPrice: 70,
    },
    pet_potion: {
      templateId: 'pet_potion',
      name: 'Thuốc Hồi Máu Thú Nuôi',
      category: 'pet_potion',
      icon: '🩺',
      description: 'Hồi ngay 1500 HP cho Thú Cưỡi / Thú Chiến Đấu / Thú Thồ.',
      degree: 1,
      levelReq: 1,
      rarity: 'normal',
      stackable: true,
      maxStack: 200,
      sellPrice: 35,
      buyPrice: 110,
      healAmount: 1500,
    },
    // Alchemy Elixirs
    elixir_weapon: {
      templateId: 'elixir_weapon',
      name: 'Luyện Kim Dược — Vũ Khí (Weapon Elixir)',
      category: 'elixir',
      icon: '⚗️',
      description: 'Dùng trong Giả Kim Thuật (Y) để cường hóa Vũ Khí (+0 → +15).',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 450,
      buyPrice: 3000,
      elixirTarget: 'weapon',
    },
    elixir_armor: {
      templateId: 'elixir_armor',
      name: 'Luyện Kim Dược — Giáp (Protector Elixir)',
      category: 'elixir',
      icon: '⚗️',
      description: 'Dùng trong Giả Kim Thuật (Y) để cường hóa Giáp (+0 → +15).',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 350,
      buyPrice: 2200,
      elixirTarget: 'armor',
    },
    elixir_shield: {
      templateId: 'elixir_shield',
      name: 'Luyện Kim Dược — Khiên (Shield Elixir)',
      category: 'elixir',
      icon: '⚗️',
      description: 'Dùng trong Giả Kim Thuật (Y) để cường hóa Khiên (+0 → +15).',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 380,
      buyPrice: 2400,
      elixirTarget: 'shield',
    },
    elixir_accessory: {
      templateId: 'elixir_accessory',
      name: 'Luyện Kim Dược — Trang Sức (Accessory Elixir)',
      category: 'elixir',
      icon: '⚗️',
      description: 'Dùng trong Giả Kim Thuật (Y) để cường hóa Nhẫn/Dây chuyền/Hoa tai.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 360,
      buyPrice: 2300,
      elixirTarget: 'accessory',
    },
    lucky_powder: {
      templateId: 'lucky_powder',
      name: 'Bột May Mắn (Lucky Powder)',
      category: 'lucky_powder',
      icon: '✨',
      description: 'Tăng +12% tỉ lệ cường hóa thành công trong Giả Kim Thuật.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 200,
      sellPrice: 120,
      buyPrice: 450,
    },
    adv_elixir_a: {
      templateId: 'adv_elixir_a',
      name: 'Dược Nâng Cao Bậc A (+1 Cố Định)',
      category: 'adv_elixir',
      icon: '🌟',
      description: 'Cộng thẳng +1 cố định 100% thành công vào trang bị (dùng 1 lần/món).',
      degree: 8,
      levelReq: 1,
      rarity: 'som',
      stackable: true,
      maxStack: 20,
      sellPrice: 5000,
      buyPrice: 45000,
      advPlus: 1,
    },
    adv_elixir_b: {
      templateId: 'adv_elixir_b',
      name: 'Dược Nâng Cao Bậc B (+2 Cố Định)',
      category: 'adv_elixir',
      icon: '☀️',
      description: 'Cộng thẳng +2 cố định 100% thành công vào trang bị (dùng 1 lần/món)!',
      degree: 10,
      levelReq: 1,
      rarity: 'sun',
      stackable: true,
      maxStack: 20,
      sellPrice: 12000,
      buyPrice: 120000,
      advPlus: 2,
    },
    // Magic & Attribute Stones
    stone_str: {
      templateId: 'stone_str',
      name: 'Đá Ma Thuật: Sức Mạnh (+STR)',
      category: 'magic_stone',
      icon: '🔴',
      description: 'Ép thêm dòng xanh +STR vào trang bị.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 300,
      buyPrice: 1800,
      stoneStat: 'str',
      stoneValue: 4,
    },
    stone_int: {
      templateId: 'stone_int',
      name: 'Đá Ma Thuật: Trí Tuệ (+INT)',
      category: 'magic_stone',
      icon: '🔵',
      description: 'Ép thêm dòng xanh +INT vào trang bị.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 300,
      buyPrice: 1800,
      stoneStat: 'int',
      stoneValue: 4,
    },
    stone_hp: {
      templateId: 'stone_hp',
      name: 'Đá Ma Thuật: Sinh Lực (+HP)',
      category: 'magic_stone',
      icon: '❤️',
      description: 'Ép thêm dòng xanh +HP tối đa vào trang bị.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 300,
      buyPrice: 1800,
      stoneStat: 'hp',
      stoneValue: 350,
    },
    stone_mp: {
      templateId: 'stone_mp',
      name: 'Đá Ma Thuật: Nội Lực (+MP)',
      category: 'magic_stone',
      icon: '💧',
      description: 'Ép thêm dòng xanh +MP tối đa vào trang bị.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 300,
      buyPrice: 1800,
      stoneStat: 'mp',
      stoneValue: 350,
    },
    stone_lucky: {
      templateId: 'stone_lucky',
      name: 'Đá Ma Thuật: May Mắn (Lucky)',
      category: 'magic_stone',
      icon: '🍀',
      description: 'Ép thêm dòng xanh +Lucky (+4% tỉ lệ cường hóa).',
      degree: 1,
      levelReq: 1,
      rarity: 'sos',
      stackable: true,
      maxStack: 99,
      sellPrice: 600,
      buyPrice: 3600,
      stoneStat: 'lucky',
      stoneValue: 4,
    },
    stone_steady: {
      templateId: 'stone_steady',
      name: 'Đá Bền Bỉ (Steady Stone)',
      category: 'magic_stone',
      icon: '🪨',
      description: 'Ép dòng xanh Bền Bỉ (Steady) giữ độ bền vững chắc và tránh giảm độ bền tối đa khi luyện kim.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 420,
      buyPrice: 2400,
      stoneStat: 'steady',
      stoneValue: 1,
    },
    stone_astral: {
      templateId: 'stone_astral',
      name: 'Đá Tinh Tú (Astral Stone)',
      category: 'magic_stone',
      icon: '🌠',
      description: 'Gắn lên trang bị: Khi cường hóa thất bại từ +4 trở lên, chỉ rớt về +4 thay vì +0!',
      degree: 1,
      levelReq: 1,
      rarity: 'sos',
      stackable: true,
      maxStack: 50,
      sellPrice: 1200,
      buyPrice: 8000,
      stoneStat: 'astral',
      stoneValue: 1,
    },
    stone_immortal: {
      templateId: 'stone_immortal',
      name: 'Đá Bất Tử (Immortal Stone)',
      category: 'magic_stone',
      icon: '🛡️',
      description: 'Gắn lên trang bị: Bảo vệ trang bị không bị phá hủy khi cường hóa thất bại từ +5 trở lên!',
      degree: 1,
      levelReq: 1,
      rarity: 'som',
      stackable: true,
      maxStack: 50,
      sellPrice: 2000,
      buyPrice: 15000,
      stoneStat: 'immortal',
      stoneValue: 1,
    },
    attr_stone: {
      templateId: 'attr_stone',
      name: 'Đá Thuộc Tính (Attribute Stone)',
      category: 'attr_stone',
      icon: '💎',
      description: 'Roll lại % chỉ số trắng (0%–100%) của trang bị.',
      degree: 1,
      levelReq: 1,
      rarity: 'magic',
      stackable: true,
      maxStack: 99,
      sellPrice: 320,
      buyPrice: 1600,
    },
    // Endgame Dimension Holes
    dim_hole_1: {
      templateId: 'dim_hole_1',
      name: 'Đá Không Gian 1★ (Làng Togui)',
      category: 'dimension_hole',
      icon: '🌀',
      description: 'Mở cổng vào phó bản Thế Giới Lãng Quên 1★ (Đề xuất Lv 35+).',
      degree: 5,
      levelReq: 25,
      rarity: 'magic',
      stackable: true,
      maxStack: 20,
      sellPrice: 600,
      buyPrice: 4000,
      fgwStar: 1,
    },
    dim_hole_2: {
      templateId: 'dim_hole_2',
      name: 'Đá Không Gian 2★ (Xác Tàu Đắm)',
      category: 'dimension_hole',
      icon: '🌀',
      description: 'Mở cổng vào phó bản Thế Giới Lãng Quên 2★ (Đề xuất Lv 65+).',
      degree: 8,
      levelReq: 55,
      rarity: 'sos',
      stackable: true,
      maxStack: 20,
      sellPrice: 1500,
      buyPrice: 12000,
      fgwStar: 2,
    },
    dim_hole_3: {
      templateId: 'dim_hole_3',
      name: 'Đá Không Gian 3★ (Hỏa Diệm Sơn)',
      category: 'dimension_hole',
      icon: '🌀',
      description: 'Mở cổng vào phó bản Thế Giới Lãng Quên 3★ (Đề xuất Lv 85+).',
      degree: 10,
      levelReq: 80,
      rarity: 'som',
      stackable: true,
      maxStack: 20,
      sellPrice: 3500,
      buyPrice: 28000,
      fgwStar: 3,
    },
    dim_hole_4: {
      templateId: 'dim_hole_4',
      name: 'Đá Không Gian 4★ (Hỏa Diệm Sơn Cực Hạn)',
      category: 'dimension_hole',
      icon: '🌌',
      description: 'Phó bản FGW 4★ tối thượng (Lv 100+) — tỉ lệ rớt Bùa Cổ & Dược Nâng Cao Bậc B!',
      degree: 12,
      levelReq: 95,
      rarity: 'sun',
      stackable: true,
      maxStack: 20,
      sellPrice: 8000,
      buyPrice: 65000,
      fgwStar: 4,
    },
  };

  const base = catalog[templateId] || catalog.hp_pot_s;
  return {
    ...base,
    uid: genUid('itm'),
    quantity,
  };
}

export const FGW_TALISMAN_NAMES = [
  'Bùa Cổ: Hồn Gương Cổ',
  'Bùa Cổ: Ấn Tơ Lụa Đỏ',
  'Bùa Cổ: Lông Phượng Hoàng',
  'Bùa Cổ: Răng Hổ Tinh',
  'Bùa Cổ: Ngọc Bích Lăng Mộ',
  'Bùa Cổ: Sừng Kỳ Lân',
  'Bùa Cổ: Mảnh Trống Lôi Thần',
  'Bùa Cổ: Trái Tim Thái Dương',
];

export function createFgwTalisman(index: number): ItemInstance {
  const safeIdx = Math.max(0, Math.min(7, index));
  return {
    uid: genUid('tal'),
    templateId: `fgw_talisman_${safeIdx}`,
    name: FGW_TALISMAN_NAMES[safeIdx],
    category: 'fgw_talisman',
    icon: '🧧',
    description: `Mảnh Bùa Cổ (${safeIdx + 1}/8) từ Thế Giới Lãng Quên. Thu thập đủ 8 mảnh để đổi Vũ Khí SOM / SUN đặc chế!`,
    degree: 10,
    levelReq: 1,
    rarity: 'som',
    stackable: false,
    quantity: 1,
    maxStack: 1,
    sellPrice: 2500,
    buyPrice: 0,
    fgwTalismanIndex: safeIdx,
  };
}

export function getTownShopItems(role: string, townId: string): ItemInstance[] {
  const townDegreeMap: Record<string, number[]> = {
    T1: [1, 2, 3],
    T2: [3, 4, 5],
    T3: [6, 7, 8],
    T4: [8, 9, 10],
    T5: [10, 11, 12],
    THIEF: [4, 6, 8],
  };
  const degrees = townDegreeMap[townId] || [1, 2, 3];

  if (role === 'potion') {
    return [
      createConsumable('hp_pot_s', 20),
      createConsumable('mp_pot_s', 20),
      createConsumable('hp_pot_m', 20),
      createConsumable('mp_pot_m', 20),
      createConsumable('hp_pot_l', 20),
      createConsumable('mp_pot_l', 20),
      createConsumable('hp_pot_xl', 10),
      createConsumable('mp_pot_xl', 10),
      createConsumable('universal_pill', 10),
      createConsumable('return_scroll', 5),
      createConsumable('stat_reset', 1),
    ];
  }

  if (role === 'grocery') {
    return [
      createConsumable('lucky_powder', 5),
      createConsumable('pet_food', 10),
      createConsumable('pet_potion', 10),
      createConsumable('elixir_weapon', 1),
      createConsumable('elixir_armor', 1),
      createConsumable('elixir_shield', 1),
      createConsumable('elixir_accessory', 1),
      createConsumable('stone_str', 1),
      createConsumable('stone_int', 1),
      createConsumable('stone_hp', 1),
      createConsumable('stone_mp', 1),
      createConsumable('stone_lucky', 1),
      createConsumable('stone_steady', 1),
      createConsumable('stone_astral', 1),
      createConsumable('stone_immortal', 1),
      createConsumable('attr_stone', 1),
      createConsumable('dim_hole_1', 1),
      createConsumable('dim_hole_2', 1),
      createConsumable('dim_hole_3', 1),
      createConsumable('dim_hole_4', 1),
      generateEquipmentItem({ degree: 1, slot: 'avatar_hat', rarity: 'sos' }),
      generateEquipmentItem({ degree: 1, slot: 'avatar_dress', rarity: 'sos' }),
      generateEquipmentItem({ degree: 1, slot: 'avatar_attach', rarity: 'som' }),
    ];
  }

  if (role === 'weapon') {
    const weapons: WeaponType[] = ['sword', 'blade', 'spear', 'glaive', 'bow', 'twohand', 'dagger', 'crossbow', 'staff', 'warlock_rod', 'cleric_rod', 'harp'];
    const items: ItemInstance[] = [];
    for (const d of degrees) {
      for (const wt of weapons) {
        items.push(generateEquipmentItem({ degree: d, slot: 'weapon', weaponType: wt, rarity: 'normal' }));
      }
      items.push(generateEquipmentItem({ degree: d, slot: 'shield', rarity: 'normal' }));
    }
    return items;
  }

  if (role === 'armor') {
    const armorSlots: EquipSlot[] = ['head', 'chest', 'shoulder', 'legs', 'hands', 'feet'];
    const classes: ArmorClass[] = ['armor', 'protector', 'garment'];
    const items: ItemInstance[] = [];
    const midDeg = degrees[1] || degrees[0];
    for (const ac of classes) {
      for (const sl of armorSlots) {
        items.push(generateEquipmentItem({ degree: degrees[0], slot: sl, armorClass: ac, rarity: 'normal' }));
        items.push(generateEquipmentItem({ degree: midDeg, slot: sl, armorClass: ac, rarity: 'normal' }));
      }
    }
    for (const d of degrees) {
      items.push(generateEquipmentItem({ degree: d, slot: 'ring1', rarity: 'normal' }));
      items.push(generateEquipmentItem({ degree: d, slot: 'necklace', rarity: 'normal' }));
      items.push(generateEquipmentItem({ degree: d, slot: 'earring', rarity: 'normal' }));
      items.push(generateEquipmentItem({ degree: d, slot: 'talisman', rarity: 'magic' }));
    }
    return items;
  }

  return [];
}

export function getElixirTargetForSlot(slot?: EquipSlot): ElixirTarget {
  if (!slot) return 'armor';
  if (slot === 'weapon') return 'weapon';
  if (slot === 'shield') return 'shield';
  if (['ring1', 'ring2', 'necklace', 'earring', 'talisman'].includes(slot)) return 'accessory';
  return 'armor';
}

export function getEffectivePlusStatMult(plus = 0): number {
  const p = Math.max(0, plus);
  return 1 + Math.min(p, 7) * 0.1 + Math.max(0, Math.min(p, 12) - 7) * 0.18 + Math.max(0, p - 12) * 0.2;
}

export function getArmorPlusStatMult(plus = 0): number {
  return 1 + Math.max(0, plus) * 0.055;
}
