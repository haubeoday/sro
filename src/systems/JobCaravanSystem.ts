import { TRADE_GOODS, TRADE_STAR_CONFIGS } from '../data/jobsAndTrade';
import { generateEquipmentItem, getDegreeForLevel } from '../data/itemsAndEquipment';
import { getZoneById, getZoneCenter } from '../data/worldMap';
import { ActiveCaravan, AllyEntity, JobType, MonsterEntity, PlayerState } from '../types/game';
import { addItemToInventory } from './AlchemySystem';

export function joinJob(player: PlayerState, newJob: JobType): { ok: boolean; msg: string } {
  if (player.level < 20) {
    return { ok: false, msg: 'Cần đạt tối thiểu Cấp 20 để gia nhập Hệ thống 3 Nghề Nghiệp!' };
  }
  if (player.equipment.job_suit) {
    return { ok: false, msg: 'Hãy tháo Áo Nghề Nghiệp (Job Suit) trong bảng Nhân vật trước khi đổi nghề!' };
  }
  player.job = newJob;
  if (player.jobLevel < 1) player.jobLevel = 1;

  // Give starter Job Suit if none in inventory
  const suitNames: Record<JobType, string> = {
    none: '',
    trader: 'Thương Bào Tơ Lụa (Trader Suit)',
    hunter: 'Chiến Giáp Bảo Tiêu (Hunter Suit)',
    thief: 'Hắc Y Đạo Tặc (Thief Suit)',
  };
  if (newJob !== 'none') {
    const suit = generateEquipmentItem({
      degree: Math.max(3, getDegreeForLevel(player.level)),
      slot: 'job_suit',
      rarity: 'magic',
      customName: suitNames[newJob],
    });
    addItemToInventory(player, suit);
  }

  return {
    ok: true,
    msg: `Chúc mừng! Bạn đã gia nhập nghề ${newJob === 'trader' ? 'Thương Nhân' : newJob === 'hunter' ? 'Bảo Tiêu' : 'Đạo Tặc'} và nhận Áo Nghề mới!`,
  };
}

export function startTraderCaravan(
  player: PlayerState,
  originTownId: string,
  destTownId: string,
  stars: number,
  hireHunterCount: number
): { ok: boolean; msg: string; caravan?: ActiveCaravan; hiredHunters?: AllyEntity[] } {
  if (player.job !== 'trader') return { ok: false, msg: 'Bạn phải gia nhập nghề Thương Nhân trước!' };
  if (originTownId === destTownId) return { ok: false, msg: 'Thành đích phải khác thành xuất phát!' };

  const starCfg = TRADE_STAR_CONFIGS.find((s) => s.stars === stars) || TRADE_STAR_CONFIGS[0];
  const good = TRADE_GOODS.find((g) => g.originTownId === originTownId) || TRADE_GOODS[0];
  const goodsCost = good.buyPrice * starCfg.goodsCapacity;
  const hunterCost = hireHunterCount * (2500 + player.level * 180);
  const totalCost = goodsCost + hunterCost;

  if (player.gold < totalCost) {
    return { ok: false, msg: `Không đủ Vàng! Cần ${totalCost.toLocaleString()} Vàng (Hàng: ${goodsCost.toLocaleString()} + Bảo tiêu: ${hunterCost.toLocaleString()}).` };
  }

  player.gold -= totalCost;
  const originZone = getZoneById(originTownId);
  const pos = originZone ? getZoneCenter(originZone) : { x: player.x, y: player.y };
  if (originZone) player.currentMapId = originZone.mapId;
  player.x = pos.x;
  player.y = pos.y;

  const caravan: ActiveCaravan = {
    id: `caravan_${Date.now()}`,
    owner: 'player',
    role: 'trader',
    stars,
    originTownId,
    destTownId,
    x: pos.x - 45,
    y: pos.y + 10,
    hp: 3500 + player.level * 220 * stars,
    maxHp: 3500 + player.level * 220 * stars,
    goodsValue: goodsCost,
    goodsCount: starCfg.goodsCapacity,
    ambushTimer: 7,
    ambushesSpawned: 0,
    totalAmbushes: starCfg.ambushWaves,
    completed: false,
    failed: false,
  };

  const hiredHunters: AllyEntity[] = [];
  for (let i = 0; i < hireHunterCount; i++) {
    hiredHunters.push({
      id: `ai_hunter_${Date.now()}_${i}`,
      name: `Bảo Tiêu Thuê #${i + 1}`,
      kind: 'hunter_npc',
      x: pos.x + (i - 1) * 45,
      y: pos.y + 40,
      hp: 1200 + player.level * 140,
      maxHp: 1200 + player.level * 140,
      atk: 55 + player.level * 18,
      attackRange: 130,
      attackTimer: 0,
      color: '#38bdf8',
      facing: 0,
      animTime: 0,
    });
  }

  return {
    ok: true,
    msg: `Khởi hành chuyến buôn ${stars}★ (${good.name}) từ ${originTownId} → ${destTownId}! Hãy hộ tống thú thồ đến thành đích!`,
    caravan,
    hiredHunters,
  };
}

