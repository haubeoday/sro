import { FORTRESS_LIST } from '../data/dungeons';
import { ActiveInstance, AllyEntity, MonsterEntity, PlayerState } from '../types/game';

export function startFortressSiege(
  player: PlayerState,
  townId: string
): { ok: boolean; msg: string; instance?: ActiveInstance; targets?: MonsterEntity[]; guildMates?: AllyEntity[] } {
  const fDef = FORTRESS_LIST.find((f) => f.townId === townId);
  if (!fDef) return { ok: false, msg: 'Pháo đài không tồn tại.' };
  if (!player.fortress.guildName) {
    return { ok: false, msg: 'Hãy lập Bang Hội trước khi phát động Công Thành Chiến!' };
  }

  const instance: ActiveInstance = {
    type: 'fortress',
    name: `Công Thành: ${fDef.name}`,
    starOrMode: townId,
    wave: 1,
    maxWaves: 3, // Wave 1: Cổng Thành, Wave 2: 2 Tháp Canh, Wave 3: Trái Tim Pháo Đài
    timer: 600,
    returnX: player.x,
    returnY: player.y,
    fortressTownId: townId,
  };

  const targets = spawnFortressStage(townId, 1);
  const guildMates: AllyEntity[] = [];
  const count = Math.max(1, Math.min(8, player.fortress.aiMembers));
  for (let i = 0; i < count; i++) {
    guildMates.push({
      id: `guild_ai_${i}_${Date.now()}`,
      name: `[${player.fortress.guildName}] Chiến Sĩ #${i + 1}`,
      kind: 'guild_mate',
      x: 420 + (i % 2) * 50,
      y: 480 + i * 55,
      hp: 3000 + player.fortress.aiMemberPower * 500,
      maxHp: 3000 + player.fortress.aiMemberPower * 500,
      atk: 120 + player.fortress.aiMemberPower * 65,
      attackRange: 130,
      attackTimer: 0,
      color: '#fbbf24',
      facing: 0,
      animTime: 0,
    });
  }

  return {
    ok: true,
    msg: `BẮT ĐẦU CÔNG THÀNH ${fDef.name}! Bước 1: Phá Cổng Thành → Bước 2: Hạ Tháp Canh → Bước 3: Phá Trái Tim Pháo Đài!`,
    instance,
    targets,
    guildMates,
  };
}

export function spawnFortressStage(townId: string, stage: number): MonsterEntity[] {
  const fDef = FORTRESS_LIST.find((f) => f.townId === townId) || FORTRESS_LIST[0];
  const list: MonsterEntity[] = [];
  const scale = Math.pow(1.06, fDef.recLevel - 1);

  if (stage === 1) {
    list.push({
      id: `fw_gate_${Date.now()}`,
      templateId: 'fw_gate',
      name: `Cổng Thành ${fDef.name}`,
      level: fDef.recLevel,
      grade: 'unique',
      zoneId: 'FORTRESS',
      x: 1120,
      y: 700,
      spawnX: 1120,
      spawnY: 700,
      vx: 0,
      vy: 0,
      radius: 48,
      hp: fDef.gateHp,
      maxHp: fDef.gateHp,
      phyAtk: 0,
      magAtk: 0,
      phyDef: Math.round(10 * scale),
      magDef: Math.round(10 * scale),
      moveSpeed: 0,
      attackRange: 0,
      attackCooldown: 99,
      attackTimer: 99,
      aggroRange: 0,
      targetId: null,
      statuses: [],
      facing: Math.PI,
      animTime: 0,
      hitFlash: 0,
      dead: false,
      respawnTimer: 999999,
      isUnique: true,
      bossSkillTimers: [],
      triggeredPhases: [],
      isFortressTarget: 'gate',
      color: '#78716c',
      accentColor: '#fbbf24',
      shape: 'golem',
    });
  } else if (stage === 2) {
    for (let i = 0; i < 2; i++) {
      const ty = i === 0 ? 520 : 880;
      list.push({
        id: `fw_tower_${i}_${Date.now()}`,
        templateId: 'fw_tower',
        name: `Tháp Canh Lôi Điện #${i + 1}`,
        level: fDef.recLevel + 2,
        grade: 'giant',
        zoneId: 'FORTRESS',
        x: 1220,
        y: ty,
        spawnX: 1220,
        spawnY: ty,
        vx: 0,
        vy: 0,
        radius: 36,
        hp: fDef.towerHp,
        maxHp: fDef.towerHp,
        phyAtk: Math.round(18 * scale),
        magAtk: Math.round(25 * scale),
        phyDef: Math.round(12 * scale),
        magDef: Math.round(12 * scale),
        moveSpeed: 0,
        attackRange: 340,
        attackCooldown: 1.4,
        attackTimer: 0,
        aggroRange: 600,
        targetId: 'player',
        statuses: [],
        facing: Math.PI,
        animTime: 0,
        hitFlash: 0,
        dead: false,
        respawnTimer: 999999,
        isUnique: false,
        bossSkillTimers: [],
        triggeredPhases: [],
        isFortressTarget: 'tower',
        color: '#57534e',
        accentColor: '#38bdf8',
        shape: 'golem',
      });
    }
  } else {
    list.push({
      id: `fw_heart_${Date.now()}`,
      templateId: 'fw_heart',
      name: `Trái Tim Pháo Đài (${fDef.name})`,
      level: fDef.recLevel + 5,
      grade: 'unique',
      zoneId: 'FORTRESS',
      x: 1340,
      y: 700,
      spawnX: 1340,
      spawnY: 700,
      vx: 0,
      vy: 0,
      radius: 52,
      hp: fDef.heartHp,
      maxHp: fDef.heartHp,
      phyAtk: Math.round(20 * scale),
      magAtk: Math.round(30 * scale),
      phyDef: Math.round(14 * scale),
      magDef: Math.round(14 * scale),
      moveSpeed: 0,
      attackRange: 280,
      attackCooldown: 1.6,
      attackTimer: 0,
      aggroRange: 650,
      targetId: 'player',
      statuses: [],
      facing: Math.PI,
      animTime: 0,
      hitFlash: 0,
      dead: false,
      respawnTimer: 999999,
      isUnique: true,
      bossSkillTimers: [],
      triggeredPhases: [],
      isFortressTarget: 'heart',
      color: '#dc2626',
      accentColor: '#fbbf24',
      shape: 'golem',
    });
  }

  return list;
}

export function computeAvailableFortressTax(player: PlayerState): number {
  if (player.fortress.ownedFortresses.length === 0) return 0;
  const elapsedMinutes = Math.max(0, (Date.now() - player.fortress.lastTaxClaimTime) / 60000);
  // Every 5 real minutes = 1 in-game tax cycle (so players can meaningfully collect taxes offline/online)
  const cycles = Math.min(24, Math.floor(elapsedMinutes / 5));
  if (cycles <= 0) return player.fortress.accumulatedTax;
  let perCycle = 0;
  for (const tid of player.fortress.ownedFortresses) {
    const f = FORTRESS_LIST.find((x) => x.townId === tid);
    if (f) perCycle += Math.round(f.dailyTaxGold * 0.25);
  }
  return player.fortress.accumulatedTax + cycles * perCycle;
}
