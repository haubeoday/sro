import { CHINESE_SKILLS } from '../data/skillsChinese';
import { EUROPEAN_SKILLS } from '../data/skillsEuropean';
import {
  ARMOR_CLASS_META,
  createConsumable,
  generateEquipmentItem,
  getArmorPlusStatMult,
  getDegreeForLevel,
  getEffectivePlusStatMult,
} from '../data/itemsAndEquipment';
import { MONSTER_GRADE_CONFIG, getMonsterTemplate } from '../data/monstersAndBosses';
import { getPetDef } from '../data/pets';
import {
  ArmorClass,
  ComputedStats,
  EquipSlot,
  ItemInstance,
  ItemRarity,
  MonsterEntity,
  PlayerState,
  Race,
  SkillDef,
  WeaponType,
} from '../types/game';

export const ALL_SKILLS_LIST: SkillDef[] = [...CHINESE_SKILLS, ...EUROPEAN_SKILLS];

export function getSkillDef(id: string): SkillDef | undefined {
  return ALL_SKILLS_LIST.find((s) => s.id === id);
}

export type CastElementTheme = 'fire' | 'cold' | 'lightning' | 'heal' | 'curse' | 'light';

export type ChineseDragonElement = 'fire' | 'cold' | 'lightning' | 'force';

export interface ChineseDragonPalette {
  bodyDark: string;
  bodyMain: string;
  mane: string;
  core: string;
  horn: string;
  eye: string;
  glowKey: 'fire' | 'cold' | 'lightning' | 'gold';
  particleKind: 'flame' | 'shard' | 'spark';
  hasSpineLightning?: boolean;
}

export const CHINESE_DRAGON_PALETTES: Record<ChineseDragonElement, ChineseDragonPalette> = {
  fire: {
    bodyDark: '#b91c1c',
    bodyMain: '#ef4444',
    mane: '#ff8a1f',
    core: '#fef08a',
    horn: '#fde047',
    eye: '#fffbeb',
    glowKey: 'fire',
    particleKind: 'flame',
  },
  cold: {
    bodyDark: '#0369a1',
    bodyMain: '#38bdf8',
    mane: '#f8fafc',
    core: '#ffffff',
    horn: '#e0f2fe',
    eye: '#ffffff',
    glowKey: 'cold',
    particleKind: 'shard',
  },
  lightning: {
    bodyDark: '#5b21b6',
    bodyMain: '#9333ea',
    mane: '#fde047',
    core: '#fef08a',
    horn: '#facc15',
    eye: '#fef08a',
    glowKey: 'lightning',
    particleKind: 'spark',
    hasSpineLightning: true,
  },
  force: {
    bodyDark: '#b45309',
    bodyMain: '#fbbf24',
    mane: '#ffffff',
    core: '#ffffff',
    horn: '#fef9c3',
    eye: '#ffffff',
    glowKey: 'gold',
    particleKind: 'spark',
  },
};

/**
 * Việc E: Coiling Chinese Energy Dragon applies strictly to Chinese Force/Magic skills
 * (Fire, Cold, Lightning, Force) whose cast time is >= 0.8s (instant & short skills excluded).
 */
export function getChineseCastDragon(skill: SkillDef, castTime: number): ChineseDragonElement | null {
  if (skill.race !== 'chinese' || castTime < 0.8) return null;
  if (skill.mastery === 'fire') return 'fire';
  if (skill.mastery === 'cold') return 'cold';
  if (skill.mastery === 'lightning') return 'lightning';
  if (skill.mastery === 'force') return 'force';
  return null;
}

export type SkillCastGroup = 'melee' | 'ranged' | 'magic' | 'support' | 'instant';

export type CastStyleId =
  | 'instant'
  | 'sword_qi'
  | 'polearm_spin'
  | 'bow_draw'
  | 'fire_orb'
  | 'ice_crystal'
  | 'lightning_call'
  | 'dark_vortex'
  | 'holy_chant'
  | 'bard_play'
  | 'rogue_shadow';

export interface CastStyleConfig {
  id: CastStyleId;
  icon: string;
  primaryColor: string;
  secondaryColor: string;
  coreColor: string;
  glowKey: 'fire' | 'cold' | 'lightning' | 'jade' | 'violet' | 'gold' | 'crimson';
  particleKind: 'spark' | 'dust' | 'petal' | 'shard' | 'flame' | 'footstep' | 'note';
}

