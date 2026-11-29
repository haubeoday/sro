import { FGW_DUNGEONS } from '../data/dungeons';
import { createConsumable, createFgwTalisman, generateEquipmentItem, getDegreeForLevel } from '../data/itemsAndEquipment';
import { ActiveInstance, ItemInstance, MonsterEntity, PlayerState } from '../types/game';
import { addItemToInventory, consumeStackItem } from './AlchemySystem';

export function startFgwDungeon(
  player: PlayerState,
  star: number
): { ok: boolean; msg: string; instance?: ActiveInstance; mobs?: MonsterEntity[] } {
  const def = FGW_DUNGEONS.find((d) => d.star === star);
  if (!def) return { ok: false, msg: 'Phó bản không tồn tại.' };
  if (player.level < def.reqLevel) {
    return { ok: false, msg: `Cần đạt tối thiểu Cấp ${def.reqLevel} để vào ${def.name}!` };
  }
  if (!consumeStackItem(player, def.holeTemplateId, 1)) {
    return { ok: false, msg: `Bạn cần 1 viên Đá Không Gian ${star}★ (mua tại Tiệm Tạp Hóa hoặc săn Boss Unique)!` };
  }

  const instance: ActiveInstance = {
    type: 'fgw',
    name: def.name,
    starOrMode: `${star}★`,
    wave: 1,
    maxWaves: 4,
    timer: 600,
    returnMapId: player.currentMapId,
    returnX: player.x,
    returnY: player.y,
  };

  const mobs = spawnFgwWave(def.star, 1, def.mobLevel, def.bossName);
  return {
    ok: true,
    msg: `Cổng Không Gian mở ra! Tiến vào ${def.name} — Vượt 4 ải, phá Rương Kho Báu và hạ ${def.bossName}!`,
    instance,
    mobs,
  };
}

export function spawnFgwWave(star: number, wave: number, mobLevel: number, bossName: string): MonsterEntity[] {
  const list: MonsterEntity[] = [];
  const scale = Math.pow(1.068, mobLevel - 1);

  if (wave < 4) {
    const count = 6 + star * 2;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const x = 900 + Math.cos(a) * (240 + (i % 2) * 110);
      const y = 700 + Math.sin(a) * (200 + (i % 2) * 90);
      const isGiant = i === 0;
      list.push({
        id: `fgw_m_${wave}_${i}_${Date.now()}`,
        templateId: 'fgw_mob',
        name: `Yêu Ma Lãng Quên Ải ${wave}`,
        level: mobLevel + wave - 1,
        grade: isGiant ? 'giant' : 'party',
        zoneId: 'FGW',
        x,
        y,
        spawnX: x,
        spawnY: y,
        vx: 0,
        vy: 0,
        radius: isGiant ? 28 : 20,
        hp: Math.round((isGiant ? 750 : 280) * scale * (1 + mobLevel * 0.08)),
        maxHp: Math.round((isGiant ? 750 : 280) * scale * (1 + mobLevel * 0.08)),
        phyAtk: Math.round(16 * scale),
        magAtk: Math.round(16 * scale),
        phyDef: Math.round(8 * scale),
        magDef: Math.round(8 * scale),
        moveSpeed: 120,
        attackRange: 85,
        attackCooldown: 1.25,
        attackTimer: 0,
        aggroRange: 650,
        targetId: 'player',
        statuses: [],
        facing: 0,
        animTime: 0,
        hitFlash: 0,
        dead: false,
        respawnTimer: 999999,
        isUnique: false,
        bossSkillTimers: [],
        triggeredPhases: [],
        color: star >= 3 ? '#dc2626' : '#7c3aed',
        accentColor: '#fbbf24',
        shape: 'skeleton',
      });
    }
    // Treasure chest in waves 2 and 3!
    if (wave >= 2) {
      list.push({
        id: `fgw_chest_${wave}_${Date.now()}`,
        templateId: 'fgw_chest',
        name: 'Rương Kho Báu Lãng Quên',
        level: mobLevel,
        grade: 'elite',
        zoneId: 'FGW',
        x: 900,
        y: 520,
        spawnX: 900,
        spawnY: 520,
        vx: 0,
        vy: 0,
        radius: 26,
        hp: Math.round(450 * scale),
        maxHp: Math.round(450 * scale),
        phyAtk: 0,
        magAtk: 0,
        phyDef: 10,
        magDef: 10,
        moveSpeed: 0,
        attackRange: 0,
        attackCooldown: 99,
        attackTimer: 99,
        aggroRange: 0,
        targetId: null,
        statuses: [],
        facing: 0,
        animTime: 0,
        hitFlash: 0,
        dead: false,
        respawnTimer: 999999,
        isUnique: false,
        bossSkillTimers: [],
        triggeredPhases: [],
        isChest: true,
        color: '#b45309',
        accentColor: '#fbbf24',
        shape: 'golem',
      });
    }
  } else {
    // Wave 4: Final Boss!
    list.push({
      id: `fgw_boss_${Date.now()}`,
      templateId: 'fgw_boss',
      name: bossName,
      level: mobLevel + 5,
      grade: 'unique',
      zoneId: 'FGW',
      x: 900,
      y: 560,
      spawnX: 900,
      spawnY: 560,
      vx: 0,
      vy: 0,
      radius: 44,
      hp: Math.round(2400 * scale * (1 + mobLevel * 0.12)),
      maxHp: Math.round(2400 * scale * (1 + mobLevel * 0.12)),
      phyAtk: Math.round(26 * scale),
      magAtk: Math.round(28 * scale),
      phyDef: Math.round(14 * scale),
      magDef: Math.round(14 * scale),
      moveSpeed: 135,
      attackRange: 140,
      attackCooldown: 1.0,
      attackTimer: 0,
      aggroRange: 800,
      targetId: 'player',
      statuses: [],
      facing: 0,
      animTime: 0,
      hitFlash: 0,
      dead: false,
      respawnTimer: 999999,
      isUnique: true,
      bossSkillTimers: [6],
      triggeredPhases: [],
      color: '#ea580c',
      accentColor: '#fef08a',
      shape: 'dragon',
    });
  }

  return list;
}

