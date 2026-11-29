import { ARENA_MODES } from '../data/dungeons';
import { ActiveInstance, AllyEntity, MonsterEntity, PlayerState } from '../types/game';

const HERO_ARCHETYPES = [
  { name: 'Full STR Đại Đao AI', color: '#ef4444', shape: 'boss_humanoid' as const },
  { name: 'Full INT Kiếm Khiên AI', color: '#38bdf8', shape: 'boss_humanoid' as const },
  { name: 'Pháp Sư Châu Âu (Wizard AI)', color: '#a855f7', shape: 'boss_humanoid' as const },
  { name: 'Cung Thủ Pacheon AI', color: '#22c55e', shape: 'bandit' as const },
];

export function startBattleArena(
  player: PlayerState,
  modeId: '1v1' | '4v4'
): { instance: ActiveInstance; enemies: MonsterEntity[]; allies: AllyEntity[] } {
  const mode = ARENA_MODES.find((m) => m.id === modeId) || ARENA_MODES[0];
  const instance: ActiveInstance = {
    type: 'arena',
    name: mode.name,
    starOrMode: modeId,
    wave: 1,
    maxWaves: 1,
    timer: 300,
    returnX: player.x,
    returnY: player.y,
  };

  const scale = Math.pow(1.068, Math.max(0, player.level - 1));
  const enemies: MonsterEntity[] = [];
  for (let i = 0; i < mode.enemyCount; i++) {
    const arch = HERO_ARCHETYPES[i % HERO_ARCHETYPES.length];
    const ex = 1220 + (i % 2) * 80;
    const ey = 540 + i * 95;
    enemies.push({
      id: `arena_e_${i}_${Date.now()}`,
      templateId: 'arena_hero',
      name: arch.name,
      level: player.level,
      grade: 'elite',
      zoneId: 'ARENA',
      x: ex,
      y: ey,
      spawnX: ex,
      spawnY: ey,
      vx: 0,
      vy: 0,
      radius: 22,
      hp: Math.round(680 * scale * (1 + player.level * 0.1)),
      maxHp: Math.round(680 * scale * (1 + player.level * 0.1)),
      phyAtk: Math.round(24 * scale),
      magAtk: Math.round(26 * scale),
      phyDef: Math.round(13 * scale),
      magDef: Math.round(13 * scale),
      moveSpeed: 155,
      attackRange: 130,
      attackCooldown: 1.0,
      attackTimer: 0,
      aggroRange: 1200,
      targetId: 'player',
      statuses: [],
      facing: Math.PI,
      animTime: 0,
      hitFlash: 0,
      dead: false,
      respawnTimer: 999999,
      isUnique: false,
      bossSkillTimers: [5],
      triggeredPhases: [],
      isArenaOpponent: true,
      color: arch.color,
      accentColor: '#fbbf24',
      shape: arch.shape,
    });
  }

  const allies: AllyEntity[] = [];
  for (let i = 0; i < mode.allyCount; i++) {
    allies.push({
      id: `arena_a_${i}_${Date.now()}`,
      name: `Đồng Đội AI #${i + 1}`,
      kind: 'arena_ally',
      x: 520,
      y: 540 + i * 100,
      hp: Math.round(900 * scale * (1 + player.level * 0.1)),
      maxHp: Math.round(900 * scale * (1 + player.level * 0.1)),
      atk: Math.round(45 * scale * (1 + player.level * 0.08)),
      attackRange: 140,
      attackTimer: 0,
      color: '#4ade80',
      facing: 0,
      animTime: 0,
    });
  }

  return { instance, enemies, allies };
}