export const CAST_STYLE_CONFIGS: Record<CastStyleId, CastStyleConfig> = {
  instant: {
    id: 'instant',
    icon: '⚡',
    primaryColor: '#fbbf24',
    secondaryColor: '#fde68a',
    coreColor: '#ffffff',
    glowKey: 'gold',
    particleKind: 'spark',
  },
  sword_qi: {
    id: 'sword_qi',
    icon: '⚔️',
    primaryColor: '#38bdf8',
    secondaryColor: '#bae6fd',
    coreColor: '#ffffff',
    glowKey: 'cold',
    particleKind: 'spark',
  },
  polearm_spin: {
    id: 'polearm_spin',
    icon: '🔱',
    primaryColor: '#f87171',
    secondaryColor: '#fca5a5',
    coreColor: '#fff5f5',
    glowKey: 'crimson',
    particleKind: 'dust',
  },
  bow_draw: {
    id: 'bow_draw',
    icon: '🏹',
    primaryColor: '#84cc16',
    secondaryColor: '#fef08a',
    coreColor: '#ffffff',
    glowKey: 'gold',
    particleKind: 'spark',
  },
  fire_orb: {
    id: 'fire_orb',
    icon: '🔥',
    primaryColor: '#ff5500',
    secondaryColor: '#fb923c',
    coreColor: '#fef08a',
    glowKey: 'fire',
    particleKind: 'flame',
  },
  ice_crystal: {
    id: 'ice_crystal',
    icon: '❄️',
    primaryColor: '#0ea5e9',
    secondaryColor: '#7dd3fc',
    coreColor: '#f0f9ff',
    glowKey: 'cold',
    particleKind: 'shard',
  },
  lightning_call: {
    id: 'lightning_call',
    icon: '⚡',
    primaryColor: '#a855f7',
    secondaryColor: '#93c5fd',
    coreColor: '#f0f9ff',
    glowKey: 'lightning',
    particleKind: 'spark',
  },
  dark_vortex: {
    id: 'dark_vortex',
    icon: '🌑',
    primaryColor: '#7e22ce',
    secondaryColor: '#a855f7',
    coreColor: '#e9d5ff',
    glowKey: 'violet',
    particleKind: 'dust',
  },
  holy_chant: {
    id: 'holy_chant',
    icon: '✨',
    primaryColor: '#f59e0b',
    secondaryColor: '#fef08a',
    coreColor: '#ffffff',
    glowKey: 'gold',
    particleKind: 'spark',
  },
  bard_play: {
    id: 'bard_play',
    icon: '🎵',
    primaryColor: '#14b8a6',
    secondaryColor: '#5eead4',
    coreColor: '#fef9c3',
    glowKey: 'jade',
    particleKind: 'note',
  },
  rogue_shadow: {
    id: 'rogue_shadow',
    icon: '👤',
    primaryColor: '#6d28d9',
    secondaryColor: '#312e81',
    coreColor: '#f43f5e',
    glowKey: 'violet',
    particleKind: 'dust',
  },
};

export interface SkillCastProfile {
  castTime: number;
  moveSpeedMult: number; // 0 = stand still while casting, 0.45 = slow move (Bow/Crossbow)
  group: SkillCastGroup;
  castStyle: CastStyleId;
  icon: string;
}

const RANGED_PHYSICAL_ROGUE_IDS = new Set([
  'eu_rog_crossbow',
  'eu_rog_longshot',
  'eu_rog_poisonstorm_60',
]);

const HEAVY_MELEE_CAST_IDS = new Set([
  'bi_lotus_aoe',
  'bi_swordstorm_60',
  'bi_dragonslayer_90',
  'hk_whirlwind',
  'hk_dragonwave',
  'hk_shatter_60',
  'hk_immortal_90',
  'eu_war_slash',
  'eu_war_earthquake_60',
  'eu_rog_shadowdance_90',
]);

const WARRIOR_SPIN_IDS = new Set(['eu_war_slash', 'eu_war_earthquake_60']);
const WIZARD_FIRE_IDS = new Set(['eu_wiz_firebolt', 'eu_wiz_salamander', 'eu_wiz_meteor', 'eu_wiz_cataclysm_90']);
const WIZARD_COLD_IDS = new Set(['eu_wiz_icebolt', 'eu_wiz_blizzard']);

/**
 * Class-based Cast / Channel Profiles (C4 timings preserved 100% + D2 10 Cast Styles):
 * - Melee (Bicheon / Heuksal / Warrior / Rogue Dagger): 0 - 0.30s near-instant (balanced by cooldown)
 * - Ranged Physical (Pacheon Bow / Rogue Crossbow): 0.45 - 0.80s, moveSpeedMult = 0.45 (slow-move while drawing!)
 * - Magic (Fire / Lightning / Cold / Wizard / Warlock): 0.85 - 1.50s full channel, stand still
 * - Support (Force / Cleric / Bard + AoE/group buffs & heals): 0.55 - 1.00s (AoE longer than single)
 */