export function grantFgwCompletionRewards(player: PlayerState, star: number): { items: ItemInstance[]; summary: string } {
  const def = FGW_DUNGEONS.find((d) => d.star === star) || FGW_DUNGEONS[0];
  const rewards: ItemInstance[] = [];
  if (!Array.isArray(player.fgwTalismans) || player.fgwTalismans.length < 8) {
    player.fgwTalismans = Array.from({ length: 8 }, (_, i) => Boolean(player.fgwTalismans?.[i]));
  }

  // Talisman roll (prioritizes missing talismans!)
  if (Math.random() < def.talismanDropChance) {
    const missing = player.fgwTalismans.map((has, i) => (has ? -1 : i)).filter((i) => i >= 0);
    const chosenIdx = missing.length > 0 ? missing[Math.floor(Math.random() * missing.length)] : Math.floor(Math.random() * 8);
    player.fgwTalismans[chosenIdx] = true;
    const tal = createFgwTalisman(chosenIdx);
    addItemToInventory(player, tal);
    rewards.push(tal);
  }

  // Advanced Elixir roll
  if (Math.random() < def.advElixirChance) {
    const adv = createConsumable(star >= 3 ? 'adv_elixir_b' : 'adv_elixir_a', 1);
    addItemToInventory(player, adv);
    rewards.push(adv);
  }

  // Guaranteed SOS/SOM/SUN weapon/armor
  const deg = getDegreeForLevel(def.mobLevel);
  const seal = generateEquipmentItem({
    degree: deg,
    slot: Math.random() < 0.55 ? 'weapon' : 'chest',
    rarity: star === 4 ? 'sun' : star >= 2 ? 'som' : 'sos',
  });
  addItemToInventory(player, seal);
  rewards.push(seal);

  const goldBonus = 50000 * star * star;
  player.gold += goldBonus;
  return {
    items: rewards,
    summary: `HOÀN THÀNH ${def.name}! Nhận +${goldBonus.toLocaleString()} Vàng và ${rewards.map((r) => r.name).join(', ')}.`,
  };
}
