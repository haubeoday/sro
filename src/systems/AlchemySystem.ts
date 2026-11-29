import { ENHANCE_CONFIG } from '../data/alchemyConfig';
import { getElixirTargetForSlot } from '../data/itemsAndEquipment';
import { ItemInstance, PlayerState } from '../types/game';

export interface AlchemyResult {
  success: boolean;
  destroyed?: boolean;
  message: string;
  newPlus?: number;
}

export function getEnhancePreview(
  player: PlayerState,
  equip: ItemInstance,
  useLuckyPowder: boolean,
  useVipPowder = false
) {
  const curPlus = equip.plus || 0;
  const maxPlus = equip.slot === 'devil_spirit' ? 10 : 15;
  if (curPlus >= maxPlus) {
    return { canEnhance: false, chance: 0, destroyRisk: 0, astralSafe: false, immortalSafe: false };
  }
  const tier = ENHANCE_CONFIG[Math.min(ENHANCE_CONFIG.length - 1, curPlus)];
  const luckyPowderBonus = useVipPowder ? 15 : useLuckyPowder ? 12 : 0;
  const itemLucky = equip.blueStats?.lucky || 0;
  const avatarLucky =
    (player.equipment.avatar_hat?.blueStats?.lucky || 0) +
    (player.equipment.avatar_dress?.blueStats?.lucky || 0) +
    (player.equipment.avatar_attach?.blueStats?.lucky || 0) +
    (player.equipment.devil_spirit?.blueStats?.lucky || 0);
  const vipBuffLuck = (player.activeVipBuffs || []).reduce((s, b) => s + (b.effects.alchemyLuck || 0), 0);

  const chance = Math.min(98, tier.baseSuccessPct + luckyPowderBonus + itemLucky + avatarLucky + vipBuffLuck);
  const astralSafe = curPlus >= 4 && (equip.blueStats?.astral || 0) > 0;
  const immortalSafe = curPlus >= 5 && (equip.blueStats?.immortal || 0) > 0;

  return {
    canEnhance: true,
    chance,
    destroyRisk: equip.slot === 'devil_spirit' ? 0 : immortalSafe ? 0 : tier.destroyRiskPct,
    astralSafe,
    immortalSafe,
  };
}

export function performEnhance(
  player: PlayerState,
  equipUid: string,
  useLuckyPowder: boolean,
  useAdvElixirId: string | null,
  useVipPowder = false
): AlchemyResult {
  const equip = findItemAnywhere(player, equipUid);
  if (!equip || equip.category !== 'equipment') {
    return { success: false, message: 'Không tìm thấy trang bị hợp lệ.' };
  }

  const curPlus = equip.plus || 0;
  const maxPlus = equip.slot === 'devil_spirit' ? 10 : 15;
  if (curPlus >= maxPlus) {
    return { success: false, message: `Trang bị đã đạt giới hạn tối đa +${maxPlus}!` };
  }

  // Devil Spirit upgrade (+1 -> +10 using vip_devil_stone)
  if (equip.slot === 'devil_spirit') {
    if (!consumeStackItem(player, 'vip_devil_stone', 1)) {
      return { success: false, message: 'Thiếu Đá Nâng Cấp Devil Spirit (mua tại Tab 2 Siêu Thị F10)!' };
    }
    let vipPowUsed = false;
    if (useVipPowder && consumeStackItem(player, 'vip_lucky_powder', 1)) vipPowUsed = true;
    const preview = getEnhancePreview(player, equip, false, vipPowUsed);
    if (Math.random() * 100 < preview.chance) {
      equip.plus = curPlus + 1;
      return { success: true, newPlus: equip.plus, message: `🔥 NÂNG CẤP DEVIL SPIRIT THÀNH CÔNG lên +${equip.plus}!` };
    }
    return { success: false, newPlus: curPlus, message: `Nâng cấp Devil Spirit thất bại (vẫn giữ nguyên +${curPlus}).` };
  }

  // Advanced Elixir (+1 or +2 guaranteed, 1 use per item)
  if (useAdvElixirId) {
    if (equip.advElixirUsed) {
      return { success: false, message: 'Món đồ này đã từng dùng Dược Nâng Cao rồi!' };
    }
    const advItem = consumeStackItem(player, useAdvElixirId, 1);
    if (!advItem) return { success: false, message: 'Không có Dược Nâng Cao trong túi đồ!' };
    const add = advItem.advPlus || 1;
    equip.plus = Math.min(15, curPlus + add);
    equip.advElixirUsed = true;
    return {
      success: true,
      newPlus: equip.plus,
      message: `Thành công rực rỡ! Dược Nâng Cao đã cường hóa [${equip.name}] lên +${equip.plus}!`,
    };
  }

  // Standard Elixir
  const neededTarget = getElixirTargetForSlot(equip.slot);
  const elixirTemplateId = `elixir_${neededTarget}`;
  if (!consumeStackItem(player, elixirTemplateId, 1)) {
    return { success: false, message: `Thiếu Luyện Kim Dược (${neededTarget}) trong túi đồ!` };
  }

  let powderUsed = false;
  let vipPowderUsed = false;
  if (useVipPowder && consumeStackItem(player, 'vip_lucky_powder', 1)) {
    vipPowderUsed = true;
  } else if (useLuckyPowder && consumeStackItem(player, 'lucky_powder', 1)) {
    powderUsed = true;
  }

  const preview = getEnhancePreview(player, equip, powderUsed, vipPowderUsed);
  const roll = Math.random() * 100;

  if (roll < preview.chance) {
    equip.plus = curPlus + 1;
    return {
      success: true,
      newPlus: equip.plus,
      message: `CƯỜNG HÓA THÀNH CÔNG! [${equip.name}] đã đạt +${equip.plus}!`,
    };
  }

  // Failed!
  const tier = ENHANCE_CONFIG[Math.min(ENHANCE_CONFIG.length - 1, curPlus)];
  if (curPlus >= 5 && Math.random() * 100 < tier.destroyRiskPct) {
    if ((equip.blueStats?.immortal || 0) > 0) {
      equip.blueStats!.immortal = (equip.blueStats!.immortal || 1) - 1;
      const dropTo = (equip.blueStats?.astral || 0) > 0 ? 4 : 0;
      if (dropTo === 4) equip.blueStats!.astral = (equip.blueStats!.astral || 1) - 1;
      equip.plus = dropTo;
      return {
        success: false,
        newPlus: dropTo,
        message: `Thất bại! Đá Bất Tử (Immortal) đã cứu [${equip.name}] không bị vỡ (rớt về +${dropTo}).`,
      };
    } else {
      removeItemAnywhere(player, equipUid);
      return {
        success: false,
        destroyed: true,
        message: `Cường hóa thất bại! [${equip.name}] đã VỠ TAN vì không gắn Đá Bất Tử!`,
      };
    }
  }

  // Non-destructive failure: check Astral Stone (+4 safe)
  if (curPlus >= 4 && (equip.blueStats?.astral || 0) > 0) {
    equip.blueStats!.astral = (equip.blueStats!.astral || 1) - 1;
    equip.plus = 4;
    return {
      success: false,
      newPlus: 4,
      message: `Thất bại! Đá Tinh Tú (Astral) giữ [${equip.name}] ở mức +4 thay vì rớt về +0!`,
    };
  }

  equip.plus = 0;
  return {
    success: false,
    newPlus: 0,
    message: `Cường hóa thất bại! [${equip.name}] bị rớt về +0.`,
  };
}