export function getSkillCastProfile(skill: SkillDef): SkillCastProfile {
  if (skill.kind === 'passive' || skill.kind === 'imbue' || skill.kind === 'dash') {
    return { castTime: 0, moveSpeedMult: 1, group: 'instant', castStyle: 'instant', icon: CAST_STYLE_CONFIGS.instant.icon };
  }

  // 1. Ranged Physical (Pacheon Bow & Rogue Crossbow skills) — 0.45..0.80s + move slowly at 45%!
  if (skill.mastery === 'pacheon' || RANGED_PHYSICAL_ROGUE_IDS.has(skill.id)) {
    let ct = 0.55;
    if (skill.kind === 'buff' || skill.kind === 'summon') {
      ct = 0.5;
    } else if (skill.reqMasteryLevel >= 90 || skill.id === 'pa_rain') {
      ct = 0.75;
    } else if (skill.reqMasteryLevel >= 60 || skill.kind === 'aoe') {
      ct = 0.65;
    } else if (skill.id === 'pa_combo' || skill.id === 'eu_rog_crossbow') {
      ct = 0.45;
    } else {
      ct = 0.55;
    }
    return {
      castTime: ct,
      moveSpeedMult: 0.45,
      group: 'ranged',
      castStyle: 'bow_draw',
      icon: CAST_STYLE_CONFIGS.bow_draw.icon,
    };
  }

  // 2. Melee (Bicheon / Heuksal / Warrior / Rogue Dagger) — 0..0.30s near-instant!
  if (
    skill.mastery === 'bicheon' ||
    skill.mastery === 'heuksal' ||
    skill.mastery === 'warrior' ||
    skill.mastery === 'rogue'
  ) {
    if (skill.id === 'eu_rog_stealth') {
      return { castTime: 0, moveSpeedMult: 1, group: 'melee', castStyle: 'instant', icon: CAST_STYLE_CONFIGS.instant.icon };
    }
    const meleeStyle: CastStyleId =
      skill.mastery === 'rogue'
        ? 'rogue_shadow'
        : skill.mastery === 'heuksal' || WARRIOR_SPIN_IDS.has(skill.id)
        ? 'polearm_spin'
        : 'sword_qi';

    if (skill.kind === 'buff') {
      const ct = skill.reqMasteryLevel >= 60 ? 0.3 : 0.25;
      return {
        castTime: ct,
        moveSpeedMult: 0,
        group: 'melee',
        castStyle: meleeStyle,
        icon: CAST_STYLE_CONFIGS[meleeStyle].icon,
      };
    }
    if (HEAVY_MELEE_CAST_IDS.has(skill.id)) {
      const ct = skill.reqMasteryLevel >= 90 ? 0.3 : skill.reqMasteryLevel >= 60 ? 0.25 : 0.2;
      return {
        castTime: ct,
        moveSpeedMult: 0,
        group: 'melee',
        castStyle: meleeStyle,
        icon: CAST_STYLE_CONFIGS[meleeStyle].icon,
      };
    }
    return { castTime: 0, moveSpeedMult: 1, group: 'melee', castStyle: 'instant', icon: CAST_STYLE_CONFIGS.instant.icon };
  }

  // 3. Support (Force / Cleric / Bard) — 0.55..1.00s (AoE / group buffs longer than single)
  if (skill.mastery === 'force' || skill.mastery === 'cleric' || skill.mastery === 'bard') {
    const isAoEOrMajor =
      !!skill.aoeRadius ||
      skill.reqMasteryLevel >= 60 ||
      skill.id === 'eu_clr_recovery' ||
      skill.id === 'eu_clr_offering' ||
      skill.id === 'eu_brd_tambour';
    const ct =
      skill.reqMasteryLevel >= 90 || skill.id === 'eu_clr_offering'
        ? 1.0
        : isAoEOrMajor
        ? 0.85
        : skill.kind === 'heal'
        ? 0.6
        : 0.55;
    const supportStyle: CastStyleId =
      skill.mastery === 'bard'
        ? 'bard_play'
        : skill.mastery === 'force' && skill.kind === 'debuff'
        ? 'dark_vortex'
        : 'holy_chant';
    return {
      castTime: ct,
      moveSpeedMult: 0,
      group: 'support',
      castStyle: supportStyle,
      icon: CAST_STYLE_CONFIGS[supportStyle].icon,
    };
  }

  // 4. Magical (Fire / Lightning / Cold / Wizard / Warlock) — 0.85..1.50s full channel, stand still!
  const magicStyle: CastStyleId =
    skill.mastery === 'fire' || WIZARD_FIRE_IDS.has(skill.id)
      ? 'fire_orb'
      : skill.mastery === 'cold' || WIZARD_COLD_IDS.has(skill.id)
      ? 'ice_crystal'
      : skill.mastery === 'warlock'
      ? 'dark_vortex'
      : 'lightning_call';

  if (skill.kind === 'buff') {
    const ct = skill.reqMasteryLevel >= 20 ? 0.65 : 0.55;
    return {
      castTime: ct,
      moveSpeedMult: 0,
      group: 'support',
      castStyle: magicStyle,
      icon: CAST_STYLE_CONFIGS[magicStyle].icon,
    };
  }
  let ct = 0.85;
  if (skill.reqMasteryLevel >= 90) {
    ct = 1.5;
  } else if (skill.reqMasteryLevel >= 60 || skill.kind === 'nuke') {
    ct = 1.3;
  } else if (skill.aoeRadius && skill.aoeRadius >= 150) {
    ct = 1.15;
  } else if (skill.reqMasteryLevel >= 12) {
    ct = 1.05;
  } else {
    ct = 0.85;
  }
  return {
    castTime: ct,
    moveSpeedMult: 0,
    group: 'magic',
    castStyle: magicStyle,
    icon: CAST_STYLE_CONFIGS[magicStyle].icon,
  };
}

/**
 * Level-gap reward decay (C3) when player level exceeds monster level:
 * - gap <= 9 (including player lower level than mob): 100%
 * - gap 10..14: 75%
 * - gap 15..19: 50%
 * - gap 20..24: 25%
 * - gap 25..29: 10%
 * - gap >= 30: 0% (zero EXP, zero gold, zero drops)
 */
export function getLevelGapRewardMult(playerLevel: number, mobLevel: number): number {
  const gap = Math.floor(playerLevel) - Math.floor(mobLevel);
  if (gap <= 9) return 1.0;
  if (gap <= 14) return 0.75;
  if (gap <= 19) return 0.5;
  if (gap <= 24) return 0.25;
  if (gap <= 29) return 0.1;
  return 0.0;
}