export function startHunterEscortContract(
  player: PlayerState,
  originTownId: string,
  destTownId: string,
  stars: number
): { ok: boolean; msg: string; caravan?: ActiveCaravan } {
  if (player.job !== 'hunter') return { ok: false, msg: 'Bạn phải gia nhập nghề Bảo Tiêu trước!' };
  const starCfg = TRADE_STAR_CONFIGS.find((s) => s.stars === stars) || TRADE_STAR_CONFIGS[1];
  const originZone = getZoneById(originTownId);
  const pos = originZone ? getZoneCenter(originZone) : { x: player.x, y: player.y };
  if (originZone) player.currentMapId = originZone.mapId;
  player.x = pos.x;
  player.y = pos.y;

  const caravan: ActiveCaravan = {
    id: `escort_${Date.now()}`,
    owner: 'ai',
    role: 'hunter_escort',
    stars,
    originTownId,
    destTownId,
    x: pos.x + 40,
    y: pos.y,
    hp: 4200 + player.level * 260 * stars,
    maxHp: 4200 + player.level * 260 * stars,
    goodsValue: 8000 * stars + player.level * 450 * stars,
    goodsCount: starCfg.goodsCapacity,
    ambushTimer: 6,
    ambushesSpawned: 0,
    totalAmbushes: starCfg.ambushWaves + 1,
    completed: false,
    failed: false,
  };

  return {
    ok: true,
    msg: `Nhận hợp đồng Bảo Tiêu ${stars}★! Hộ tống đoàn Thương Nhân AI tới ${destTownId} và diệt sạch Đạo Tặc!`,
    caravan,
  };
}

export function startThiefRaid(
  player: PlayerState,
  stars: number
): { ok: boolean; msg: string; caravan?: ActiveCaravan; escortDefenders?: MonsterEntity[] } {
  if (player.job !== 'thief') return { ok: false, msg: 'Bạn phải gia nhập nghề Đạo Tặc trước!' };
  // Spawn raid on Donwhang desert road (same map as Thief Town for dramatic escape!)
  player.currentMapId = 'map_donwhang';
  const spawnX = 2400;
  const spawnY = 3500;
  player.x = spawnX - 110;
  player.y = spawnY;

  const caravan: ActiveCaravan = {
    id: `raid_${Date.now()}`,
    owner: 'player',
    role: 'thief_raid',
    stars,
    originTownId: 'ROAD',
    destTownId: 'THIEF',
    x: spawnX - 40,
    y: spawnY + 35,
    hp: 4000 + player.level * 220 * stars,
    maxHp: 4000 + player.level * 220 * stars,
    goodsValue: 12000 * stars + player.level * 650 * stars,
    goodsCount: 15 * stars,
    ambushTimer: 8,
    ambushesSpawned: 0,
    totalAmbushes: stars + 1,
    completed: false,
    failed: false,
  };

  const escortDefenders: MonsterEntity[] = [];
  for (let i = 0; i < stars + 1; i++) {
    const lv = Math.max(20, player.level - 1 + i);
    escortDefenders.push(createJobMob('Bảo Tiêu Hộ Tống AI', lv, spawnX + 90 + i * 35, spawnY + (i - 1) * 40, '#38bdf8', false));
  }

  return {
    ok: true,
    msg: `Phục kích thành công đoàn hàng ${stars}★! Hạ Bảo Tiêu AI rồi áp giải hàng cướp về Hang Ổ Đạo Tặc (THIEF) bán lấy Vàng!`,
    caravan,
    escortDefenders,
  };
}

export function createJobMob(
  name: string,
  level: number,
  x: number,
  y: number,
  color: string,
  isThief: boolean
): MonsterEntity {
  const scale = Math.pow(1.065, level - 1);
  return {
    id: `jmob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    templateId: isThief ? 'ai_thief' : 'ai_hunter',
    name,
    level,
    grade: 'champion',
    zoneId: 'ROAD',
    x,
    y,
    spawnX: x,
    spawnY: y,
    vx: 0,
    vy: 0,
    radius: 20,
    hp: Math.round(280 * scale * (1 + level * 0.08)),
    maxHp: Math.round(280 * scale * (1 + level * 0.08)),
    phyAtk: Math.round(18 * scale),
    magAtk: Math.round(14 * scale),
    phyDef: Math.round(9 * scale),
    magDef: Math.round(9 * scale),
    moveSpeed: 138,
    attackRange: 80,
    attackCooldown: 1.15,
    attackTimer: 0,
    aggroRange: 450,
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
    isCaravanThief: isThief,
    isCaravanHunter: !isThief,
    color,
    accentColor: '#1e1b18',
    shape: 'bandit',
  };
}

export function awardJobExp(player: PlayerState, amount: number): boolean {
  player.jobExp += amount;
  let leveled = false;
  while (player.jobLevel < 7 && player.jobExp >= player.jobExpToNext) {
    player.jobExp -= player.jobExpToNext;
    player.jobLevel += 1;
    player.jobExpToNext = Math.round(player.jobExpToNext * 2.1);
    leveled = true;
  }
  return leveled;
}