export function applyMagicOrAttrStone(player: PlayerState, equipUid: string, stoneTemplateId: string): AlchemyResult {
  const equip = findItemAnywhere(player, equipUid);
  if (!equip || equip.category !== 'equipment') {
    return { success: false, message: 'Hãy chọn 1 món trang bị hợp lệ.' };
  }

  const stone = consumeStackItem(player, stoneTemplateId, 1);
  if (!stone) return { success: false, message: 'Không tìm thấy viên Đá này trong túi đồ.' };

  if (stone.category === 'attr_stone') {
    const newPct = 40 + Math.floor(Math.random() * 61); // 40%..100%
    equip.whitePercent = newPct;
    return {
      success: true,
      message: `Đá Thuộc Tính thành công! Chỉ số trắng của [${equip.name}] nay đạt ${newPct}%.`,
    };
  }

  if (stone.category === 'magic_stone' && stone.stoneStat) {
    if (!equip.blueStats) equip.blueStats = {};
    const stat = stone.stoneStat;
    const val = stone.stoneValue || 1;
    if (stat === 'astral' || stat === 'immortal' || stat === 'steady') {
      equip.blueStats[stat] = (equip.blueStats[stat] || 0) + val;
    } else if (stat === 'str' || stat === 'int') {
      equip.blueStats[stat] = Math.min(equip.degree * 2 + 4, (equip.blueStats[stat] || 0) + val);
    } else if (stat === 'hp' || stat === 'mp') {
      equip.blueStats[stat] = Math.min(equip.degree * 350 + 500, (equip.blueStats[stat] || 0) + val);
    } else {
      equip.blueStats[stat] = (equip.blueStats[stat] || 0) + val;
    }
    if (equip.rarity === 'normal') equip.rarity = 'magic';
    return {
      success: true,
      message: `Ép [${stone.name}] thành công lên [${equip.name}]!`,
    };
  }

  return { success: false, message: 'Viên đá không tương thích.' };
}

// Helpers shared by Alchemy & Engine
export function findItemAnywhere(player: PlayerState, uid: string): ItemInstance | undefined {
  for (const eq of Object.values(player.equipment)) {
    if (eq && eq.uid === uid) return eq;
  }
  return player.inventory.find((i) => i.uid === uid);
}

export function removeItemAnywhere(player: PlayerState, uid: string) {
  for (const [slot, eq] of Object.entries(player.equipment)) {
    if (eq && eq.uid === uid) {
      delete player.equipment[slot as keyof typeof player.equipment];
      return;
    }
  }
  const idx = player.inventory.findIndex((i) => i.uid === uid);
  if (idx >= 0) player.inventory.splice(idx, 1);
}

export function consumeStackItem(player: PlayerState, templateId: string, count: number): ItemInstance | null {
  const idx = player.inventory.findIndex((i) => i.templateId === templateId && i.quantity >= count);
  if (idx === -1) return null;
  const item = player.inventory[idx];
  item.quantity -= count;
  if (item.quantity <= 0) player.inventory.splice(idx, 1);
  return item;
}

export function addItemToInventory(player: PlayerState, item: ItemInstance, allowPetStorage = false): boolean {
  if (item.stackable) {
    const existing = player.inventory.find((i) => i.templateId === item.templateId && i.quantity < i.maxStack);
    if (existing) {
      existing.quantity = Math.min(existing.maxStack, existing.quantity + item.quantity);
      return true;
    }
  }
  if (player.inventory.length < player.inventoryCapacity) {
    player.inventory.push(item);
    return true;
  }
  if (allowPetStorage && player.pets.some((p) => p.type === 'grab' && p.active)) {
    const hasVipGrab = player.pets.some((p) => p.type === 'grab' && p.active && p.defId.startsWith('grab_vip_'));
    const maxPetSlots = hasVipGrab ? 42 : 28;
    if (player.petStorage.length < maxPetSlots) {
      player.petStorage.push(item);
      return true;
    }
  }
  return false;
}