export function getSkillCastElement(skill: SkillDef): CastElementTheme {
  if (
    skill.mastery === 'fire' ||
    skill.imbueElement === 'fire' ||
    skill.id === 'eu_wiz_firebolt' ||
    skill.id === 'eu_wiz_salamander' ||
    skill.id === 'eu_wiz_meteor' ||
    skill.id === 'eu_wlk_blaze'
  ) {
    return 'fire';
  }
  if (
    skill.mastery === 'cold' ||
    skill.imbueElement === 'cold' ||
    skill.id === 'eu_wiz_icebolt' ||
    skill.id === 'eu_wiz_blizzard'
  ) {
    return 'cold';
  }
  if (
    skill.mastery === 'lightning' ||
    skill.imbueElement === 'lightning' ||
    skill.id === 'eu_wiz_chargedwind'
  ) {
    return 'lightning';
  }
  if (skill.kind === 'heal' || skill.id === 'eu_clr_recovery' || skill.mastery === 'force') {
    return 'heal';
  }
  if (skill.mastery === 'warlock' || skill.kind === 'debuff') {
    return 'curse';
  }
  if (skill.mastery === 'cleric' || skill.mastery === 'bard' || skill.id === 'eu_wiz_earthquake') {
    return 'light';
  }
  return 'light';
}

export interface PotionCooldownState {
  hpPotionCooldownRemaining: number;
  hpPotionCooldownMax: number;
  mpPotionCooldownRemaining: number;
  mpPotionCooldownMax: number;
  pillCooldownRemaining: number;
  pillCooldownMax: number;
}

export function getPotionCooldownMax(
  race: Race,
  category: 'potion_hp' | 'potion_mp' | 'universal_pill'
): number {
  if (category === 'universal_pill') return 2.0;
  // Classic Silkroad Online Race Balance: Chinese = 1.0s spam pots, European = 15.0s!
  return race === 'european' ? 15.0 : 1.0;
}

export function getPotionCooldownState(player: PlayerState): PotionCooldownState {
  const hpMax = getPotionCooldownMax(player.race, 'potion_hp');
  const mpMax = getPotionCooldownMax(player.race, 'potion_mp');
  const pillMax = getPotionCooldownMax(player.race, 'universal_pill');
  return {
    hpPotionCooldownRemaining: Math.max(0, player.hpPotCd || 0),
    hpPotionCooldownMax: hpMax,
    mpPotionCooldownRemaining: Math.max(0, player.mpPotCd || 0),
    mpPotionCooldownMax: mpMax,
    pillCooldownRemaining: Math.max(0, player.pillCd || 0),
    pillCooldownMax: pillMax,
  };
}

const TWO_HANDED_WEAPONS: Set<WeaponType> = new Set([
  'spear',
  'glaive',
  'bow',
  'twohand',
  'dagger',
  'crossbow',
  'staff',
  'harp',
]);

const MAGIC_BASIC_WEAPONS: Set<WeaponType> = new Set([
  'staff',
  'warlock_rod',
  'cleric_rod',
  'harp',
]);

export function isTwoHandedWeapon(wt?: WeaponType): boolean {
  return !!wt && TWO_HANDED_WEAPONS.has(wt);
}

export function isMagicBasicWeapon(wt?: WeaponType): boolean {
  return !!wt && MAGIC_BASIC_WEAPONS.has(wt);
}

/**
 * Balanced SRO-authentic MP cost scaling:
 * - Scales proportionally with character level (relative to a standard STR build's MP pool)
 *   so MP potions and INT investment genuinely matter!
 * - Weapon skills: ~4.5% - 7.5% of reference STR MP
 * - Magic spells / Nukes / Buffs / Heals: ~10% - 19% of reference STR MP
 */
export function getSkillMpCost(
  skill: SkillDef,
  rank: number,
  playerLevel: number,
  mpCostMult = 1
): number {
  if (skill.kind === 'passive' || skill.mpCostBase <= 0) return 0;
  const lv = Math.max(1, playerLevel);
  // Sub-linear level curve (Lv1->Lv120 scales ~4.9x instead of 15x!) so MP stays meaningful without endgame inflation
  const refMp = 560 + Math.pow(lv, 0.72) * 58;
  let pct = 0.05;
  if (skill.kind === 'nuke') {
    pct = skill.reqMasteryLevel >= 60 ? 0.155 : skill.reqMasteryLevel >= 25 ? 0.135 : skill.reqMasteryLevel >= 12 ? 0.115 : 0.09;
  } else if (skill.damageType === 'magical') {
    pct = 0.095;
  } else if (skill.kind === 'buff' || skill.kind === 'heal' || skill.kind === 'summon' || skill.kind === 'debuff') {
    pct = 0.09;
  } else if (skill.kind === 'imbue') {
    pct = 0.075;
  } else if (skill.kind === 'aoe') {
    pct = skill.reqMasteryLevel >= 60 ? 0.082 : 0.064;
  } else if (skill.kind === 'dash') {
    pct = 0.068;
  } else {
    pct = 0.048;
  }
  const baseScale = Math.max(0.8, Math.min(1.3, skill.mpCostBase / 28));
  const rankMult = 1 + Math.max(0, rank - 1) * 0.025;
  const raw = Math.max(skill.mpCostBase * 1.6, refMp * pct * baseScale) * rankMult * mpCostMult;
  return Math.max(10, Math.round(raw));
}

export function expRequiredForLevel(level: number): number {
  return Math.round(140 * Math.pow(1.135, level - 1) * (1 + level * 0.12));
}

