import { createConsumable, generateEquipmentItem, getDegreeForLevel } from '../data/itemsAndEquipment';
import { getMonsterTemplate } from '../data/monstersAndBosses';
import { getZoneAt } from '../data/worldMap';
import {
  AutoBotConfig,
  GroundDrop,
  ItemInstance,
  OfflineRewardSummary,
  PlayerState,
} from '../types/game';
import { addItemToInventory } from './AlchemySystem';

export function createDefaultAutoBotConfig(x: number, y: number): AutoBotConfig {
  return {
    enabled: false,
    centerX: x,
    centerY: y,
    radius: 520,
    autoHpEnabled: true,
    autoMpEnabled: true,
    hpPotThreshold: 65,
    mpPotThreshold: 50,
    useUniversalPill: true,
    petPotThreshold: 60,
    attackSkills: [],
    buffSkills: [],
    imbueSkill: null,
    autoZerkOnSpecial: true,
    lootFilter: {
      gold: true,
      elixir: true,
      stones: true,
      materials: true,
      normalEquip: false,
      magicEquip: true,
      sealEquip: true,
      potions: true,
    },
    autoTownLoop: {
      enabled: true,
      returnOnOutOfHpPot: true,
      returnOnOutOfMpPot: true,
      returnOnLowHpPot: 0,
      returnOnLowMpPot: 0,
      returnOnFullInv: true,
      returnOnLowDura: false,
      targetHpPotCount: 40,
      targetMpPotCount: 40,
      sellNormalEquip: true,
      depositSeals: true,
    },
    offlineIdleEnabled: true,
  };
}

export function matchesLootFilter(drop: GroundDrop, filter: AutoBotConfig['lootFilter']): boolean {
  if (drop.gold) return filter.gold;
  const it = drop.item;
  if (!it) return false;
  if (it.category === 'elixir' || it.category === 'adv_elixir') return filter.elixir;
  if (it.category === 'magic_stone' || it.category === 'attr_stone' || it.category === 'lucky_powder') {
    return filter.stones;
  }
  if (it.category === 'element' || it.category === 'fgw_talisman' || it.category === 'dimension_hole') return filter.materials;
  if (it.category === 'potion_hp' || it.category === 'potion_mp' || it.category === 'universal_pill') return filter.potions;
  if (it.category === 'equipment') {
    if (it.rarity === 'sos' || it.rarity === 'som' || it.rarity === 'sun') return filter.sealEquip;
    if (it.rarity === 'magic') return filter.magicEquip;
    return filter.normalEquip;
  }
  return true;
}

export function countPotions(player: PlayerState, category: 'potion_hp' | 'potion_mp'): number {
  return player.inventory.filter((i) => i.category === category).reduce((s, i) => s + i.quantity, 0);
}

/**
 * Returns true if the specified buff skill is currently active on the player with > minRemainingSec left.
 */
export function hasActiveBuff(player: PlayerState, skillId: string, minRemainingSec = 1.0): boolean {
  return player.buffs.some((b) => b.skillId === skillId && b.duration > minRemainingSec);
}

/**
 * Returns true if the player's active Imbue is still running with > minRemainingSec left.
 */
export function hasActiveImbue(player: PlayerState, imbueElement?: string | null, minRemainingSec = 1.0): boolean {
  if (!player.activeImbue || player.imbueTimer <= minRemainingSec) return false;
  if (imbueElement && player.activeImbue !== imbueElement) return false;
  return true;
}

/**
 * Strict SRO Auto Town Loop trigger:
 * ONLY returns to town when one of the 3 enabled real exhaustion conditions is met:
 *   1. HP Potions completely exhausted in bag (hpPotionCount === 0)
 *   2. MP Potions completely exhausted in bag (mpPotionCount === 0)
 *   3. Inventory is 100% full
 * NEVER triggers merely because current MP bar is low while MP potions remain in bag!
 */
export function shouldTriggerTownLoop(player: PlayerState, cfg: AutoBotConfig): string | null {
  if (!cfg.autoTownLoop.enabled) return null;
  const checkHp = cfg.autoTownLoop.returnOnOutOfHpPot ?? true;
  const checkMp = cfg.autoTownLoop.returnOnOutOfMpPot ?? true;
  if (checkHp && countPotions(player, 'potion_hp') === 0) return 'Hết sạch bình HP trong túi';
  if (checkMp && countPotions(player, 'potion_mp') === 0) return 'Hết sạch bình MP trong túi';
  if (cfg.autoTownLoop.returnOnFullInv && player.inventory.length >= player.inventoryCapacity) {
    return 'Túi đồ đã đầy 100%';
  }
  return null;
}