export function getMasterySum(player: PlayerState): number {
  let sum = 0;
  for (const lv of Object.values(player.masteries)) sum += lv;
  return sum;
}

/**
 * Automatically unlocks and scales ALL skills according to their Mastery level (ZERO SP required!).
 * Every skill with reqMasteryLevel <= masteryLevel unlocks immediately and grows in rank as Mastery rises.
 */
export function syncSkillsFromMasteries(player: PlayerState) {
  const nextSkills: Record<string, number> = {};
  for (const sk of ALL_SKILLS_LIST) {
    if (sk.race !== player.race) continue;
    const mLv = player.masteries[sk.mastery] || 0;
    if (mLv >= sk.reqMasteryLevel) {
      const autoRank = Math.min(sk.maxRank, 1 + Math.floor((mLv - sk.reqMasteryLevel) / 8));
      nextSkills[sk.id] = autoRank;
    }
  }
  player.skills = nextSkills;
}

export function computePlayerStats(player: PlayerState): ComputedStats {
  let bonusStr = 0;
  let bonusInt = 0;
  let bonusHp = 0;
  let bonusMp = 0;
  let alchemyLucky = 0;
  let phyAtkMin = 0;
  let phyAtkMax = 0;
  let magAtkMin = 0;
  let magAtkMax = 0;
  let phyDef = 0;
  let magDef = 0;
  let critRate = 5;
  let blockRate = 0;
  let parryRate = 8;
  let damagePctFromEquip = 0;

  let armorPiecesCount = 0;
  let armorSpeedBonusSum = 0;
  let armorMpReduceSum = 0;

  for (const item of Object.values(player.equipment)) {
    if (!item) continue;
    const atkMult = getEffectivePlusStatMult(item.plus || 0);
    const defMult = getArmorPlusStatMult(item.plus || 0);
    if (item.phyAtkMin) phyAtkMin += item.phyAtkMin * atkMult;
    if (item.phyAtkMax) phyAtkMax += item.phyAtkMax * atkMult;
    if (item.magAtkMin) magAtkMin += item.magAtkMin * atkMult;
    if (item.magAtkMax) magAtkMax += item.magAtkMax * atkMult;
    if (item.phyDef) phyDef += item.phyDef * defMult;
    if (item.magDef) magDef += item.magDef * defMult;
    if (item.critRate) critRate += item.critRate;
    if (item.blockRate) blockRate += item.blockRate;
    if (item.parryRate) parryRate += item.parryRate;
    if (item.armorClass) {
      armorPiecesCount += 1;
      armorSpeedBonusSum += ARMOR_CLASS_META[item.armorClass].speedBonus;
      armorMpReduceSum += ARMOR_CLASS_META[item.armorClass].mpReduce;
    }
    if (item.blueStats) {
      bonusStr += item.blueStats.str || 0;
      bonusInt += item.blueStats.int || 0;
      bonusHp += item.blueStats.hp || 0;
      bonusMp += item.blueStats.mp || 0;
      alchemyLucky += item.blueStats.lucky || 0;
      critRate += item.blueStats.critBonus || 0;
      damagePctFromEquip += item.blueStats.damagePct || 0;
    }
  }

  const totalStr = player.str + bonusStr;
  const totalInt = player.int + bonusInt;

  // Passive skill bonuses
  let hpPctBonus = 0;
  let mpPctBonus = 0;
  let phyAtkPct = damagePctFromEquip;
  let magAtkPct = damagePctFromEquip;
  let critDmgMult = 1.65;
  let speedPct = armorPiecesCount > 0 ? (armorSpeedBonusSum / armorPiecesCount) * 100 : 0;

  for (const [sid, rank] of Object.entries(player.skills)) {
    if (rank <= 0) continue;
    const def = getSkillDef(sid);
    if (!def || def.kind !== 'passive' || !def.passiveBonus) continue;
    const pb = def.passiveBonus;
    if (pb.blockAdd) blockRate += pb.blockAdd * rank;
    if (pb.hpPct) hpPctBonus += pb.hpPct * rank;
    if (pb.mpPct) mpPctBonus += pb.mpPct * rank;
    if (pb.phyAtkPct) phyAtkPct += pb.phyAtkPct * rank;
    if (pb.magAtkPct) magAtkPct += pb.magAtkPct * rank;
    if (pb.parryAdd) parryRate += pb.parryAdd * rank;
    if (pb.phyDefAdd) phyDef += pb.phyDefAdd * rank;
    if (pb.magDefAdd) magDef += pb.magDefAdd * rank;
    if (pb.critDmgPct) critDmgMult += (pb.critDmgPct * rank) / 100;
    if (pb.speedPct) speedPct += pb.speedPct * rank;
  }

  // Active Buffs
  let snowShieldPct = 0;
  let statusResistPct = 0;
  let hpMaxPctMod = 0;
  let defPctMod = 0;
  for (const b of player.buffs) {
    const e = b.effects;
    if (e.phyAtkPct) phyAtkPct += e.phyAtkPct;
    if (e.magAtkPct) magAtkPct += e.magAtkPct;
    if (e.phyDefAdd) phyDef += e.phyDefAdd;
    if (e.magDefAdd) magDef += e.magDefAdd;
    if (e.blockAdd) blockRate += e.blockAdd;
    if (e.parryAdd) parryRate += e.parryAdd;
    if (e.speedPct) speedPct += e.speedPct;
    if (e.snowShieldPct) snowShieldPct = Math.max(snowShieldPct, e.snowShieldPct);
    if (e.statusResistPct) statusResistPct = Math.max(statusResistPct, e.statusResistPct);
    if (e.critAdd) critRate += e.critAdd;
    if (e.hpMaxPctMod) hpMaxPctMod += e.hpMaxPctMod;
    if (e.defPctMod) defPctMod += e.defPctMod;
  }

  // Active Mount speed bonus
  const activeMount = player.pets.find((p) => p.active && (p.type === 'mount' || p.type === 'transport'));
  if (activeMount) {
    const pDef = getPetDef(activeMount.defId);
    if (pDef?.speedBonus) speedPct += pDef.speedBonus * 100;
  }

  // Fellow Pets passive buffs (Regular Phoenix + VIP Fellow Pets!)
  const activeAtkPet = player.pets.find((p) => p.active && p.type === 'attack' && p.hp > 0);
  if (activeAtkPet) {
    if (activeAtkPet.defId === 'atk_phoenix') {
      phyAtkPct += 15;
      magAtkPct += 15;
    } else if (activeAtkPet.defId === 'atk_vip_phoenix') {
      magAtkPct += 8;
    } else if (activeAtkPet.defId === 'atk_vip_tiger') {
      phyAtkPct += 8;
    } else if (activeAtkPet.defId === 'atk_vip_qilin') {
      phyDef = Math.round(phyDef * 1.1 + 35);
      magDef = Math.round(magDef * 1.1 + 35);
      speedPct += 10;
    }
  }

  // Active VIP F10 Buffs (Premium Gold Time Plus, +20% Dmg, +20% HP/MP!)
  let vipDefPct = 0;
  for (const vb of player.activeVipBuffs || []) {
    const e = vb.effects;
    if (e.phyAtkPct) phyAtkPct += e.phyAtkPct;
    if (e.magAtkPct) magAtkPct += e.magAtkPct;
    if (e.phyDefPct) vipDefPct += e.phyDefPct;
    if (e.hpMpPct) {
      hpPctBonus += e.hpMpPct;
      mpPctBonus += e.hpMpPct;
    }
    if (e.strAdd) bonusStr += e.strAdd;
    if (e.intAdd) bonusInt += e.intAdd;
    if (e.alchemyLuck) alchemyLucky += e.alchemyLuck;
  }

  // Devil Spirit Passive (+15% Grade A / +20% Grade S HP/MP + plus scaling) & Active Transformation!
  const devilEq = player.equipment.devil_spirit;
  if (devilEq) {
    const dPlus = devilEq.plus || 0;
    const basePct = devilEq.devilGrade === 'S' ? 20 : 15;
    hpPctBonus += basePct + dPlus * 2;
    mpPctBonus += basePct + dPlus * 2;
    if (player.devilSpiritActive) {
      phyAtkPct += 20 + dPlus * 2;
      magAtkPct += 20 + dPlus * 2;
      speedPct += 20;
    }
  }

  // Base SRO STR / INT scaling (European: -20% base HP, +18% burst damage, 15s potions!)
  const raceHpScale = player.race === 'european' ? 0.80 : 1.0;
  const raceDmgScale = player.race === 'european' ? 1.18 : 1.0;
  const totalStrVip = player.str + bonusStr;
  const totalIntVip = player.int + bonusInt;

  const hpBuffMult = Math.max(0.25, 1 + hpMaxPctMod / 100);
  const defBuffMult = Math.max(0.25, 1 + defPctMod / 100);

  const maxHp = Math.round(
    (180 + player.level * 36 + totalStrVip * 24 + bonusHp) *
      (1 + hpPctBonus / 100) *
      raceHpScale *
      hpBuffMult
  );
  const maxMp = Math.round((150 + player.level * 28 + totalIntVip * 24 + bonusMp) * (1 + mpPctBonus / 100));

  // Physical & Magical Balance (classic SRO STR/INT balance 55%..100%)
  const refStat = 20 + player.level * 4;
  const phyBalance = Math.min(1.0, Math.max(0.55, 0.55 + (totalStrVip / (refStat * 1.15)) * 0.45));
  const magBalance = Math.min(1.0, Math.max(0.55, 0.55 + (totalIntVip / (refStat * 1.15)) * 0.45));

  const zerkDmgMult = player.zerkActive ? 2.0 : 1.0;
  const zerkSpeedAdd = player.zerkActive ? 100 : 0;
  const devilAtkSpd = player.devilSpiritActive ? 1.2 : 1.0;
  const zerkAtkSpd = (player.zerkActive ? 1.35 : 1.0) * devilAtkSpd;

  // Weapon + Enhancement carries primary ATK scaling (+15 deals ~2.5-3.0x real output vs +0!); STR/INT adds base + balance!
  const basePhy = (8 + totalStrVip * 0.42 + phyAtkMin) * (1 + phyAtkPct / 100) * raceDmgScale * zerkDmgMult;
  const basePhyMax = (14 + totalStrVip * 0.56 + phyAtkMax) * (1 + phyAtkPct / 100) * raceDmgScale * zerkDmgMult;
  const baseMag = (8 + totalIntVip * 0.45 + magAtkMin) * (1 + magAtkPct / 100) * raceDmgScale * zerkDmgMult;
  const baseMagMax = (14 + totalIntVip * 0.58 + magAtkMax) * (1 + magAtkPct / 100) * raceDmgScale * zerkDmgMult;

  const finalPhyDef = Math.round((12 + totalStrVip * 1.1 + phyDef) * (1 + vipDefPct / 100) * defBuffMult);
  const finalMagDef = Math.round((12 + totalIntVip * 1.15 + magDef) * (1 + vipDefPct / 100) * defBuffMult);

  const mpCostMult = Math.max(0.65, 1 - (armorPiecesCount > 0 ? armorMpReduceSum / armorPiecesCount : 0));
  const hasSlow = player.statuses.some((s) => s.type === 'frostbite' || s.type === 'slow_all');
  const slowMult = hasSlow ? 0.6 : 1.0;

  const moveSpeed = Math.round(175 * (1 + (speedPct + zerkSpeedAdd) / 100) * slowMult);

  return {
    maxHp,
    maxMp,
    bonusStr,
    bonusInt,
    alchemyLucky,
    phyAtkMin: Math.round(basePhy),
    phyAtkMax: Math.round(Math.max(basePhy + 2, basePhyMax)),
    magAtkMin: Math.round(baseMag),
    magAtkMax: Math.round(Math.max(baseMag + 2, baseMagMax)),
    phyDef: finalPhyDef,
    magDef: finalMagDef,
    phyBalance,
    magBalance,
    critRate: Math.min(75, Math.round(critRate)),
    critDmgMult,
    blockRate: player.equipment.shield ? Math.min(68, Math.round(blockRate)) : 0,
    parryRate: Math.min(60, Math.round(parryRate)),
    moveSpeed,
    attackSpeed: zerkAtkSpd * slowMult,
    mpCostMult,
    snowShieldPct,
    statusResistPct,
    maxMasterySum: player.race === 'chinese' ? player.level * 3 : player.level * 2,
    currentMasterySum: getMasterySum(player),
  };
}

export function calculateSkillDamage(
  stats: ComputedStats,
  player: PlayerState,
  target: MonsterEntity,
  skill: SkillDef | null,
  rank: number
): { damage: number; isCrit: boolean; isMagical: boolean } {
  const dmgType = skill?.damageType || (isMagicBasicWeapon(player.equipment.weapon?.weaponType) ? 'magical' : 'physical');
  const powerPct = skill ? (skill.powerPct || 100) + (rank - 1) * 14 : 100;
  const flatPower = skill ? (skill.flatPower || 0) * (1 + (rank - 1) * 0.35) : 0;

  const rollPhy = stats.phyAtkMin + Math.random() * (stats.phyAtkMax - stats.phyAtkMin);
  const rollMag = stats.magAtkMin + Math.random() * (stats.magAtkMax - stats.magAtkMin);

  let rawAtk = 0;
  let targetDef = 0;
  let isMagical = false;

  if (dmgType === 'magical') {
    rawAtk = (rollMag * stats.magBalance + flatPower) * (powerPct / 100);
    targetDef = target.magDef;
    isMagical = true;
  } else if (dmgType === 'hybrid') {
    rawAtk = ((rollPhy * 0.5 + rollMag * 0.65) + flatPower) * (powerPct / 100);
    targetDef = (target.phyDef + target.magDef) * 0.48;
    isMagical = true;
  } else {
    rawAtk = (rollPhy * stats.phyBalance + flatPower) * (powerPct / 100);
    targetDef = target.phyDef;
  }

  // Imbue bonus damage (applies to basic attacks & weapon skills, including Rogue Poison Weapon!)
  if (player.activeImbue && (!skill || skill.kind === 'attack' || skill.kind === 'aoe')) {
    if (player.activeImbue === 'poison') {
      rawAtk += rollPhy * stats.phyBalance * 0.32 + 20 + player.level * 3;
    } else {
      const imbueMult = player.activeImbue === 'fire' ? 0.45 : player.activeImbue === 'lightning' ? 0.38 : 0.34;
      rawAtk += rollMag * stats.magBalance * imbueMult;
    }
  }

  // Rogue Stealth Ambush Bonus (+60% first strike out of Stealth!)
  const stealthBuff = player.buffs.find((b) => b.effects.stealth && b.effects.stealthBonusPct);
  if (stealthBuff?.effects.stealthBonusPct) {
    rawAtk *= 1 + stealthBuff.effects.stealthBonusPct / 100;
  }

  // Target debuffs (weaken_def)
  const defDown = target.statuses.find((s) => s.type === 'weaken_def');
  if (defDown) {
    targetDef *= 1 - defDown.power;
  }

  // Knockdown stab bonus
  if (skill?.bonusVsKnockdown && target.statuses.some((s) => s.type === 'knockdown')) {
    rawAtk *= 1 + skill.bonusVsKnockdown;
  }

  // Level-normalized Defense mitigation formula (smooth Lv1 -> Lv120, never collapses to 0.2%!)
  const defScale = 100 + Math.max(1, target.level) * 18;
  const mitigation = defScale / (defScale + Math.max(0, targetDef) * 0.85);
  let dmg = rawAtk * mitigation;

  // Level difference scaling (smooth so players don't hit 0)
  const lvDiff = player.level - target.level;
  if (lvDiff < -10) dmg *= Math.max(0.25, 1 + (lvDiff + 10) * 0.04);

  // Critical hit check
  const isCrit = Math.random() * 100 < stats.critRate;
  if (isCrit) {
    dmg *= stats.critDmgMult;
  }

  return { damage: Math.max(1, Math.round(dmg)), isCrit, isMagical };
}