export function executeTownMaintenance(player: PlayerState, cfg: AutoBotConfig): string[] {
  const logs: string[] = [];

  // 1. Sell normal equipment junk
  if (cfg.autoTownLoop.sellNormalEquip) {
    let sold = 0;
    let earned = 0;
    for (let i = player.inventory.length - 1; i >= 0; i--) {
      const it = player.inventory[i];
      if (it.category === 'equipment' && it.rarity === 'normal' && (it.plus || 0) === 0) {
        earned += it.sellPrice;
        player.gold += it.sellPrice;
        player.inventory.splice(i, 1);
        sold += 1;
      }
    }
    if (sold > 0) logs.push(`Auto-Bot bán ${sold} đồ trắng thu +${earned.toLocaleString()} Vàng.`);
  }

  // 2. Deposit SOS/SOM/SUN rare items to Storage
  if (cfg.autoTownLoop.depositSeals) {
    let deposited = 0;
    for (let i = player.inventory.length - 1; i >= 0; i--) {
      const it = player.inventory[i];
      if (it.category === 'equipment' && (it.rarity === 'sos' || it.rarity === 'som' || it.rarity === 'sun')) {
        player.storage.push(it);
        player.inventory.splice(i, 1);
        deposited += 1;
      }
    }
    if (deposited > 0) logs.push(`Auto-Bot cất ${deposited} trang bị SOS/SOM/SUN vào Kho.`);
  }

  // 3. Repair all equipped items
  let repairCost = 0;
  for (const eq of Object.values(player.equipment)) {
    if (eq && eq.maxDurability && eq.durability !== undefined && eq.durability < eq.maxDurability) {
      const missing = eq.maxDurability - eq.durability;
      repairCost += Math.round(missing * (2 + eq.degree * 3));
      eq.durability = eq.maxDurability;
    }
  }
  if (repairCost > 0) {
    player.gold = Math.max(0, player.gold - repairCost);
    logs.push(`Auto-Bot sửa toàn bộ trang bị (-${repairCost.toLocaleString()} Vàng).`);
  }

  // 4. Restock HP/MP potions & Return Scrolls
  const tier = player.level >= 85 ? 'xl' : player.level >= 50 ? 'l' : player.level >= 20 ? 'm' : 's';
  const needHp = Math.max(0, cfg.autoTownLoop.targetHpPotCount - countPotions(player, 'potion_hp'));
  if (needHp > 0) {
    const sample = createConsumable(`hp_pot_${tier}`, needHp);
    const totalCost = sample.buyPrice * needHp;
    const canBuy = Math.min(needHp, Math.floor(player.gold / Math.max(1, sample.buyPrice)));
    if (canBuy > 0) {
      player.gold -= sample.buyPrice * canBuy;
      addItemToInventory(player, createConsumable(`hp_pot_${tier}`, canBuy));
      logs.push(`Auto-Bot mua ${canBuy} Bình HP (${(sample.buyPrice * canBuy).toLocaleString()} Vàng).`);
    } else if (totalCost > 0) {
      logs.push('Auto-Bot không đủ Vàng mua thêm Bình HP.');
    }
  }

  const needMp = Math.max(0, cfg.autoTownLoop.targetMpPotCount - countPotions(player, 'potion_mp'));
  if (needMp > 0) {
    const sample = createConsumable(`mp_pot_${tier}`, needMp);
    const canBuy = Math.min(needMp, Math.floor(player.gold / Math.max(1, sample.buyPrice)));
    if (canBuy > 0) {
      player.gold -= sample.buyPrice * canBuy;
      addItemToInventory(player, createConsumable(`mp_pot_${tier}`, canBuy));
      logs.push(`Auto-Bot mua ${canBuy} Bình MP.`);
    }
  }

  const hasScroll = player.inventory.some((i) => i.templateId === 'return_scroll');
  if (!hasScroll && player.gold >= 600) {
    player.gold -= 600;
    addItemToInventory(player, createConsumable('return_scroll', 5));
  }

  return logs;
}

export function calculateOfflineIdleRewards(
  player: PlayerState,
  autoBot: AutoBotConfig,
  lastSavedAt: number
): OfflineRewardSummary | null {
  if (!autoBot.offlineIdleEnabled) return null;
  const elapsedSeconds = Math.floor((Date.now() - lastSavedAt) / 1000);
  if (elapsedSeconds < 120) return null; // Minimum 2 minutes away

  const cappedSec = Math.min(elapsedSeconds, 12 * 3600); // Cap at 12 hours
  const zone = getZoneAt(autoBot.centerX || player.x, autoBot.centerY || player.y, player.currentMapId);
  const targetZone = zone.isTown ? getZoneAt(player.x, player.y, player.currentMapId) : zone;
  const mobId = targetZone.monsterTemplateIds[0] || 'mangyang';
  const tpl = getMonsterTemplate(mobId);

  const killsPerMin = 4.2;
  const killsEstimated = Math.max(1, Math.floor((cappedSec / 60) * killsPerMin));
  const expPerKill = tpl ? tpl.expReward : 40 * player.level;
  const goldPerKill = tpl ? (tpl.goldMin + tpl.goldMax) / 2 : 45 * player.level;

  const expGained = Math.round(killsEstimated * expPerKill * 0.72);
  const goldGained = Math.round(killsEstimated * goldPerKill * 0.8);

  const itemsFound: ItemInstance[] = [];
  const deg = getDegreeForLevel(tpl ? tpl.level : player.level);
  const elixirCount = Math.min(12, Math.floor(killsEstimated / 35));
  if (elixirCount > 0) itemsFound.push(createConsumable('elixir_weapon', elixirCount));
  const powderCount = Math.min(15, Math.floor(killsEstimated / 25));
  if (powderCount > 0) itemsFound.push(createConsumable('lucky_powder', powderCount));
  if (killsEstimated >= 60) {
    itemsFound.push(
      generateEquipmentItem({
        degree: deg,
        slot: Math.random() < 0.5 ? 'weapon' : 'chest',
        rarity: killsEstimated >= 300 ? 'sos' : 'magic',
      })
    );
  }

  return {
    elapsedSeconds: cappedSec,
    zoneName: targetZone.isTown ? 'Bãi Quái Quanh Thành' : targetZone.name,
    expGained,
    goldGained,
    killsEstimated,
    itemsFound,
  };
}