export function rollMonsterDrops(
  monster: MonsterEntity,
  dropMult = 1.0,
  rewardMult = 1.0
): { gold: number; items: ItemInstance[] } {
  if (rewardMult <= 0) {
    return { gold: 0, items: [] };
  }
  const tpl = getMonsterTemplate(monster.templateId);
  const gCfg = MONSTER_GRADE_CONFIG[monster.grade];
  const dMult = Math.max(0, dropMult * rewardMult);
  const baseGoldMin = tpl ? tpl.goldMin : 30 * monster.level;
  const baseGoldMax = tpl ? tpl.goldMax : 60 * monster.level;
  const gold = Math.round((baseGoldMin + Math.random() * (baseGoldMax - baseGoldMin)) * gCfg.goldMult * rewardMult);

  const items: ItemInstance[] = [];
  const deg = getDegreeForLevel(monster.level);

  // Potions drop
  if (Math.random() < Math.min(0.9, 0.24 * dMult)) {
    const potTier = monster.level >= 85 ? 'xl' : monster.level >= 50 ? 'l' : monster.level >= 20 ? 'm' : 's';
    items.push(createConsumable(Math.random() < 0.55 ? `hp_pot_${potTier}` : `mp_pot_${potTier}`, 1 + Math.floor(Math.random() * 2)));
  }

  // Elixir & Direct Complete Alchemy Stone drops (ZERO element / tablet junk!)
  const elixirChance = Math.min(0.95, 0.045 * gCfg.rareDropMult * dMult);
  if (Math.random() < elixirChance) {
    const elixirs = ['elixir_weapon', 'elixir_armor', 'elixir_shield', 'elixir_accessory'];
    items.push(createConsumable(elixirs[Math.floor(Math.random() * elixirs.length)], 1));
  }

  // Lucky Powder drop
  if (Math.random() < Math.min(0.65, 0.04 * gCfg.rareDropMult * dMult)) {
    items.push(createConsumable('lucky_powder', 1));
  }

  // Direct complete Alchemy Stones (STR, INT, HP, MP, Lucky, Steady, Attribute + Astral/Immortal!)
  const stoneChance = Math.min(0.92, 0.065 * gCfg.rareDropMult * dMult);
  if (Math.random() < stoneChance) {
    const stones = [
      'stone_str',
      'stone_int',
      'stone_hp',
      'stone_mp',
      'stone_lucky',
      'stone_steady',
      'attr_stone',
    ];
    items.push(createConsumable(stones[Math.floor(Math.random() * stones.length)], 1));
  }

  if (monster.grade === 'giant' || monster.grade === 'giant_party' || monster.grade === 'party' || monster.isUnique) {
    if (Math.random() < Math.min(0.98, (monster.isUnique ? 0.92 : monster.grade === 'party' ? 0.14 : 0.34) * dMult)) {
      items.push(createConsumable(Math.random() < 0.58 ? 'stone_astral' : 'stone_immortal', 1));
    }
  }

  // Equipment drop
  const equipChance = monster.isUnique ? 1.0 : Math.min(0.88, 0.08 * Math.sqrt(gCfg.rareDropMult) * dMult);
  const equipRolls = monster.isUnique ? 3 : 1;
  for (let r = 0; r < equipRolls; r++) {
    if (Math.random() >= equipChance) continue;
    let rarity: ItemRarity = 'normal';
    const roll = Math.random() * 100;
    const sealBoost = (monster.isUnique ? 14 : gCfg.rareDropMult) * dMult;
    if (roll < 0.22 * sealBoost) rarity = 'sun';
    else if (roll < 0.85 * sealBoost) rarity = 'som';
    else if (roll < 2.6 * sealBoost) rarity = 'sos';
    else if (roll < 36) rarity = 'magic';

    const slots: EquipSlot[] = ['weapon', 'shield', 'head', 'chest', 'shoulder', 'legs', 'hands', 'feet', 'ring1', 'necklace', 'earring'];
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const weapons: WeaponType[] = ['sword', 'blade', 'spear', 'glaive', 'bow', 'twohand', 'dagger', 'crossbow', 'staff', 'warlock_rod', 'cleric_rod', 'harp'];
    const armors: ArmorClass[] = ['armor', 'protector', 'garment'];
    items.push(
      generateEquipmentItem({
        degree: deg,
        slot,
        rarity,
        weaponType: slot === 'weapon' ? weapons[Math.floor(Math.random() * weapons.length)] : undefined,
        armorClass: ['head', 'chest', 'shoulder', 'legs', 'hands', 'feet'].includes(slot)
          ? armors[Math.floor(Math.random() * armors.length)]
          : undefined,
      })
    );
  }

  // Unique Boss bonus: Advanced Elixir or Dimension Hole
  if (monster.isUnique) {
    if (monster.level >= 60 && Math.random() < 0.55) {
      items.push(createConsumable(monster.level >= 100 ? 'adv_elixir_b' : 'adv_elixir_a', 1));
    }
    const holeStar = monster.level >= 95 ? 4 : monster.level >= 80 ? 3 : monster.level >= 55 ? 2 : 1;
    items.push(createConsumable(`dim_hole_${holeStar}`, 1));
  }

  return { gold, items };
}
