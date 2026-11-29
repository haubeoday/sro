import { ARENA_MODES, FGW_DUNGEONS, FORTRESS_LIST } from '../data/dungeons';
import {
  createConsumable,
  generateEquipmentItem,
  getDegreeForLevel,
  isEquipmentCompatibleWithRace,
  isWeaponCompatibleWithRace,
} from '../data/itemsAndEquipment';
import { TRADE_STAR_CONFIGS } from '../data/jobsAndTrade';
import {
  BOSS_SPAWN_OFFSETS,
  DIFFICULTY_CONFIG,
  MONSTER_GRADE_CONFIG,
  UNIQUE_BOSS_TEMPLATES,
  formatRespawnDuration,
  getMonsterTemplate,
} from '../data/monstersAndBosses';
import { getPetDef } from '../data/pets';
import {
  MagicPopReward,
  VIP_BUFF_TEMPLATES,
  VIP_SHOP_CATALOG,
  createVipItem,
  rollMagicPopReward,
} from '../data/vipShopItems';
import { HWAN_TITLES, QUEST_LIST } from '../data/quests';
import { getNearestNpc } from '../data/townsAndNpcs';
import { isPointBlocked, resolveSlidingCollision, segmentHitsTownObstacle } from '../data/townGeometry';
import {
  MAP_BORDER,
  MAP_SCENES,
  MAP_SIZE,
  WORLD_ZONES,
  findPortalStepToward,
  getMapScene,
  getPortalById,
  getTownZoneForMap,
  getZoneAt,
  getZoneById,
  getZoneCenter,
} from '../data/worldMap';
import { addItemToInventory, consumeStackItem } from '../systems/AlchemySystem';
import {
  calculateOfflineIdleRewards,
  createDefaultAutoBotConfig,
  executeTownMaintenance,
  hasActiveBuff,
  hasActiveImbue,
  matchesLootFilter,
  shouldTriggerTownLoop,
} from '../systems/AutoBotSystem';
import { startBattleArena } from '../systems/BattleArenaSystem';
import { grantFgwCompletionRewards, spawnFgwWave, startFgwDungeon } from '../systems/ForgottenWorldSystem';
import { computeAvailableFortressTax, spawnFortressStage, startFortressSiege } from '../systems/FortressWarSystem';
import {
  awardJobExp,
  createJobMob,
  joinJob,
  startHunterEscortContract,
  startThiefRaid,
  startTraderCaravan,
} from '../systems/JobCaravanSystem';
import {
  ActiveCaravan,
  ActiveInstance,
  AllyEntity,
  ArmorClass,
  AutoBotConfig,
  BotLoopStage,
  CombatLogEntry,
  ComputedStats,
  DevCheatsState,
  EquipSlot,
  GameDifficulty,
  GraphicsQuality,
  GroundDrop,
  ItemInstance,
  ItemRarity,
  JobType,
  MapId,
  MapPortalDef,
  MasteryId,
  MonsterEntity,
  MonsterGrade,
  NpcDef,
  OfflineRewardSummary,
  PlayerState,
  Race,
  SaveDataV1,
  SkillDef,
  StatusEffectType,
  UniqueBossStatus,
  WeaponType,
  WeatherType,
  WorldZone,
} from '../types/game';
import { assetLoader } from './AssetLoader';
import { audioSys } from './AudioSynthesizer';
import {
  ALL_SKILLS_LIST,
  CAST_STYLE_CONFIGS,
  CastElementTheme,
  CastStyleId,
  ChineseDragonElement,
  PotionCooldownState,
  calculateSkillDamage,
  computePlayerStats,
  expRequiredForLevel,
  getChineseCastDragon,
  getLevelGapRewardMult,
  getPotionCooldownMax,
  getPotionCooldownState,
  getSkillCastElement,
  getSkillCastProfile,
  getSkillDef,
  getSkillMpCost,
  isMagicBasicWeapon,
  isTwoHandedWeapon,
  rollMonsterDrops,
  syncSkillsFromMasteries,
} from './CombatSystem';
import { Waypoint, findWorldPath } from './Pathfinding';
import { renderGameCanvas } from './ProceduralRenderer';
import { deleteDevSave, saveGameOffline } from './SaveManager';
import { SpatialHashGrid } from './SpatialHashGrid';
import { terrainChunkCache } from './TerrainChunkCache';
import { VFXSystem } from './VFXSystem';

export interface HudSnapshot {
  player: PlayerState;
  stats: ComputedStats;
  currentMapId: MapId;
  zone: WorldZone;
  target: MonsterEntity | null;
  autoBot: AutoBotConfig;
  botStage: BotLoopStage;
  logs: CombatLogEntry[];
  globalBanner: { text: string; color: string } | null;
  mapTransition: { title: string; subtitle: string; alpha: number } | null;
  uniqueStatuses: UniqueBossStatus[];
  timeOfDay: number;
  caravan: ActiveCaravan | null;
  instance: ActiveInstance;
  nearbyNpc: NpcDef | null;
  fps: number;
  lastAssignedSlot: { page: number; slotIdx: number; at: number } | null;
  autoAttackTargetId: string | null;
  potionCooldowns: PotionCooldownState;
  devCheats: DevCheatsState;
  isDevSession: boolean;
  uiVersion: number;
}

export function createNewPlayer(params: {
  name: string;
  race: Race;
  starterWeapon: WeaponType;
  starterArmorClass?: ArmorClass;
  difficulty?: GameDifficulty;
}): PlayerState {
  const t1 = getZoneById('T1')!;
  const center = getZoneCenter(t1);
  // ALL Masteries start strictly at Lv 0 — player has 100% full Mastery budget to build freely from scratch!
  const masteries: Record<MasteryId, number> = {
    bicheon: 0,
    heuksal: 0,
    pacheon: 0,
    fire: 0,
    lightning: 0,
    cold: 0,
    force: 0,
    warrior: 0,
    rogue: 0,
    wizard: 0,
    warlock: 0,
    cleric: 0,
    bard: 0,
  };

  // ZERO pre-unlocked skills; Hotbar slots 1..7 empty, slots 8..0 hold starter potions & antidote!
  const starterSkills: Record<string, number> = {};
  const hotbar0: { type: 'skill' | 'item' | 'empty'; id: string }[] = Array.from({ length: 10 }, () => ({
    type: 'empty',
    id: '',
  }));
  hotbar0[7] = { type: 'item', id: 'hp_pot_s' };
  hotbar0[8] = { type: 'item', id: 'mp_pot_s' };
  hotbar0[9] = { type: 'item', id: 'universal_pill' };

  const hotbars = [
    hotbar0,
    Array.from({ length: 10 }, () => ({ type: 'empty' as const, id: '' })),
    Array.from({ length: 10 }, () => ({ type: 'empty' as const, id: '' })),
    Array.from({ length: 10 }, () => ({ type: 'empty' as const, id: '' })),
  ];

  const starterArmorClass: ArmorClass =
    params.starterArmorClass ||
    (params.starterWeapon === 'staff' ||
    params.starterWeapon === 'warlock_rod' ||
    params.starterWeapon === 'cleric_rod' ||
    params.starterWeapon === 'harp' ||
    params.starterWeapon === 'sword'
      ? 'garment'
      : params.starterWeapon === 'twohand' || params.starterWeapon === 'glaive'
      ? 'armor'
      : 'protector');

  // FULL 100% D1 Starter Equipment Set: Weapon (+ Shield for 1H sword/blade) + 6 Armor Pieces + 4 Accessories!
  const weapon = generateEquipmentItem({
    degree: 1,
    slot: 'weapon',
    weaponType: params.starterWeapon,
    rarity: 'magic',
    plus: 3,
  });
  const shield =
    params.starterWeapon === 'sword' || params.starterWeapon === 'blade'
      ? generateEquipmentItem({ degree: 1, slot: 'shield', rarity: 'magic' })
      : undefined;

  const head = generateEquipmentItem({ degree: 1, slot: 'head', armorClass: starterArmorClass, rarity: 'normal' });
  const chest = generateEquipmentItem({ degree: 1, slot: 'chest', armorClass: starterArmorClass, rarity: 'magic' });
  const shoulder = generateEquipmentItem({ degree: 1, slot: 'shoulder', armorClass: starterArmorClass, rarity: 'normal' });
  const legs = generateEquipmentItem({ degree: 1, slot: 'legs', armorClass: starterArmorClass, rarity: 'normal' });
  const hands = generateEquipmentItem({ degree: 1, slot: 'hands', armorClass: starterArmorClass, rarity: 'normal' });
  const feet = generateEquipmentItem({ degree: 1, slot: 'feet', armorClass: starterArmorClass, rarity: 'normal' });

  const ring1 = generateEquipmentItem({ degree: 1, slot: 'ring1', rarity: 'normal' });
  const ring2 = generateEquipmentItem({ degree: 1, slot: 'ring2', rarity: 'normal' });
  const necklace = generateEquipmentItem({ degree: 1, slot: 'necklace', rarity: 'normal' });
  const earring = generateEquipmentItem({ degree: 1, slot: 'earring', rarity: 'normal' });

  const player: PlayerState = {
    name: params.name.trim() || 'Vân Du Hiệp Khách',
    race: params.race,
    difficulty: params.difficulty || 'normal',
    level: 1,
    exp: 0,
    expToNext: expRequiredForLevel(1),
    gold: 5000,
    silk: 100,
    arenaCoins: 0,
    hunterMedals: 0,
    str: 20,
    int: 20,
    statPoints: 6,
    hp: 650,
    maxHp: 650,
    mp: 550,
    maxMp: 550,
    zerkPoints: 150,
    zerkActive: false,
    zerkTimer: 0,
    devilSpiritActive: false,
    devilSpiritTimer: 0,
    devilSpiritCd: 0,
    hwanTitle: 0,
    currentMapId: 'map_jangan',
    unlockedMaps: ['map_jangan'],
    x: center.x + 120,
    y: center.y + 42,
    facing: 0,
    homeTownId: 'T1',
    discoveredTowns: ['T1'],
    masteries,
    skills: starterSkills,
    skillCooldowns: {},
    activeImbue: null,
    imbueTimer: 0,
    buffs: [],
    activeVipBuffs: [],
    statuses: [],
    equipment: {
      weapon,
      ...(shield ? { shield } : {}),
      head,
      chest,
      shoulder,
      legs,
      hands,
      feet,
      ring1,
      ring2,
      necklace,
      earring,
    },
    hideAvatar: false,
    inventory: [
      createConsumable('hp_pot_s', 10),
      createConsumable('mp_pot_s', 10),
      createConsumable('universal_pill', 15),
      createConsumable('return_scroll', 10),
      createConsumable('elixir_weapon', 3),
      createConsumable('lucky_powder', 5),
      createConsumable('stone_str', 2),
      createConsumable('stone_int', 2),
    ],
    inventoryCapacity: 32,
    storage: [],
    storageCapacity: 60,
    petStorage: [],
    vipStorage: [],
    hotbars,
    activeHotbarPage: 0,
    job: 'none',
    jobLevel: 1,
    jobExp: 0,
    jobExpToNext: 1000,
    pets: [],
    quests: {
      main_01: { questId: 'main_01', status: 'active', progress: 0, timesCompleted: 0 },
      rep_hunt_50: { questId: 'rep_hunt_50', status: 'active', progress: 0, timesCompleted: 0 },
    },
    fgwTalismans: [false, false, false, false, false, false, false, false],
    totalKills: 0,
    uniqueKillLog: {},
    hpPotCd: 0,
    mpPotCd: 0,
    pillCd: 0,
    returnCastTimer: 0,
    customWaypoints: [],
    magicPopPity: 0,
    pendingDeathResurrect: false,
    fortress: {
      guildName: '',
      guildLevel: 1,
      aiMembers: 3,
      aiMemberPower: 1,
      ownedFortresses: [],
      lastTaxClaimTime: Date.now(),
      accumulatedTax: 0,
    },
  };

  const st = computePlayerStats(player);
  syncSkillsFromMasteries(player);
  player.maxHp = st.maxHp;
  player.hp = st.maxHp;
  player.maxMp = st.maxMp;
  player.mp = st.maxMp;
  return player;
}

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId = 0;
  private lastTime = 0;
  private elapsedTime = 0;
  private hudEmitTimer = 0;
  private autoSaveTimer = 0;
  private fps = 60;
  private frameCounter = 0;
  private fpsTimer = 0;

  public player: PlayerState;
  public autoBot: AutoBotConfig;
  public botStage: BotLoopStage = 'grinding';
  public isDevSession = false;
  private uiVersion = 1;
  private lastModalSig = '';
  public settings = {
    bgmVolume: 0.25,
    sfxVolume: 0.55,
    muted: false,
    forceMobileUI: false,
    graphicsQuality: 'medium' as GraphicsQuality,
    showFps: true,
    showDevButton: false,
    cameraZoom: null as number | null,
  };

  public devCheats: DevCheatsState = {
    godMode: false,
    oneHitKill: false,
    noCooldown: false,
    speedMult: 1,
    weatherOverride: null,
  };

  private worldMonsters: MonsterEntity[] = [];
  private instanceMonsters: MonsterEntity[] = [];
  private allies: AllyEntity[] = [];
  private drops: GroundDrop[] = [];
  private grid = new SpatialHashGrid<MonsterEntity>(320);
  public vfx = new VFXSystem();
  private farAiAccum = 0;
  private playerMoving = false;
  private playerAttackAnim = 0;
  private castStanceTimer = 0;
  private activeCast: {
    skillId: string;
    skillName: string;
    targetId: string | null;
    elapsed: number;
    duration: number;
    color: string;
    element: CastElementTheme;
    castStyle: CastStyleId;
    dragonElement: ChineseDragonElement | null;
    moveSpeedMult: number;
  } | null = null;
  private castRelease: {
    style: CastStyleId;
    elapsed: number;
    duration: number;
    color: string;
    angle: number;
  } | null = null;
  public lastKillReward: {
    mobName: string;
    mobLevel: number;
    playerLevel: number;
    gap: number;
    gapMult: number;
    exempt: boolean;
    expGained: number;
    gold: number;
    itemCount: number;
    silkGained: number;
  } | null = null;
  private castParticleTimer = 0;
  private pendingHits: {
    delay: number;
    targetId: string;
    skill: SkillDef | null;
    damage: number;
    isCrit: boolean;
    hitIdx: number;
  }[] = [];
  private inCombatTimer = 0;
  private dotTickTimer = 0;
  private footDustTimer = 0;
  private lastAssignedSlot: { page: number; slotIdx: number; at: number } | null = null;

  public instance: ActiveInstance = {
    type: 'world',
    name: 'Thế Giới Mở',
    starOrMode: '',
    wave: 0,
    maxWaves: 0,
    timer: 0,
    returnX: 0,
    returnY: 0,
  };
  public caravan: ActiveCaravan | null = null;

  private targetId: string | null = null;
  public autoAttackTargetId: string | null = null;
  private hoveredMonsterId: string | null = null;
  private hoveredDropId: string | null = null;
  private lastOutOfHpPotAt = 0;
  private lastOutOfMpPotAt = 0;
  private lastFullPotWarnAt = 0;
  private path: Waypoint[] = [];
  private moveMarker: { x: number; y: number; life: number } | null = null;
  private keys = new Set<string>();
  private joystickVec = { x: 0, y: 0 };
  private cameraX = 0;
  private cameraY = 0;
  private viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  private viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 720;
  private resizeObserver: ResizeObserver | null = null;
  private orientationTimers: number[] = [];
  private basicAtkCd = 0;
  private globalSkillCd = 0;
  private botActionDelay = 0;
  private timeOfDay = 10.5; // Starts in bright morning
  private lastZoneId = 'T1';
  private logs: CombatLogEntry[] = [];
  private globalBanner: { text: string; color: string; timer: number } | null = null;
  private bossRespawnAt = new Map<string, number>();
  private pendingBossSkills: {
    bossId: string;
    name: string;
    x: number;
    y: number;
    radius: number;
    mult: number;
    status?: StatusEffectType;
    color: string;
    timer: number;
  }[] = [];
  private mapTransition: {
    title: string;
    subtitle: string;
    phase: 'fade_out' | 'hold' | 'fade_in';
    timer: number;
    alpha: number;
    onMidpoint?: () => void;
  } | null = null;

  public onHudUpdate: ((snap: HudSnapshot) => void) | null = null;
  public onModalUpdate: ((snap: HudSnapshot) => void) | null = null;
  public onOpenNpc: ((npc: NpcDef) => void) | null = null;
  public onOpenTransferPortal: ((portal: MapPortalDef) => void) | null = null;
  public onShortcut: ((key: string) => void) | null = null;
  public onOfflineRewards: ((summary: OfflineRewardSummary) => void) | null = null;
  public onOpenReverseScroll: (() => void) | null = null;

  constructor(initialPlayer: PlayerState, saved?: SaveDataV1) {
    this.player = initialPlayer;
    this.isDevSession = Boolean(saved?.isDevSave);
    this.autoBot = saved?.autoBot || createDefaultAutoBotConfig(initialPlayer.x + 650, initialPlayer.y);
    if (saved?.settings) {
      this.settings = { ...this.settings, ...saved.settings };
      audioSys.bgmVolume = this.settings.bgmVolume;
      audioSys.sfxVolume = this.settings.sfxVolume;
      audioSys.muted = this.settings.muted;
      audioSys.applyVolumes();
    }
    this.vfx.setQuality(this.settings.graphicsQuality);
    terrainChunkCache.setQuality(this.settings.graphicsQuality);
    terrainChunkCache.setMap(this.player.currentMapId || 'map_jangan');
    syncSkillsFromMasteries(this.player);
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.lastZoneId = getZoneAt(this.player.x, this.player.y, this.player.currentMapId).id;

    // Auto-populate bot skills if empty
    if (this.autoBot.attackSkills.length === 0) {
      this.syncDefaultBotSkills();
    }

    this.initBossSpawnSchedule();
    this.populateMonstersForMap(this.player.currentMapId);
    this.syncPetAllies();
    this.addLog('Chào mừng hiệp khách đến với Con Đường Tơ Lụa 2D ARPG!', 'system');
    assetLoader.init();

    // Calculate Offline Idle Rewards if loading a save
    if (saved && saved.savedAt) {
      const summary = calculateOfflineIdleRewards(this.player, this.autoBot, saved.savedAt);
      if (summary) {
        this.applyOfflineRewards(summary);
        setTimeout(() => {
          this.onOfflineRewards?.(summary);
        }, 450);
      }
    }
  }

  private syncDefaultBotSkills() {
    for (const [sid, rank] of Object.entries(this.player.skills)) {
      if (rank <= 0) continue;
      const def = getSkillDef(sid);
      if (!def) continue;
      if (def.kind === 'imbue' && !this.autoBot.imbueSkill) this.autoBot.imbueSkill = sid;
      else if (def.kind === 'buff' && !this.autoBot.buffSkills.includes(sid)) this.autoBot.buffSkills.push(sid);
      else if ((def.kind === 'attack' || def.kind === 'aoe' || def.kind === 'nuke') && !this.autoBot.attackSkills.includes(sid)) {
        this.autoBot.attackSkills.push(sid);
      }
    }
  }

  private applyOfflineRewards(summary: OfflineRewardSummary) {
    this.grantExp(summary.expGained);
    this.player.gold += summary.goldGained;
    for (const it of summary.itemsFound) {
      addItemToInventory(this.player, it, true);
    }
    this.addLog(`Treo máy ngoại tuyến: +${summary.expGained.toLocaleString()} EXP, +${summary.goldGained.toLocaleString()} Vàng.`, 'rare');
  }

  public mountCanvas(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resizeCanvas(true);
    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas(false));
      this.resizeObserver.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
    this.emitHud();
  }

  public unmount() {
    cancelAnimationFrame(this.rafId);
    for (const id of this.orientationTimers) window.clearTimeout(id);
    this.orientationTimers = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      this.canvas.removeEventListener('pointermove', this.handlePointerMove);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
    this.saveNow();
  }

  private handleViewportChange = () => {
    this.resizeCanvas(false);
  };

  private handleOrientationChange = () => {
    this.resizeCanvas(true);
    for (const id of this.orientationTimers) window.clearTimeout(id);
    this.orientationTimers = [
      window.setTimeout(() => this.resizeCanvas(true), 150),
      window.setTimeout(() => this.resizeCanvas(true), 400),
    ];
  };

  public getEffectiveCameraZoom(): number {
    if (typeof this.settings.cameraZoom === 'number' && !Number.isNaN(this.settings.cameraZoom)) {
      return Math.max(0.6, Math.min(1.2, this.settings.cameraZoom));
    }
    const shortSide = Math.min(this.viewportWidth, this.viewportHeight);
    if (shortSide < 600) {
      return this.viewportWidth < this.viewportHeight ? 0.72 : 0.78;
    }
    if (shortSide < 780) {
      return 0.88;
    }
    return 1.0;
  }

  public setCameraZoom(zoom: number | null) {
    this.settings.cameraZoom = zoom === null ? null : Math.max(0.6, Math.min(1.2, Number(zoom.toFixed(2))));
    this.render();
    this.saveNow();
    this.emitHud();
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas
      ? this.canvas.getBoundingClientRect()
      : { left: 0, top: 0, width: this.viewportWidth, height: this.viewportHeight };
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const zoom = this.getEffectiveCameraZoom();
    return {
      x: (localX - this.viewportWidth / 2) / zoom + this.cameraX,
      y: (localY - this.viewportHeight / 2) / zoom + this.cameraY,
    };
  }

  private resizeCanvas = (force = false) => {
    if (!this.canvas) return;
    const container = this.canvas.parentElement || this.canvas;
    const rect = container.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width > 10 ? rect.width : window.innerWidth));
    const cssH = Math.max(1, Math.round(rect.height > 10 ? rect.height : window.innerHeight));

    // Ignore iOS Safari address-bar transient height micro-jitter so canvas & HUD never jump!
    if (!force && this.viewportWidth > 10 && this.viewportHeight > 10) {
      const dw = Math.abs(cssW - this.viewportWidth);
      const dh = Math.abs(cssH - this.viewportHeight);
      const isMobileSize = Math.min(cssW, cssH) < 650;
      if (dw < 2 && dh < 2) return;
      if (isMobileSize && dw < 4 && dh < 95) return;
    }

    this.viewportWidth = cssW;
    this.viewportHeight = cssH;

    const maxDpr = this.settings.graphicsQuality === 'low' ? 1.0 : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    let resized = false;
    if (this.canvas.width !== targetW) {
      this.canvas.width = targetW;
      resized = true;
    }
    if (this.canvas.height !== targetH) {
      this.canvas.height = targetH;
      resized = true;
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;

    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (resized) {
      this.render();
    }
  };

  public setGraphicsQuality(q: GraphicsQuality) {
    this.settings.graphicsQuality = q;
    this.vfx.setQuality(q);
    terrainChunkCache.setQuality(q);
    this.resizeCanvas(true);
    this.emitHud();
  }

  public setJoystick(x: number, y: number) {
    this.joystickVec.x = x;
    this.joystickVec.y = y;
    if (Math.hypot(x, y) > 0.15) {
      this.path = [];
      this.autoAttackTargetId = null;
      this.player.returnCastTimer = 0;
      if (!this.activeCast || this.activeCast.moveSpeedMult <= 0) {
        this.cancelActiveCast();
      }
    }
  }

  public cancelActiveCast(notifyReason?: string) {
    if (!this.activeCast) return;
    const cancelledDragon = this.activeCast.dragonElement;
    this.activeCast = null;
    this.castParticleTimer = 0;
    // Việc E: If interrupted while a Chinese energy dragon is coiling, immediately shatter it into elemental particles!
    if (cancelledDragon) {
      this.vfx.spawnDragonShatter(this.player.x, this.player.y - 8, cancelledDragon);
    }
    // Immediately clear player cast seal decals so interrupted energy dissipates at once
    for (let i = 0; i < this.vfx.decals.length; i++) {
      const d = this.vfx.decals[i];
      if (d.active && d.kind === 'cast_seal') {
        d.active = false;
      }
    }
    if (notifyReason) {
      this.vfx.addText(this.player.x, this.player.y - 34, notifyReason, '#f87171', 12);
    }
    this.emitHud();
  }

  /**
   * Clear all transient combat buffs, active Imbue, Zerk & Devil Spirit transformation upon teleport / map change.
   * Keeps long-term F10 VIP account buffs (Premium Gold Time, EXP Tickets).
   */
  public clearTransientBuffsOnTeleport() {
    const hadAny =
      this.player.buffs.length > 0 ||
      this.player.activeImbue !== null ||
      this.player.zerkActive ||
      this.player.devilSpiritActive;

    this.player.buffs = [];
    this.player.activeImbue = null;
    this.player.imbueTimer = 0;
    this.player.zerkActive = false;
    this.player.zerkTimer = 0;
    this.player.devilSpiritActive = false;
    this.player.devilSpiritTimer = 0;
    this.activeCast = null;
    this.pendingHits = [];
    this.allies = this.allies.filter((a) => a.kind !== 'hawk');

    if (hadAny) {
      this.addLog('✨ Đã chuyển vùng/dịch chuyển — toàn bộ Buff kỹ năng & Cuồng Nộ (Zerk) tạm thời đã được đặt lại.', 'info');
    }
  }

  private get activeMonsters(): MonsterEntity[] {
    return this.instance.type === 'world' ? this.worldMonsters : this.instanceMonsters;
  }

  // ==================== REAL STAGGERED UNIQUE BOSS SPAWN SCHEDULE ====================
  // Only Tiger Girl (Jangan Lv20) starts alive at t=0; higher bosses follow real staggered spawn timers!
  private initBossSpawnSchedule() {
    const now = Date.now();
    const initialDelaySec: Record<string, number> = {
      boss_tiger_girl: 0,
      boss_cerberus: 120,
      boss_captain_ivy: 180,
      boss_uruchi: 240,
      boss_isyutaru: 330,
      boss_lord_yarkan: 450,
      boss_demon_shaitan: 600,
      boss_medusa: 750,
      boss_roc: 900,
      boss_pharaoh: 1080,
    };
    for (const tpl of UNIQUE_BOSS_TEMPLATES) {
      if (this.bossRespawnAt.has(tpl.id)) continue;
      const delay = initialDelaySec[tpl.id] ?? (tpl.respawnSeconds || 240);
      this.bossRespawnAt.set(tpl.id, delay > 0 ? now + delay * 1000 : 0);
    }
  }

  // ==================== PER-MAP MONSTER & BOSS SPAWNING (7000x7000 REGION SCENES) ====================
  private populateMonstersForMap(mapId: MapId) {
    this.worldMonsters = [];
    this.pendingBossSkills = [];
    this.drops = [];
    this.targetId = null;
    this.autoAttackTargetId = null;
    const scene = getMapScene(mapId);
    const now = Date.now();

    for (const zone of scene.zones) {
      if (zone.isTown || zone.monsterTemplateIds.length === 0) continue;
      // Rich density across huge 7000x7000 regional hunting grounds (18 monsters per zone!)
      const count = 18;
      for (let i = 0; i < count; i++) {
        const tplId = zone.monsterTemplateIds[i % zone.monsterTemplateIds.length];
        const tpl = getMonsterTemplate(tplId);
        if (!tpl) continue;
        const sx = zone.x + 110 + Math.random() * Math.max(140, zone.width - 220);
        const sy = zone.y + 110 + Math.random() * Math.max(140, zone.height - 220);
        const grade = this.rollMobGrade(i);
        this.worldMonsters.push(this.instantiateMonster(tpl.id, zone.id, sx, sy, grade));
      }
    }

    // Spawn Unique Bosses belonging strictly to this Map Scene!
    for (const bossTpl of UNIQUE_BOSS_TEMPLATES) {
      const off = BOSS_SPAWN_OFFSETS[bossTpl.id] || { zoneId: bossTpl.zoneIds[0], rx: 0.5, ry: 0.5 };
      const z = scene.zones.find((zn) => zn.id === off.zoneId);
      if (!z) continue;
      const bx = z.x + z.width * off.rx;
      const by = z.y + z.height * off.ry;
      const ent = this.instantiateMonster(bossTpl.id, z.id, bx, by, 'unique');
      const respawnAt = this.bossRespawnAt.get(bossTpl.id) || 0;
      if (respawnAt > now) {
        ent.dead = true;
        ent.hp = 0;
        ent.respawnTimer = (respawnAt - now) / 1000;
      }
      this.worldMonsters.push(ent);
    }
  }

  public startMapTransition(title: string, subtitle: string, onMidpoint: () => void) {
    if (this.mapTransition) return;
    this.mapTransition = {
      title,
      subtitle,
      phase: 'fade_out',
      timer: 0,
      alpha: 0,
      onMidpoint,
    };
    this.emitHud();
  }

  private updateMapTransition(dt: number) {
    const tr = this.mapTransition;
    if (!tr) return;
    tr.timer += dt;
    if (tr.phase === 'fade_out') {
      tr.alpha = Math.min(1, tr.timer / 0.28);
      if (tr.timer >= 0.28) {
        tr.phase = 'hold';
        tr.timer = 0;
        tr.alpha = 1;
        tr.onMidpoint?.();
        tr.onMidpoint = undefined;
      }
    } else if (tr.phase === 'hold') {
      tr.alpha = 1;
      if (tr.timer >= 0.35) {
        tr.phase = 'fade_in';
        tr.timer = 0;
      }
    } else if (tr.phase === 'fade_in') {
      tr.alpha = Math.max(0, 1 - tr.timer / 0.32);
      if (tr.timer >= 0.32) {
        this.mapTransition = null;
      }
    }
    this.emitHud();
  }

  public loadMapImmediate(mapId: MapId, x: number, y: number, preserveCaravan = false) {
    this.clearTransientBuffsOnTeleport();
    const scene = getMapScene(mapId);
    this.player.currentMapId = mapId;
    if (!this.player.unlockedMaps.includes(mapId)) {
      this.player.unlockedMaps.push(mapId);
    }
    if (!this.player.discoveredTowns.includes(scene.townId)) {
      this.player.discoveredTowns.push(scene.townId);
    }
    this.player.x = Math.max(MAP_BORDER + 40, Math.min(scene.width - MAP_BORDER - 40, x));
    this.player.y = Math.max(MAP_BORDER + 40, Math.min(scene.height - MAP_BORDER - 40, y));
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.path = [];
    this.targetId = null;
    this.autoAttackTargetId = null;
    this.player.returnCastTimer = 0;

    // Bring Caravan + hired Hunter AI allies across Ferry / Gate!
    if (preserveCaravan && this.caravan && !this.caravan.completed && !this.caravan.failed) {
      this.caravan.x = this.player.x - 40;
      this.caravan.y = this.player.y + 18;
      for (const a of this.allies) {
        if (a.kind === 'hunter_npc' || a.kind === 'grab_pet' || a.kind === 'attack_pet' || a.kind === 'hawk') {
          a.x = this.player.x + (Math.random() - 0.5) * 60;
          a.y = this.player.y + (Math.random() - 0.5) * 60;
        }
      }
    } else {
      for (const a of this.allies) {
        a.x = this.player.x - 32;
        a.y = this.player.y + 20;
      }
    }

    terrainChunkCache.setMap(mapId);
    this.populateMonstersForMap(mapId);
    this.lastZoneId = getZoneAt(this.player.x, this.player.y, mapId).id;
    this.vfx.spawnRing(this.player.x, this.player.y, 85, '#5cc2e8');
    audioSys.play('heal');
    this.saveNow();
    this.emitHud();
  }

  public executeMapTransfer(portalId: string): { ok: boolean; msg: string } {
    const portal = getPortalById(portalId);
    if (!portal) return { ok: false, msg: 'Điểm vận chuyển không tồn tại.' };
    if (this.player.level < portal.reqLevel) {
      return { ok: false, msg: `Cần đạt tối thiểu Cấp ${portal.reqLevel} để qua [${portal.name}]!` };
    }
    if (this.player.gold < portal.costGold) {
      return { ok: false, msg: `Không đủ Vàng! Cần ${portal.costGold.toLocaleString()} Vàng để qua tuyến này.` };
    }
    this.player.gold -= portal.costGold;
    const destScene = getMapScene(portal.toMapId);
    const hasCaravan = !!(this.caravan && !this.caravan.completed && !this.caravan.failed);

    this.startMapTransition(`Đang đến: ${destScene.name}`, `${portal.arrivalBanner}`, () => {
      this.loadMapImmediate(portal.toMapId, portal.destX, portal.destY, true);
      this.showBanner(`🗺️ Đã đặt chân tới ${destScene.name} (${destScene.levelRange})!`, '#fbbf24');
      this.addLog(
        `⛵ ${portal.travelTitle} thành công${hasCaravan ? ' (đã đưa toàn bộ Đoàn Hàng & Bảo Tiêu sang vùng mới!)' : ''}!`,
        'rare'
      );
      if (hasCaravan && this.caravan) {
        const dz = getZoneById(this.caravan.destTownId);
        if (dz && dz.mapId === portal.toMapId) {
          this.navigateTo(getZoneCenter(dz).x, getZoneCenter(dz).y);
        }
      }
    });
    return { ok: true, msg: `Đang khởi hành: ${portal.travelTitle}...` };
  }

  private rollMobGrade(index: number): MonsterGrade {
    if (index === 0) return 'giant';
    if (index === 1) return 'party';
    if (index === 2 && Math.random() < 0.35) return 'giant_party';
    if (index % 3 === 0) return 'champion';
    return 'general';
  }

  public getDifficultyConfig() {
    return DIFFICULTY_CONFIG[this.player.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;
  }

  public setDifficulty(diff: GameDifficulty) {
    const prevCfg = this.getDifficultyConfig();
    const nextCfg = DIFFICULTY_CONFIG[diff] || DIFFICULTY_CONFIG.normal;
    if ((this.player.difficulty || 'normal') === diff) return;
    this.player.difficulty = diff;
    const ratio = nextCfg.mobHpMult / Math.max(0.1, prevCfg.mobHpMult);
    for (const m of this.worldMonsters) {
      const pct = m.dead ? 0 : m.hp / Math.max(1, m.maxHp);
      m.maxHp = Math.max(1, Math.round(m.maxHp * ratio));
      m.hp = m.dead ? 0 : Math.max(1, Math.round(m.maxHp * pct));
    }
    this.addLog(`⚙️ Đã chuyển Độ khó sang [${nextCfg.icon} ${nextCfg.label}]: ${nextCfg.desc}`, 'system');
    this.saveNow();
    this.emitHud(true);
  }

  private instantiateMonster(
    templateId: string,
    zoneId: string,
    x: number,
    y: number,
    grade: MonsterGrade
  ): MonsterEntity {
    const tpl = getMonsterTemplate(templateId)!;
    const gCfg = MONSTER_GRADE_CONFIG[grade];
    const diffCfg = this.getDifficultyConfig();
    const maxHp = Math.max(1, Math.round(tpl.baseHp * gCfg.hpMult * diffCfg.mobHpMult));
    return {
      id: `m_${templateId}_${Math.random().toString(36).slice(2, 8)}`,
      templateId: tpl.id,
      name: tpl.name,
      level: tpl.level,
      grade,
      zoneId,
      x,
      y,
      spawnX: x,
      spawnY: y,
      vx: 0,
      vy: 0,
      radius: Math.round(tpl.radius * (grade === 'unique' ? 1 : Math.min(1.55, gCfg.scale))),
      hp: maxHp,
      maxHp,
      phyAtk: Math.round(tpl.basePhyAtk * gCfg.atkMult),
      magAtk: Math.round(tpl.baseMagAtk * gCfg.atkMult),
      phyDef: tpl.basePhyDef,
      magDef: tpl.baseMagDef,
      moveSpeed: tpl.moveSpeed,
      attackRange: tpl.attackRange,
      attackCooldown: 1 / Math.max(0.3, tpl.attackSpeed),
      attackTimer: Math.random() * 0.6,
      aggroRange: tpl.aggroRange,
      targetId: null,
      statuses: [],
      facing: 0,
      animTime: Math.random() * 5,
      hitFlash: 0,
      dead: false,
      respawnTimer: 0,
      isUnique: !!tpl.isUnique,
      bossSkillTimers: (tpl.bossSkills || []).map((s) => s.cooldown * 0.6),
      triggeredPhases: [],
      color: tpl.color,
      accentColor: tpl.accentColor,
      shape: tpl.shape,
    };
  }

  // ==================== INPUT HANDLERS ====================
  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    this.handleCanvasClick(e.clientX, e.clientY, true);
  };

  private handlePointerDown = (e: PointerEvent) => {
    audioSys.unlock();
    if (e.button === 2) return;
    this.handleCanvasClick(e.clientX, e.clientY, false);
  };

  private findMonsterAtWorldPos(wx: number, wy: number): MonsterEntity | null {
    const zoom = this.getEffectiveCameraZoom();
    const pickPad = Math.round(28 / zoom);
    const searchRad = Math.round(125 / zoom);
    const nearby = this.grid.queryRadius(wx, wy, searchRad);
    let best: MonsterEntity | null = null;
    let bestD = Infinity;
    for (const m of nearby) {
      if (m.dead || m.hp <= 0) continue;
      // Check both ground center and sprite torso center (sprites extend upward from m.y)
      const dBase = Math.hypot(m.x - wx, m.y - wy);
      const dBody = Math.hypot(m.x - wx, m.y - m.radius * 0.45 - wy);
      const d = Math.min(dBase, dBody);
      if (d <= m.radius + pickPad && d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.canvas) return;
    const { x: wx, y: wy } = this.screenToWorld(e.clientX, e.clientY);
    const zoom = this.getEffectiveCameraZoom();
    const hovered = this.findMonsterAtWorldPos(wx, wy);
    this.hoveredMonsterId = hovered ? hovered.id : null;

    // Detect ground drop hover (shows single clean tooltip pill without cluttering the battlefield!)
    let nearDrop: GroundDrop | null = null;
    let bestDropD = 28 / zoom;
    for (let i = 0; i < this.drops.length; i++) {
      const dr = this.drops[i];
      const d = Math.hypot(dr.x - wx, dr.y - wy);
      if (d < bestDropD) {
        bestDropD = d;
        nearDrop = dr;
      }
    }
    this.hoveredDropId = nearDrop ? nearDrop.id : null;

    if (hovered) {
      this.canvas.style.cursor = 'crosshair';
    } else if (nearDrop || (this.instance.type === 'world' && getNearestNpc(wx, wy, 56 / zoom, this.player.currentMapId))) {
      this.canvas.style.cursor = 'pointer';
    } else {
      this.canvas.style.cursor = 'default';
    }
  };

  private handleCanvasClick(clientX: number, clientY: number, _isRightClick: boolean) {
    if (this.mapTransition) return;
    const { x: wx, y: wy } = this.screenToWorld(clientX, clientY);
    const zoom = this.getEffectiveCameraZoom();

    // 1. Check NPC click on CURRENT MAP (including Ferry / Gate / Tomb Transfer NPCs!)
    if (this.instance.type === 'world') {
      const npc = getNearestNpc(wx, wy, 72 / zoom, this.player.currentMapId);
      if (npc) {
        this.autoAttackTargetId = null;
        const dist = Math.hypot(npc.x - this.player.x, npc.y - this.player.y);
        if (dist <= 185) {
          if (npc.role === 'transfer' && npc.transferPortalId) {
            const p = getPortalById(npc.transferPortalId);
            if (p) this.onOpenTransferPortal?.(p);
          } else {
            this.onOpenNpc?.(npc);
          }
          audioSys.play('click');
          return;
        } else {
          this.navigateTo(npc.x, npc.y);
          this.addLog(`Đang chạy tới ${npc.name}...`, 'info');
          return;
        }
      }
    }

    // 2. Check monster click -> Lock target & continuously auto-attack until dead!
    const clickedMob = this.findMonsterAtWorldPos(wx, wy);
    if (clickedMob) {
      this.targetId = clickedMob.id;
      this.autoAttackTargetId = clickedMob.id;
      this.path = [];
      this.player.returnCastTimer = 0;
      if (!this.activeCast && this.castStanceTimer <= 0) {
        this.executeBasicAttackOn(clickedMob);
      }
      this.emitHud();
      return;
    }

    // 3. Check ground drop click
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const dr = this.drops[i];
      if (Math.hypot(dr.x - wx, dr.y - wy) < 34) {
        if (Math.hypot(dr.x - this.player.x, dr.y - this.player.y) < 140) {
          this.pickupDrop(i);
          return;
        }
      }
    }

    // 4. Move to clicked point (uses Gate-Aware A* if crossing town walls or buildings!)
    this.autoAttackTargetId = null;
    this.player.returnCastTimer = 0;
    this.cancelActiveCast('Hủy vận sức');
    if (
      this.instance.type === 'world' &&
      (segmentHitsTownObstacle(this.player.currentMapId, this.player.x, this.player.y, wx, wy, 15) ||
        isPointBlocked(this.player.currentMapId, wx, wy, 14))
    ) {
      this.path = findWorldPath(this.player.x, this.player.y, wx, wy, this.player.currentMapId);
    } else {
      this.path = [{ x: wx, y: wy }];
    }
    this.moveMarker = { x: wx, y: wy, life: 0.45 };
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    audioSys.unlock();

    const k = e.key.toLowerCase();
    this.keys.add(k);

    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.path = [];
      this.autoAttackTargetId = null;
      this.player.returnCastTimer = 0;
      if (!this.activeCast || this.activeCast.moveSpeedMult <= 0) {
        this.cancelActiveCast('Hủy vận sức');
      }
    }

    if (k === ' ') {
      e.preventDefault();
      this.pickupNearestLoot();
      return;
    }
    if (k === 'tab') {
      e.preventDefault();
      this.activateZerk();
      return;
    }
    if (k === 'z') {
      this.toggleAutoBot();
      return;
    }

    // F9 or Ctrl+Shift+D opens Dev Panel immediately!
    if (e.key === 'F9' || (e.ctrlKey && e.shiftKey && k === 'd')) {
      e.preventDefault();
      this.onShortcut?.('dev');
      return;
    }

    // F10 opens VIP Item Mall (Siêu Thị F10)
    if (e.key === 'F10') {
      e.preventDefault();
      this.onShortcut?.('f10');
      return;
    }

    // F1-F4 hotbar pages
    if (e.key === 'F1') { e.preventDefault(); this.setHotbarPage(0); return; }
    if (e.key === 'F2') { e.preventDefault(); this.setHotbarPage(1); return; }
    if (e.key === 'F3') { e.preventDefault(); this.setHotbarPage(2); return; }
    if (e.key === 'F4') { e.preventDefault(); this.setHotbarPage(3); return; }

    // Number keys 1-9, 0
    if (/^[0-9]$/.test(k)) {
      const slotIdx = k === '0' ? 9 : parseInt(k, 10) - 1;
      this.triggerHotbarSlot(slotIdx);
      return;
    }

    // UI Modal Shortcuts
    if (['m', 'i', 'c', 's', 'y', 'q', 'p', 'j', 'escape'].includes(k)) {
      this.onShortcut?.(k);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  // ==================== MAIN 60 FPS GAME LOOP ====================
  private loop = (now: number) => {
    try {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsedTime += dt;

      this.frameCounter += 1;
      this.fpsTimer += dt;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.frameCounter / this.fpsTimer);
        this.frameCounter = 0;
        this.fpsTimer = 0;
      }

      // Hitstop pause for crisp critical/nuke impact feel
      if (this.vfx.hitstopTimer > 0) {
        this.vfx.hitstopTimer = Math.max(0, this.vfx.hitstopTimer - dt);
      } else {
        this.update(dt);
      }

      this.render();

      this.hudEmitTimer += dt;
      const hasPotionCd = this.player.hpPotCd > 0 || this.player.mpPotCd > 0 || this.player.pillCd > 0;
      const hudInterval = hasPotionCd ? 0.065 : 0.125; // Smooth HUD without triggering modal DOM re-renders!
      if (this.hudEmitTimer >= hudInterval) {
        this.hudEmitTimer = 0;
        this.emitHud(false);
      }

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 30) {
        this.autoSaveTimer = 0;
        this.saveNow();
      }
    } catch (err) {
      console.error('[GameEngine loop recovered from error]', err);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    // Map Transition Fade Animation
    if (this.mapTransition) {
      this.updateMapTransition(dt);
      return;
    }

    // Day/Night Cycle (1 full game day = 12 real minutes)
    this.timeOfDay = (this.timeOfDay + dt * (24 / 720)) % 24;

    if (this.globalBanner) {
      this.globalBanner.timer -= dt;
      if (this.globalBanner.timer <= 0) this.globalBanner = null;
    }
    if (this.moveMarker) {
      this.moveMarker.life -= dt;
      if (this.moveMarker.life <= 0) this.moveMarker = null;
    }

    const stats = computePlayerStats(this.player);
    this.player.maxHp = stats.maxHp;
    this.player.maxMp = stats.maxMp;
    if (this.player.hp > stats.maxHp) this.player.hp = stats.maxHp;
    if (this.player.mp > stats.maxMp) this.player.mp = stats.maxMp;

    // Rebuild spatial hash grid ONLY for nearby alive monsters (< 1650px in world)
    this.grid.clear();
    const px = this.player.x;
    const py = this.player.y;
    const isWorld = this.instance.type === 'world';
    for (let i = 0; i < this.activeMonsters.length; i++) {
      const m = this.activeMonsters[i];
      if (m.dead) continue;
      if (isWorld) {
        const dx = m.x - px;
        const dy = m.y - py;
        if (dx * dx + dy * dy > 1650 * 1650) continue;
      }
      this.grid.insert(m);
    }

    if (this.playerAttackAnim > 0) {
      this.playerAttackAnim = Math.max(0, this.playerAttackAnim - dt * 3.8);
    }
    if (this.castStanceTimer > 0) {
      this.castStanceTimer = Math.max(0, this.castStanceTimer - dt);
    }
    if (this.globalSkillCd > 0) {
      this.globalSkillCd = Math.max(0, this.globalSkillCd - dt);
    }

    // Update Cooldowns, Buffs, Imbue, Zerk, Statuses, Passive Regen
    this.updatePlayerTimers(dt, stats);

    // Independent Auto-Potion (always active even when Auto-Bot is OFF!)
    this.updateAutoPotions(stats);

    // Return Scroll Cast
    if (this.player.returnCastTimer > 0) {
      this.player.returnCastTimer -= dt;
      if (this.player.returnCastTimer <= 0) {
        this.completeReturnToTown();
      }
    }

    // Auto-Bot AI or Manual Click-to-Auto-Attack
    if (this.autoBot.enabled) {
      this.updateAutoBot(dt, stats);
    } else if (this.autoAttackTargetId) {
      this.updateManualAutoAttack();
    }

    // Player Movement (Keyboard / Joystick / A* Waypoints)
    this.updatePlayerMovement(dt, stats);

    // Zone Discovery & Safe Zone Healing
    if (this.instance.type === 'world') {
      const z = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
      if (z.id !== this.lastZoneId) {
        this.lastZoneId = z.id;
        this.addLog(`Tiến vào khu vực: ${z.name}`, 'info');
        if (z.isTown) {
          this.player.homeTownId = z.id;
          if (!this.player.discoveredTowns.includes(z.id)) {
            this.player.discoveredTowns.push(z.id);
            this.addLog(`Đã mở khóa Cổng Dịch Chuyển: ${z.name}!`, 'rare');
          }
          if (!this.player.unlockedMaps.includes(this.player.currentMapId)) {
            this.player.unlockedMaps.push(this.player.currentMapId);
          }
          this.saveNow();
        }
      }
      if (z.isSafe && this.inCombatTimer <= 0) {
        // Resting in Safe Town: 3.0%/s HP & MP recovery (authentic SRO pace)
        this.player.hp = Math.min(stats.maxHp, this.player.hp + stats.maxHp * 0.03 * dt);
        this.player.mp = Math.min(stats.maxMp, this.player.mp + stats.maxMp * 0.03 * dt);
      }
    }

    // Update Monsters & Bosses
    this.updateMonsters(dt, stats);

    // Update Allies (Grab Pet, Attack Pet, Hawk, Hired Hunters, Arena/Guild AI)
    this.updateAllies(dt);

    // Update Caravan Job System
    this.updateCaravan(dt);

    // Update Instance Progression (FGW / Arena / Fortress)
    this.updateInstance(dt);

    // Ground drop despawn
    const nowMs = Date.now();
    for (let i = this.drops.length - 1; i >= 0; i--) {
      if (this.drops[i].despawnAt <= nowMs) this.drops.splice(i, 1);
    }

    // Smooth camera follow
    // Frame-rate independent smooth camera follow (zero jitter on mobile/60Hz/120Hz!)
    const camAlpha = 1 - Math.exp(-9 * dt);
    this.cameraX += (this.player.x - this.cameraX) * camAlpha;
    this.cameraY += (this.player.y - this.cameraY) * camAlpha;
    if (Math.abs(this.player.x - this.cameraX) < 0.25) this.cameraX = this.player.x;
    if (Math.abs(this.player.y - this.cameraY) < 0.25) this.cameraY = this.player.y;

    // Update VFX & Weather (including Jangan cherry blossoms & Dev weather override!)
    const curZone = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    const isJangan = this.player.currentMapId === 'map_jangan' && curZone.biome !== 'tomb_ruins';
    const activeWeather = this.devCheats.weatherOverride || (this.instance.type === 'world' ? curZone.weather : 'clear');
    this.vfx.update(
      dt,
      activeWeather,
      isJangan,
      this.viewportWidth,
      this.viewportHeight
    );

    // Dynamic BGM Theme Selection (2s crossfade)
    const selTarget = this.getSelectedTarget();
    const fightingUnique = !!selTarget?.isUnique || this.instance.type === 'fortress' || this.instance.type === 'arena';
    if (fightingUnique || curZone.biome === 'qin_tomb' || curZone.biome === 'town_qin_tomb' || curZone.biome === 'thief_town') {
      audioSys.setTheme('boss_tomb');
    } else if (curZone.biome === 'snow_mountain' || curZone.biome === 'town_hotan' || curZone.biome === 'oasis_jungle') {
      audioSys.setTheme('snow');
    } else if (curZone.biome === 'desert' || curZone.biome === 'deep_desert' || curZone.biome === 'town_donwhang' || curZone.biome === 'town_taklamakan') {
      audioSys.setTheme('desert');
    } else {
      audioSys.setTheme('jangan');
    }

    // 6-Tier Weapon Enhancement Spirit Motes (+5..+15 using zero-GC Object Pool!)
    const wPlus = this.player.equipment.weapon?.plus || 0;
    if (wPlus >= 5) {
      const spawnChance = wPlus >= 13 ? (this.playerMoving || this.playerAttackAnim > 0 ? 0.55 : 0.34) : wPlus >= 11 ? 0.3 : wPlus >= 9 ? 0.22 : 0.12;
      if (Math.random() < spawnChance) {
        const wx = this.player.x + Math.cos(this.player.facing) * 20;
        const wy = this.player.y + Math.sin(this.player.facing) * 16 - 4;
        const pCol =
          wPlus >= 13
            ? `hsl(${(this.elapsedTime * 240) % 360}, 95%, 72%)`
            : wPlus >= 11
            ? Math.random() < 0.5 ? '#ef4444' : '#fb923c'
            : wPlus >= 9
            ? '#38bdf8'
            : wPlus >= 7
            ? '#fbbf24'
            : '#e879f9';
        this.vfx.spawnParticle(
          wx,
          wy,
          (Math.random() - 0.5) * (wPlus >= 13 ? 48 : 34),
          -26 - Math.random() * 34,
          wPlus >= 13 ? 3.2 : 2.5,
          pCol,
          wPlus >= 13 ? 0.44 : 0.32,
          wPlus >= 11 && wPlus <= 12 ? 'flame' : 'spark'
        );
      }
    }
  }

  private updatePlayerTimers(dt: number, stats: ComputedStats) {
    if (this.basicAtkCd > 0) this.basicAtkCd = Math.max(0, this.basicAtkCd - dt);
    if (this.player.hpPotCd > 0) this.player.hpPotCd = Math.max(0, this.player.hpPotCd - dt);
    if (this.player.mpPotCd > 0) this.player.mpPotCd = Math.max(0, this.player.mpPotCd - dt);
    if (this.player.pillCd > 0) this.player.pillCd = Math.max(0, this.player.pillCd - dt);

    for (const sid of Object.keys(this.player.skillCooldowns)) {
      this.player.skillCooldowns[sid] -= dt;
      if (this.player.skillCooldowns[sid] <= 0) delete this.player.skillCooldowns[sid];
    }

    if (this.player.imbueTimer > 0) {
      this.player.imbueTimer -= dt;
      if (this.player.imbueTimer <= 0) {
        this.player.imbueTimer = 0;
        this.player.activeImbue = null;
      }
    }

    if (this.player.zerkActive) {
      this.player.zerkTimer -= dt;
      if (this.player.zerkTimer <= 0) {
        this.player.zerkActive = false;
        this.player.zerkTimer = 0;
        this.addLog('Trạng thái Cuồng Nộ (Zerk) đã kết thúc.', 'info');
      }
    }

    // Devil Spirit Active & Cooldown timers
    if (this.player.devilSpiritActive) {
      this.player.devilSpiritTimer -= dt;
      if (this.player.devilSpiritTimer <= 0) {
        this.player.devilSpiritActive = false;
        this.player.devilSpiritTimer = 0;
        this.addLog('Biến hình Linh Hồn Ác Quỷ (Devil Spirit) đã kết thúc.', 'info');
      }
    }
    if (this.player.devilSpiritCd > 0) {
      this.player.devilSpiritCd = Math.max(0, this.player.devilSpiritCd - dt);
    }

    // Active F10 VIP Buffs countdown
    for (let i = this.player.activeVipBuffs.length - 1; i >= 0; i--) {
      const vb = this.player.activeVipBuffs[i];
      vb.duration -= dt;
      if (vb.duration <= 0) {
        this.addLog(`Hiệu ứng VIP [${vb.name}] đã hết hạn.`, 'info');
        this.player.activeVipBuffs.splice(i, 1);
      }
    }

    // Buffs + HoT/MoT
    for (let i = this.player.buffs.length - 1; i >= 0; i--) {
      const b = this.player.buffs[i];
      b.duration -= dt;
      if (b.effects.hpRegenPerSec) {
        this.player.hp = Math.min(stats.maxHp, this.player.hp + b.effects.hpRegenPerSec * dt);
      }
      if (b.effects.mpRegenPerSec) {
        this.player.mp = Math.min(stats.maxMp, this.player.mp + b.effects.mpRegenPerSec * dt);
      }
      if (b.duration <= 0) this.player.buffs.splice(i, 1);
    }

    // Natural HP & MP regen (strict 0.2%/s in combat so Potions, Cleric Heals & Bard Mana Cycle genuinely matter!)
    if (this.inCombatTimer > 0) this.inCombatTimer = Math.max(0, this.inCombatTimer - dt);
    const hpNaturalRate = this.inCombatTimer > 0 ? 0.002 : 0.006;
    const mpNaturalRate = this.inCombatTimer > 0 ? 0.002 : 0.008;
    this.player.hp = Math.min(stats.maxHp, this.player.hp + stats.maxHp * hpNaturalRate * dt);
    this.player.mp = Math.min(stats.maxMp, this.player.mp + stats.maxMp * mpNaturalRate * dt);

    // Tick short post-cast release motion & flash (0.34s)
    if (this.castRelease) {
      this.castRelease.elapsed += dt;
      if (this.castRelease.elapsed >= this.castRelease.duration) {
        this.castRelease = null;
      }
    }

    // Tick active Class-Styled Channeling (D2: converging particles driven by CAST_STYLE_CONFIGS — ZERO cast bar/ring/timer!)
    if (this.activeCast) {
      const cc = this.player.statuses.some(
        (s) => s.type === 'stun' || s.type === 'freeze' || s.type === 'petrify' || s.type === 'knockdown' || s.type === 'sleep'
      );
      if (cc || this.player.pendingDeathResurrect) {
        this.cancelActiveCast('Bị khống chế — ngắt chiêu!');
      } else {
        this.activeCast.elapsed += dt;
        const progress = Math.min(1, this.activeCast.elapsed / Math.max(0.05, this.activeCast.duration));
        this.castParticleTimer -= dt;
        if (this.castParticleTimer <= 0) {
          this.castParticleTimer = this.settings.graphicsQuality === 'low' ? 0.085 : 0.042;
          const cfg = CAST_STYLE_CONFIGS[this.activeCast.castStyle] || CAST_STYLE_CONFIGS.holy_chant;
          const activeMount = this.player.pets.find((p) => p.active && (p.type === 'mount' || p.type === 'transport'));
          const rideY = activeMount ? -12 : 0;
          const dir = Math.cos(this.player.facing) >= 0 ? 1 : -1;
          const st = this.activeCast.castStyle;
          // Target focal point where particles converge for each class style!
          const focusX =
            st === 'sword_qi'
              ? this.player.x + dir * 12
              : st === 'fire_orb'
              ? this.player.x + dir * 6
              : st === 'bow_draw'
              ? this.player.x + Math.cos(this.player.facing) * 18
              : st === 'lightning_call'
              ? this.player.x + dir * 6
              : this.player.x;
          const focusY =
            st === 'fire_orb'
              ? this.player.y - 25 + rideY
              : st === 'lightning_call'
              ? this.player.y - 34 + rideY
              : st === 'polearm_spin' || st === 'rogue_shadow' || st === 'dark_vortex'
              ? this.player.y + 8 + rideY
              : st === 'sword_qi'
              ? this.player.y - 16 + rideY
              : this.player.y - 12 + rideY;

          const count = this.settings.graphicsQuality === 'low' ? 1 : progress > 0.6 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spawnR = st === 'holy_chant' ? 14 + Math.random() * 14 : 26 + Math.random() * 20;
            const sx = focusX + Math.cos(ang) * spawnR;
            const sy =
              st === 'holy_chant'
                ? this.player.y + 14 + rideY
                : st === 'polearm_spin'
                ? this.player.y + 12 + rideY + Math.sin(ang) * 9
                : focusY + Math.sin(ang) * spawnR * 0.78;
            // Inward converging velocity (or upward rising for holy_chant / swirling for polearm & bard)
            const life = 0.24 + Math.random() * 0.14;
            const vx =
              st === 'holy_chant'
                ? (Math.random() - 0.5) * 14
                : st === 'bard_play'
                ? -Math.sin(ang) * 32
                : ((focusX - sx) / life) * 0.92;
            const vy =
              st === 'holy_chant'
                ? -72 - Math.random() * 44
                : st === 'bard_play'
                ? -34 - Math.random() * 22
                : ((focusY - sy) / life) * 0.92;
            const pCol = Math.random() < 0.5 ? cfg.primaryColor : cfg.secondaryColor;
            const pSize = st === 'bard_play' ? 11 + progress * 3 : 2.2 + progress * 2.0;
            this.vfx.spawnParticle(sx, sy, vx, vy, pSize, pCol, life, cfg.particleKind);
          }
        }
        if (this.activeCast.elapsed >= this.activeCast.duration) {
          const finished = this.activeCast;
          this.activeCast = null;
          this.castParticleTimer = 0;
          const cfg = CAST_STYLE_CONFIGS[finished.castStyle] || CAST_STYLE_CONFIGS.holy_chant;
          const activeMount = this.player.pets.find((p) => p.active && (p.type === 'mount' || p.type === 'transport'));
          const rideY = activeMount ? -12 : 0;
          // Trigger crisp 0.34s style-specific RELEASE pose + short bright flash!
          this.castRelease = {
            style: finished.castStyle,
            elapsed: 0,
            duration: 0.34,
            color: cfg.primaryColor,
            angle: this.player.facing,
          };
          this.vfx.spawnSignature(
            'cast_converge',
            this.player.x,
            this.player.y - 14 + rideY,
            this.player.x,
            this.player.y - 14 + rideY,
            42,
            cfg.primaryColor,
            0.24
          );
          this.vfx.spawnBurst(
            this.player.x,
            this.player.y - 16 + rideY,
            cfg.primaryColor,
            10,
            135,
            cfg.particleKind
          );
          // Việc E: Release the Coiling Chinese Energy Dragon — dragon surges HEAD-FIRST leading the spell toward target!
          if (finished.dragonElement) {
            const tgtMob =
              (finished.targetId ? this.activeMonsters.find((m) => m.id === finished.targetId && !m.dead) : null) ||
              this.getSelectedTarget();
            const startX = this.player.x + Math.cos(this.player.facing) * 16;
            const startY = this.player.y - 20 + rideY;
            if (tgtMob) {
              const ang = Math.atan2(tgtMob.y - startY, tgtMob.x - startX);
              // Aim cleanly through target so dragon leads the projectile/blast and dissolves past impact!
              const tx = tgtMob.x + Math.cos(ang) * 42;
              const ty = tgtMob.y + Math.sin(ang) * 42;
              this.vfx.spawnLaunchingDragon(finished.dragonElement, startX, startY, tx, ty, false);
            } else {
              // Self-centered Force AoE (e.g. Thái Cực Hồi Sinh): golden-white dragon soars triumphantly forward-upward!
              const tx = startX + Math.cos(this.player.facing) * 210;
              const ty = startY + Math.sin(this.player.facing) * 120 - 48;
              this.vfx.spawnLaunchingDragon(finished.dragonElement, startX, startY, tx, ty, true);
            }
          }
          this.executeSkillNow(finished.skillId, finished.targetId);
          this.emitHud();
        }
      }
    }

    // Tick sequential multi-hit strikes (0.16s apart) so monster HP drops smoothly hit-by-hit!
    for (let i = this.pendingHits.length - 1; i >= 0; i--) {
      const ph = this.pendingHits[i];
      ph.delay -= dt;
      if (ph.delay <= 0) {
        this.pendingHits.splice(i, 1);
        const mob = this.activeMonsters.find((m) => m.id === ph.targetId && !m.dead);
        if (mob) {
          this.playerAttackAnim = 0.85;
          this.applyDamageToMonster(mob, ph.damage, ph.isCrit, ph.skill);
          this.vfx.spawnSlash(this.player.x, this.player.y, this.player.facing + (ph.hitIdx % 2 === 0 ? 0.25 : -0.25), this.player.activeImbue, 92);
          audioSys.play(ph.isCrit ? 'crit' : 'slash');
        }
      }
    }

    // Debuffs / DoTs on player
    for (let i = this.player.statuses.length - 1; i >= 0; i--) {
      const s = this.player.statuses[i];
      s.duration -= dt;
      if (s.type === 'burn' || s.type === 'poison' || s.type === 'bleed') {
        this.player.hp = Math.max(1, this.player.hp - s.power * dt);
      }
      if (s.duration <= 0) this.player.statuses.splice(i, 1);
    }
  }

  private updatePlayerMovement(dt: number, stats: ComputedStats) {
    if (this.player.pendingDeathResurrect) {
      this.playerMoving = false;
      return;
    }
    const isStunned = this.player.statuses.some(
      (s) => s.type === 'stun' || s.type === 'freeze' || s.type === 'petrify' || s.type === 'knockdown' || s.type === 'sleep'
    );
    const castMoveMult = this.activeCast ? this.activeCast.moveSpeedMult : 1;
    if (isStunned || this.castStanceTimer > 0 || (this.activeCast && castMoveMult <= 0)) {
      this.playerMoving = false;
      return;
    }

    let dx = this.joystickVec.x;
    let dy = this.joystickVec.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    const moveSpd = stats.moveSpeed * this.devCheats.speedMult * castMoveMult;
    const oldX = this.player.x;
    const oldY = this.player.y;
    let nextX = oldX;
    let nextY = oldY;

    if (dx !== 0 || dy !== 0) {
      this.autoAttackTargetId = null;
      this.path = [];
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.player.facing = Math.atan2(dy, dx);
      nextX = oldX + dx * moveSpd * dt;
      nextY = oldY + dy * moveSpd * dt;
      this.playerMoving = true;
    } else if (this.path.length > 0) {
      const wp = this.path[0];
      const dist = Math.hypot(wp.x - oldX, wp.y - oldY);
      if (dist < 14) {
        this.path.shift();
        this.playerMoving = false;
      } else {
        const vx = (wp.x - oldX) / dist;
        const vy = (wp.y - oldY) / dist;
        this.player.facing = Math.atan2(vy, vx);
        nextX = oldX + vx * moveSpd * dt;
        nextY = oldY + vy * moveSpd * dt;
        this.playerMoving = true;
      }
    } else {
      this.playerMoving = false;
    }

    // Solid Axis-Separated Sliding Collision against City Walls, Watchtowers, NPC Buildings & Ponds!
    if (this.instance.type === 'world' && (nextX !== oldX || nextY !== oldY)) {
      const resolved = resolveSlidingCollision(this.player.currentMapId, oldX, oldY, nextX, nextY, 15, false);
      this.player.x = resolved.x;
      this.player.y = resolved.y;
      if (resolved.collided && Math.hypot(resolved.x - oldX, resolved.y - oldY) < 0.25 && this.path.length > 0) {
        // Re-route cleanly around obstacle through nearest gate!
        const finalWp = this.path[this.path.length - 1];
        this.path = findWorldPath(this.player.x, this.player.y, finalWp.x, finalWp.y, this.player.currentMapId);
      }
    } else {
      this.player.x = nextX;
      this.player.y = nextY;
    }

    if (this.playerMoving) {
      this.footDustTimer -= dt;
      if (this.footDustTimer <= 0) {
        const hasSpeed = this.player.buffs.some((b) => (b.effects.speedPct || 0) >= 40);
        this.footDustTimer = hasSpeed ? 0.14 : 0.24;
        this.vfx.spawnFootDust(this.player.x, this.player.y, '#d9c5a0', hasSpeed);
        if (Math.random() < 0.35) audioSys.play('footstep');
      }
    }

    // Hard Natural Border Collision (340px river / cliff / forest / tomb walls on all 4 edges!)
    if (this.instance.type === 'world') {
      const scene = getMapScene(this.player.currentMapId);
      const minB = MAP_BORDER + 20;
      this.player.x = Math.max(minB, Math.min(scene.width - minB, this.player.x));
      this.player.y = Math.max(minB, Math.min(scene.height - minB, this.player.y));
    } else {
      this.player.x = Math.max(70, Math.min(1730, this.player.x));
      this.player.y = Math.max(70, Math.min(1330, this.player.y));
    }
  }

  // ==================== INDEPENDENT AUTO-POTION & MANUAL CLICK-TO-ATTACK ====================
  private updateAutoPotions(stats: ComputedStats) {
    if (this.player.pendingDeathResurrect || this.player.hp <= 0) return;
    const cfg = this.autoBot;
    const now = Date.now();

    const hpPct = (this.player.hp / Math.max(1, stats.maxHp)) * 100;
    if (cfg.autoHpEnabled && hpPct <= cfg.hpPotThreshold && this.player.hpPotCd <= 0) {
      const ok = this.useBestPotion('potion_hp');
      if (!ok && now - this.lastOutOfHpPotAt > 25000) {
        this.lastOutOfHpPotAt = now;
        this.addLog('🧪 Đã hết Bình Máu (HP)! Hãy về thành ghé Tiệm Dược Phẩm mua thêm.', 'info');
      }
    }

    const mpPct = (this.player.mp / Math.max(1, stats.maxMp)) * 100;
    if (cfg.autoMpEnabled && mpPct <= cfg.mpPotThreshold && this.player.mpPotCd <= 0) {
      const ok = this.useBestPotion('potion_mp');
      if (!ok && now - this.lastOutOfMpPotAt > 25000) {
        this.lastOutOfMpPotAt = now;
        this.addLog('💧 Đã hết Bình Mana (MP)! Hãy về thành ghé Tiệm Dược Phẩm mua thêm.', 'info');
      }
    }
  }

  private updateManualAutoAttack() {
    if (this.player.pendingDeathResurrect || !this.autoAttackTargetId) return;
    const target = this.activeMonsters.find((m) => m.id === this.autoAttackTargetId && !m.dead && m.hp > 0) || null;
    if (!target) {
      this.autoAttackTargetId = null;
      return;
    }
    this.targetId = target.id;

    // While channeling a skill or finishing post-cast stance, keep target lock and pause basic attack
    if (this.activeCast || this.castStanceTimer > 0) {
      this.path = [];
      return;
    }

    const isStunned = this.player.statuses.some(
      (s) => s.type === 'stun' || s.type === 'freeze' || s.type === 'petrify' || s.type === 'knockdown'
    );
    if (isStunned) return;

    const dist = Math.hypot(target.x - this.player.x, target.y - this.player.y);
    const range = this.getBasicAttackRange();
    if (dist > range + target.radius - 6) {
      this.path = [{ x: target.x, y: target.y }];
    } else {
      this.path = [];
      this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      if (this.basicAtkCd <= 0) {
        this.executeBasicAttackOn(target);
      }
    }
  }

  public setAutoPotionSettings(patch: Partial<Pick<AutoBotConfig, 'autoHpEnabled' | 'autoMpEnabled' | 'hpPotThreshold' | 'mpPotThreshold'>>) {
    Object.assign(this.autoBot, patch);
    this.saveNow();
    this.emitHud(true);
  }

  // ==================== AUTO-BOT (SBOT/MBOT — ZERO SPAM, ZERO CAST INTERRUPT, STRICT TOWN LOOP!) ====================
  private updateAutoBot(dt: number, stats: ComputedStats) {
    const cfg = this.autoBot;
    if (this.botActionDelay > 0) this.botActionDelay = Math.max(0, this.botActionDelay - dt);

    // 1. Universal Pill & Pet Potion (HP/MP potions are handled globally by updateAutoPotions!)
    if (cfg.useUniversalPill && this.player.statuses.length > 0 && this.player.pillCd <= 0) {
      this.useUniversalPill();
    }

    // Auto Pet Potion
    const atkPet = this.player.pets.find((p) => p.active && p.type === 'attack');
    if (atkPet && (atkPet.hp / atkPet.maxHp) * 100 < cfg.petPotThreshold) {
      this.usePetPotion();
    }

    // 2. Town Loop State Machine (only in world — strictly triggers ONLY on 0 HP pots / 0 MP pots / 100% Full Bag!)
    if (this.instance.type === 'world') {
      const curZone = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
      if (this.botStage === 'grinding') {
        // Auto-use VIP Repair Hammer right at the grinding spot when durability < 20%
        const lowDur = Object.values(this.player.equipment).some(
          (eq) => eq && eq.durability !== undefined && eq.maxDurability && eq.durability / eq.maxDurability < 0.2
        );
        if (lowDur && consumeStackItem(this.player, 'vip_repair_hammer', 1)) {
          for (const eq of Object.values(this.player.equipment)) {
            if (eq && eq.maxDurability) eq.durability = eq.maxDurability;
          }
          this.addLog('🔨 Auto-Bot tự dùng Búa Sửa Chữa Hoàng Kim — hồi 100% độ bền ngay tại bãi!', 'rare');
          audioSys.play('heal');
        }
        const triggerReason = shouldTriggerTownLoop(this.player, cfg);
        if (triggerReason && !curZone.isTown) {
          this.addLog(`Auto-Bot: ${triggerReason} → Về thành bảo trì!`, 'system');
          this.botStage = 'returning_cast';
          this.useReturnScroll();
          return;
        }
      } else if (this.botStage === 'returning_cast') {
        if (curZone.isTown) {
          this.botStage = 'town_sell_repair';
        } else if (this.player.returnCastTimer <= 0) {
          const ht = getZoneById(this.player.homeTownId) || getTownZoneForMap(this.player.currentMapId);
          const hc = getZoneCenter(ht);
          if (this.path.length === 0) this.navigateTo(hc.x, hc.y);
        }
        return;
      } else if (this.botStage === 'town_sell_repair') {
        const msgs = executeTownMaintenance(this.player, cfg);
        for (const m of msgs) this.addLog(m, 'info');
        this.botStage = 'walking_back';
        this.navigateTo(cfg.centerX, cfg.centerY);
        this.addLog('Auto-Bot hoàn tất bảo trì tại thành — đang chạy ra lại bãi train!', 'system');
        return;
      } else if (this.botStage === 'walking_back') {
        const distToSpot = Math.hypot(cfg.centerX - this.player.x, cfg.centerY - this.player.y);
        if (distToSpot < cfg.radius * 0.65) {
          this.botStage = 'grinding';
          this.path = [];
        } else if (this.path.length === 0) {
          this.navigateTo(cfg.centerX, cfg.centerY);
        }
        return;
      }
    }

    // NEVER interrupt active spell channeling or post-cast stance!
    if (this.activeCast || this.castStanceTimer > 0) return;

    // 3. Maintain Buffs & Imbue (ONLY re-cast when EXPIRED / <= 1.0s left, CD == 0, MP sufficient, and botActionDelay <= 0!)
    if (this.botActionDelay <= 0) {
      for (const bId of cfg.buffSkills) {
        const rank = this.player.skills[bId] || 0;
        if (rank <= 0) continue;
        if ((this.player.skillCooldowns[bId] || 0) > 0) continue;
        if (hasActiveBuff(this.player, bId, 1.0)) continue;
        const def = getSkillDef(bId);
        if (!def) continue;
        if (def.requireShield && !this.player.equipment.shield) continue;
        const mpCost = this.devCheats.noCooldown ? 0 : getSkillMpCost(def, rank, this.player.level, stats.mpCostMult);
        if (this.player.mp < mpCost) continue;
        if (this.castSkill(bId)) {
          this.botActionDelay = 0.35;
          return;
        }
      }

      if (cfg.imbueSkill) {
        const imbId = cfg.imbueSkill;
        const imbRank = this.player.skills[imbId] || 0;
        const imbDef = imbRank > 0 ? getSkillDef(imbId) : undefined;
        if (
          imbDef &&
          (this.player.skillCooldowns[imbId] || 0) <= 0 &&
          !hasActiveImbue(this.player, imbDef.imbueElement, 1.0)
        ) {
          const mpCost = this.devCheats.noCooldown ? 0 : getSkillMpCost(imbDef, imbRank, this.player.level, stats.mpCostMult);
          if (this.player.mp >= mpCost) {
            if (this.castSkill(imbId)) {
              this.botActionDelay = 0.35;
              return;
            }
          }
        }
      }
    }

    // 4. Loot nearby matching drops
    for (let i = 0; i < this.drops.length; i++) {
      const dr = this.drops[i];
      if (!matchesLootFilter(dr, cfg.lootFilter)) continue;
      const d = Math.hypot(dr.x - this.player.x, dr.y - this.player.y);
      if (d < 130) {
        this.pickupDrop(i);
        break;
      }
    }

    // 5. Return to train center if too far away (in world)
    if (this.instance.type === 'world') {
      const distCenter = Math.hypot(this.player.x - cfg.centerX, this.player.y - cfg.centerY);
      if (distCenter > cfg.radius + 140) {
        this.targetId = null;
        if (this.path.length === 0) this.navigateTo(cfg.centerX, cfg.centerY);
        return;
      }
    }

    // 6. Pick or keep target
    let target = this.getSelectedTarget();
    if (!target || target.dead) {
      const searchX = this.instance.type === 'world' ? cfg.centerX : this.player.x;
      const searchY = this.instance.type === 'world' ? cfg.centerY : this.player.y;
      const searchR = this.instance.type === 'world' ? cfg.radius : 1400;
      const candidates = this.grid.queryRadius(searchX, searchY, searchR);
      let best: MonsterEntity | null = null;
      let bestD = Infinity;
      for (const m of candidates) {
        if (m.dead) continue;
        const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      if (best) {
        this.targetId = best.id;
        target = best;
      } else {
        if (this.path.length === 0 && this.instance.type === 'world') {
          const ang = Math.random() * Math.PI * 2;
          const rr = Math.random() * cfg.radius * 0.45;
          this.path = [{ x: cfg.centerX + Math.cos(ang) * rr, y: cfg.centerY + Math.sin(ang) * rr }];
        }
        return;
      }
    }

    // 7. Auto Zerk on Giant / Party / Unique
    if (
      cfg.autoZerkOnSpecial &&
      !this.player.zerkActive &&
      this.player.zerkPoints >= 500 &&
      (target.grade === 'giant' || target.grade === 'giant_party' || target.grade === 'party' || target.isUnique)
    ) {
      this.activateZerk();
    }

    // 8. Attack rotation (respects botActionDelay = 0.35s, CD <= 0, MP >= cost; falls back cleanly to FREE basic attack!)
    const dist = Math.hypot(target.x - this.player.x, target.y - this.player.y);
    let desiredSkill: string | null = null;
    if (this.botActionDelay <= 0) {
      for (const sid of cfg.attackSkills) {
        const sRank = this.player.skills[sid] || 0;
        if (sRank <= 0) continue;
        if ((this.player.skillCooldowns[sid] || 0) > 0) continue;
        const def = getSkillDef(sid);
        if (!def) continue;
        if (def.requireShield && !this.player.equipment.shield) continue;
        const mpCost = this.devCheats.noCooldown ? 0 : getSkillMpCost(def, sRank, this.player.level, stats.mpCostMult);
        if (this.player.mp < mpCost) continue;
        desiredSkill = sid;
        break;
      }
    }

    const attackRange = desiredSkill ? getSkillDef(desiredSkill)!.range : this.getBasicAttackRange();
    if (dist > attackRange + target.radius - 12) {
      this.path = [{ x: target.x, y: target.y }];
    } else {
      this.path = [];
      this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      if (desiredSkill) {
        if (this.castSkill(desiredSkill)) {
          this.botActionDelay = 0.35;
        }
      } else if (this.basicAtkCd <= 0) {
        // Free basic attack fallback when skills are on CD or waiting for MP potion cooldown!
        this.executeBasicAttackOn(target);
      }
    }
  }

  // ==================== MONSTER AI & BOSS PHASES (WITH 1600PX HIBERNATION CULLING) ====================
  private updateMonsters(dt: number, stats: ComputedStats) {
    const playerZone = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    const playerStealth = this.player.buffs.some((b) => b.effects.stealth);
    const playerAntiAggro = this.player.buffs.some((b) => b.effects.antiAggro);
    const isWorld = this.instance.type === 'world';

    this.farAiAccum += dt;
    const runFarTick = this.farAiAccum >= 1.0;
    const farDt = runFarTick ? this.farAiAccum : 0;
    if (runFarTick) this.farAiAccum = 0;

    this.dotTickTimer += dt;
    const runDotTick = this.dotTickTimer >= 0.6;
    if (runDotTick) this.dotTickTimer -= 0.6;

    for (let idxM = 0; idxM < this.activeMonsters.length; idxM++) {
      const m = this.activeMonsters[idxM];
      const dxP = this.player.x - m.x;
      const dyP = this.player.y - m.y;
      const distSq = dxP * dxP + dyP * dyP;
      const isFar = isWorld && distSq > 1600 * 1600 && !m.isCaravanThief;

      if (m.dead) {
        if (isWorld && !m.isCaravanThief && !m.isCaravanHunter) {
          if (isFar) {
            if (!runFarTick) continue;
            m.respawnTimer -= farDt;
          } else {
            m.respawnTimer -= dt;
          }
          if (m.respawnTimer <= 0) {
            this.respawnMonster(m);
          }
        }
        continue;
      }

      // Far-zone AI hibernation: skip 60Hz AI/collision/pathing when > 1600px away
      if (isFar) {
        if (runFarTick) m.targetId = null;
        continue;
      }

      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      m.animTime += dt;

      // Status effects on monster
      let stunned = false;
      let slowMult = 1.0;
      for (let i = m.statuses.length - 1; i >= 0; i--) {
        const s = m.statuses[i];
        s.duration -= dt;
        if (
          s.type === 'stun' ||
          s.type === 'freeze' ||
          s.type === 'knockdown' ||
          s.type === 'petrify' ||
          s.type === 'sleep'
        ) {
          stunned = true;
        }
        if (s.type === 'frostbite' || s.type === 'slow_all') slowMult = 0.6;
        if ((s.type === 'burn' || s.type === 'poison' || s.type === 'bleed') && runDotTick) {
          const tickDmg = Math.max(1, Math.round(s.power * 0.6));
          m.hp = Math.max(0, m.hp - tickDmg);
          m.hitFlash = 0.08;
          const dotColor = s.type === 'burn' ? '#fb923c' : s.type === 'poison' ? '#c084fc' : '#f87171';
          this.vfx.addText(m.x + (Math.random() - 0.5) * 16, m.y - m.radius - 4, `-${tickDmg}`, dotColor, 12);
          if (m.id === this.targetId) this.emitHud();
          if (m.hp <= 0) {
            this.handleMonsterDeath(m);
            break;
          }
        }
        if (s.duration <= 0) {
          if (s.type === 'freeze') {
            this.vfx.spawnBurst(m.x, m.y, '#bae6fd', 12, 145, 'shard');
            audioSys.play('ice_shatter');
          }
          m.statuses.splice(i, 1);
        }
      }
      if (m.dead || stunned || m.isChest) continue;

      if (m.attackTimer > 0) m.attackTimer = Math.max(0, m.attackTimer - dt);

      // Determine aggro target
      const distPlayer = Math.hypot(this.player.x - m.x, this.player.y - m.y);
      if (this.instance.type === 'world' && playerZone.isSafe && !m.isCaravanThief) {
        m.targetId = null;
      } else if (!m.targetId && !playerStealth && distPlayer < m.aggroRange) {
        const tpl = getMonsterTemplate(m.templateId);
        // Bard Noise (antiAggro) prevents normal world monsters from auto-aggroing (Unique Bosses & Instances still aggro!)
        const blockedByNoise =
          playerAntiAggro &&
          this.instance.type === 'world' &&
          !m.isUnique &&
          !m.isCaravanThief &&
          !m.isArenaOpponent;
        if (
          !blockedByNoise &&
          (tpl?.aggressive || m.isUnique || m.isCaravanThief || m.isArenaOpponent || this.instance.type !== 'world')
        ) {
          m.targetId = 'player';
        }
      }

      // Caravan thieves prioritize caravan if close
      if (m.isCaravanThief && this.caravan && !this.caravan.completed && !this.caravan.failed) {
        const dCar = Math.hypot(this.caravan.x - m.x, this.caravan.y - m.y);
        if (dCar < distPlayer + 60) {
          if (dCar > m.attackRange) {
            const ang = Math.atan2(this.caravan.y - m.y, this.caravan.x - m.x);
            m.x += Math.cos(ang) * m.moveSpeed * slowMult * dt;
            m.y += Math.sin(ang) * m.moveSpeed * slowMult * dt;
          } else if (m.attackTimer <= 0) {
            m.attackTimer = m.attackCooldown;
            this.caravan.hp -= Math.round(m.phyAtk * 0.7);
            this.vfx.addText(this.caravan.x, this.caravan.y - 20, `-${Math.round(m.phyAtk * 0.7)}`, '#ef4444', 13);
            if (this.caravan.hp <= 0) {
              this.caravan.failed = true;
              this.addLog('Đoàn hàng đã bị Đạo Tặc phá hủy! Chuyến đi thất bại!', 'boss');
            }
          }
          continue;
        }
      }

      if (m.targetId === 'player') {
        if (this.instance.type === 'world' && distPlayer > 680 && !m.isCaravanThief) {
          m.targetId = null;
        } else if (distPlayer > m.attackRange + m.radius) {
          if (m.moveSpeed > 0) {
            const ang = Math.atan2(this.player.y - m.y, this.player.x - m.x);
            m.facing = ang;
            const nx = m.x + Math.cos(ang) * m.moveSpeed * slowMult * dt;
            const ny = m.y + Math.sin(ang) * m.moveSpeed * slowMult * dt;
            if (isWorld) {
              const res = resolveSlidingCollision(
                this.player.currentMapId,
                m.x,
                m.y,
                nx,
                ny,
                Math.min(24, m.radius * 0.75),
                !m.isCaravanThief
              );
              m.x = res.x;
              m.y = res.y;
            } else {
              m.x = nx;
              m.y = ny;
            }
          }
        } else if (m.attackTimer <= 0 && m.phyAtk + m.magAtk > 0) {
          m.attackTimer = m.attackCooldown / slowMult;
          this.monsterAttackPlayer(m, stats);
        }

        // Unique Boss Phase & Special Skills
        if (m.isUnique) {
          const tpl = getMonsterTemplate(m.templateId);
          if (tpl?.bossSkills) {
            const hpPct = (m.hp / m.maxHp) * 100;
            tpl.bossSkills.forEach((bs, idx) => {
              if (bs.phaseHpPct && hpPct <= bs.phaseHpPct && !m.triggeredPhases.includes(idx)) {
                m.triggeredPhases.push(idx);
                this.showBanner(`⚠️ ${m.name} kích hoạt chiêu [${bs.name}]!`, '#f97316');
                if (tpl.summonId) {
                  for (let k = 0; k < 2; k++) {
                    const add = this.instantiateMonster(
                      tpl.summonId,
                      m.zoneId,
                      m.x + (k === 0 ? -75 : 75),
                      m.y + 50,
                      'elite'
                    );
                    add.respawnTimer = 999999;
                    add.targetId = 'player';
                    this.activeMonsters.push(add);
                  }
                }
              }

              m.bossSkillTimers[idx] = (m.bossSkillTimers[idx] || bs.cooldown) - dt;
              if (m.bossSkillTimers[idx] <= 0 && distPlayer <= bs.aoeRadius + 40) {
                m.bossSkillTimers[idx] = bs.cooldown;
                // 0.95s dodgeable telegraph warning before Boss big skill lands!
                this.vfx.spawnGroundDecal('cast_seal', m.x, m.y, Math.min(260, bs.aoeRadius * 0.65), '#ef4444', 0.95);
                this.vfx.addText(m.x, m.y - m.radius - 28, `⚠️ ${bs.name}!`, '#fbbf24', 15, true);
                this.addLog(`⚠️ ${m.name} đang vận chiêu [${bs.name}] — hãy né xa hoặc bật thủ!`, 'boss');
                this.pendingBossSkills.push({
                  bossId: m.id,
                  name: bs.name,
                  x: m.x,
                  y: m.y,
                  radius: bs.aoeRadius,
                  mult: bs.dmgMult,
                  status: bs.status,
                  color: m.accentColor,
                  timer: 0.95,
                });
              }
            });
          }
        }
      } else if (m.moveSpeed > 0) {
        // Gentle idle leash back to spawn
        const dSpawn = Math.hypot(m.spawnX - m.x, m.spawnY - m.y);
        if (dSpawn > 160) {
          const ang = Math.atan2(m.spawnY - m.y, m.spawnX - m.x);
          m.x += Math.cos(ang) * m.moveSpeed * 0.5 * dt;
          m.y += Math.sin(ang) * m.moveSpeed * 0.5 * dt;
        }
      }
    }

    // Resolve telegraphed Boss skills after their 0.95s dodge window!
    if (this.pendingBossSkills.length > 0) {
      for (let i = this.pendingBossSkills.length - 1; i >= 0; i--) {
        const pb = this.pendingBossSkills[i];
        pb.timer -= dt;
        if (pb.timer > 0) continue;
        this.pendingBossSkills.splice(i, 1);
        const boss = this.activeMonsters.find((ent) => ent.id === pb.bossId && !ent.dead);
        if (!boss) continue;
        this.vfx.spawnRing(pb.x, pb.y, pb.radius, pb.color);
        this.vfx.triggerShake(8, 0.25);
        const distNow = Math.hypot(this.player.x - pb.x, this.player.y - pb.y);
        if (distNow <= pb.radius + 35) {
          this.addLog(`${boss.name} giáng chiêu [${pb.name}]!`, 'boss');
          this.monsterAttackPlayer(boss, stats, pb.mult, pb.status);
        } else {
          this.vfx.addText(this.player.x, this.player.y - 30, 'NÉ CHIÊU BOSS!', '#38bdf8', 15, true);
          this.addLog(`✨ Bạn đã né kịp chiêu [${pb.name}] của ${boss.name}!`, 'combat');
        }
      }
    }
  }

  private respawnMonster(m: MonsterEntity) {
    m.dead = false;
    m.hp = m.maxHp;
    m.x = m.spawnX;
    m.y = m.spawnY;
    m.targetId = null;
    m.statuses = [];
    m.triggeredPhases = [];
    if (m.isUnique) {
      this.bossRespawnAt.set(m.templateId, 0);
      const z = getZoneById(m.zoneId);
      const text = `👑 [${m.name}] đã xuất hiện tại ${z ? z.shortName : m.zoneId}!`;
      this.showBanner(text, '#fbbf24');
      this.addLog(text, 'boss');
      audioSys.play('boss_spawn');
      this.emitHud(true);
    }
  }

  private monsterAttackPlayer(
    m: MonsterEntity,
    stats: ComputedStats,
    mult = 1.0,
    extraStatus?: StatusEffectType
  ) {
    if (this.player.pendingDeathResurrect) return;
    // Dev God Mode: immune to damage & debuffs!
    if (this.devCheats.godMode) {
      this.vfx.addText(this.player.x, this.player.y - 24, 'BẤT TỬ!', '#fbbf24', 13, true);
      return;
    }

    // Interrupt return scroll on hit!
    if (this.player.returnCastTimer > 0) {
      this.player.returnCastTimer = 0;
      this.addLog('Bị tấn công — Giấy Về Thành bị gián đoạn!', 'combat');
    }

    // Block check (Shield + Golden Bagua Flash!)
    if (stats.blockRate > 0 && Math.random() * 100 < stats.blockRate) {
      this.vfx.addText(this.player.x, this.player.y - 24, 'ĐỠ ĐÒN!', '#60a5fa', 14, true);
      this.vfx.spawnSignature('bagua_flash', this.player.x, this.player.y, this.player.x, this.player.y, 64, '#fbbf24', 0.35);
      return;
    }

    // Parry / Dodge check
    if (Math.random() * 100 < stats.parryRate * 0.45) {
      this.vfx.addText(this.player.x, this.player.y - 24, 'NÉ TRÁNH!', '#c084fc', 14, true);
      return;
    }

    const weaken = m.statuses.find((s) => s.type === 'weaken_atk');
    const atkFactor = weaken ? 1 - weaken.power : 1;
    const raw = (m.phyAtk * 0.65 + m.magAtk * 0.35) * atkFactor * mult;
    const def = stats.phyDef * 0.65 + stats.magDef * 0.35;
    // Level-normalized player DEF scale: Lv1-15 keeps exact Phase 3 pacing (10-21 dmg), Lv20-120 stays 2-4% normal / 8-12% boss!
    const pDefScale = m.level <= 15 ? 100 : 100 + (m.level - 15) * 32;
    let dmg = Math.max(2, Math.round(raw * (pDefScale / (pDefScale + Math.max(0, def) * 0.72))));

    // Magical & All-Damage reduction buffs (Heuksal / Cleric Bless / Warrior Pain Quota / Bard Guard Tambour) + VIP Scroll
    let reducePct = 0;
    let allReducePct = 0;
    let reflectPct = 0;
    for (const b of this.player.buffs) {
      if (b.effects.magDmgReducePct) reducePct = Math.max(reducePct, b.effects.magDmgReducePct);
      if (b.effects.allDmgReducePct) allReducePct = Math.max(allReducePct, b.effects.allDmgReducePct);
      if (b.effects.reflectPct) reflectPct = Math.max(reflectPct, b.effects.reflectPct);
    }
    let totalReducePct = Math.min(75, Math.max(reducePct, allReducePct) + (reducePct > 0 && allReducePct > 0 ? 10 : 0));
    for (const vb of this.player.activeVipBuffs || []) {
      if (vb.effects.dmgReducePct) totalReducePct = Math.min(85, totalReducePct + vb.effects.dmgReducePct);
    }
    dmg = Math.max(1, Math.round(dmg * (1 - totalReducePct / 100)));

    // Boss Unique damage safety rail: normal hit <= 12.5% maxHp, big skill <= 25% maxHp (proper level -> survives 6-8+ hits!)
    if (m.isUnique) {
      const isBigSkill = mult > 1.05;
      const properLevel = this.player.level >= m.level - 10;
      const maxSingleHitPct = properLevel ? (isBigSkill ? 0.25 : 0.125) : isBigSkill ? 0.35 : 0.2;
      const maxAllowed = Math.max(25, Math.round(stats.maxHp * maxSingleHitPct));
      if (dmg > maxAllowed) dmg = maxAllowed;
    }

    // Snow Shield MP Absorption!
    if (stats.snowShieldPct > 0 && this.player.mp > 0) {
      const absorbed = Math.min(this.player.mp, Math.round(dmg * (stats.snowShieldPct / 100)));
      this.player.mp -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        this.vfx.addText(this.player.x + 18, this.player.y - 10, `-${absorbed} MP (Tuyết Thuẫn)`, '#38bdf8', 12);
        this.vfx.spawnSignature('snow_flash', this.player.x, this.player.y, this.player.x, this.player.y, 44, '#38bdf8', 0.25);
      }
    }

    this.inCombatTimer = 6.0;
    this.player.hp -= dmg;
    this.vfx.addText(this.player.x, this.player.y - 20, `-${dmg}`, '#f87171', 14, true);

    // Warlock Reflect Damage!
    if (reflectPct > 0 && !m.dead && m.hp > 0 && dmg > 0) {
      const refDmg = Math.max(1, Math.round(dmg * (reflectPct / 100)));
      m.hp = Math.max(0, m.hp - refDmg);
      m.hitFlash = 0.08;
      this.vfx.addText(m.x, m.y - m.radius - 10, `-${refDmg} (Phản Đòn)`, '#e879f9', 13, true);
      if (m.hp <= 0) {
        this.handleMonsterDeath(m);
      }
    }

    if (extraStatus) {
      const resist = stats.statusResistPct;
      if (Math.random() * 100 >= resist) {
        const dur = this.player.zerkActive ? 1.5 : 3.0;
        this.player.statuses.push({ type: extraStatus, duration: dur, maxDuration: dur, power: Math.max(15, m.level * 4) });
        if (
          extraStatus === 'stun' ||
          extraStatus === 'freeze' ||
          extraStatus === 'knockdown' ||
          extraStatus === 'petrify' ||
          extraStatus === 'sleep'
        ) {
          this.cancelActiveCast('Bị khống chế — ngắt chiêu!');
        }
      }
    }

    if (this.player.hp <= 0) {
      this.handlePlayerDeath();
    } else {
      this.emitHud();
    }
  }

  private handlePlayerDeath() {
    if (this.instance.type === 'world') {
      const curZ = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
      this.player.lastDeathPos = {
        mapId: this.player.currentMapId,
        x: this.player.x,
        y: this.player.y,
        zoneName: curZ.shortName,
      };
    }

    // Check for F10 Instant Resurrection Scroll!
    if (this.player.inventory.some((i) => i.templateId === 'vip_resurrect_scroll')) {
      this.player.pendingDeathResurrect = true;
      this.player.hp = 1;
      this.player.returnCastTimer = 0;
      this.autoBot.enabled = false;
      this.addLog('🪽 Bạn mang theo Giấy Hồi Sinh Tại Chỗ! Hãy chọn hồi sinh ngay hoặc về thành.', 'rare');
      this.emitHud();
      return;
    }

    this.declineResurrectToTown();
  }

  public confirmInstantResurrect(): boolean {
    if (!this.player.pendingDeathResurrect) return false;
    if (!consumeStackItem(this.player, 'vip_resurrect_scroll', 1)) {
      this.declineResurrectToTown();
      return false;
    }
    this.player.pendingDeathResurrect = false;
    this.player.statuses = [];
    const stats = computePlayerStats(this.player);
    this.player.hp = stats.maxHp;
    this.player.mp = stats.maxMp;
    this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 90, '#fef08a', 0.8);
    this.vfx.spawnBurst(this.player.x, this.player.y, '#fde047', 26, 180);
    this.vfx.addText(this.player.x, this.player.y - 36, 'HỒI SINH TẠI CHỖ!', '#fde047', 18, true);
    audioSys.play('levelup');
    this.addLog('🪽 Đã dùng Giấy Hồi Sinh Tại Chỗ — phục hồi 100% HP & MP!', 'rare');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public declineResurrectToTown() {
    this.player.pendingDeathResurrect = false;
    this.addLog('Bạn đã tử trận! Hồi sinh tại thành lưu tọa độ gần nhất.', 'boss');
    this.player.statuses = [];
    this.player.returnCastTimer = 0;
    this.targetId = null;
    this.autoAttackTargetId = null;

    if (this.instance.type !== 'world') {
      this.exitInstance(false);
    }

    const ht = getZoneById(this.player.homeTownId) || getTownZoneForMap(this.player.currentMapId);
    const hc = getZoneCenter(ht);
    if (ht.mapId !== this.player.currentMapId) {
      this.loadMapImmediate(ht.mapId, hc.x, hc.y, false);
    } else {
      this.player.x = hc.x;
      this.player.y = hc.y;
    }
    const stats = computePlayerStats(this.player);
    this.player.hp = Math.round(stats.maxHp * 0.75);
    this.player.mp = Math.round(stats.maxMp * 0.75);
    this.autoBot.enabled = false;
    this.botStage = 'grinding';
    this.emitHud();
  }

  // ==================== PLAYER COMBAT & SKILLS ====================
  public getBasicAttackRange(): number {
    const wt = this.player.equipment.weapon?.weaponType;
    let base =
      wt === 'bow' || wt === 'crossbow' || wt === 'staff' || wt === 'warlock_rod' || wt === 'cleric_rod' || wt === 'harp'
        ? 320
        : 95;
    const eyeRank = this.player.skills.pa_passive_eye || 0;
    if (wt === 'bow' && eyeRank > 0) base += eyeRank * 12;
    return base;
  }

  public getSelectedTarget(): MonsterEntity | null {
    if (!this.targetId) return null;
    return this.activeMonsters.find((m) => m.id === this.targetId && !m.dead && m.hp > 0) || null;
  }

  private findNearestAliveMonster(maxRadius = 560): MonsterEntity | null {
    const near = this.grid.queryRadius(this.player.x, this.player.y, maxRadius);
    let best: MonsterEntity | null = null;
    let bestD = Infinity;
    for (const m of near) {
      if (m.dead || m.hp <= 0) continue;
      const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    if (!best) {
      for (const m of this.activeMonsters) {
        if (m.dead || m.hp <= 0) continue;
        const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
        if (d <= maxRadius + 140 && d < bestD) {
          bestD = d;
          best = m;
        }
      }
    }
    return best;
  }

  /**
   * Engaged by Mobile Basic Attack button (or manual attack hotkey):
   * Auto-selects nearest monster if none selected, locks autoAttackTargetId,
   * and continuously approaches & strikes until the monster dies!
   */
  public triggerManualBasicAttack() {
    if (this.player.pendingDeathResurrect) return;
    let target = this.getSelectedTarget();
    if (!target) {
      target = this.findNearestAliveMonster(560);
      if (!target) return;
    }
    this.targetId = target.id;
    this.autoAttackTargetId = target.id;
    this.player.returnCastTimer = 0;
    if (!this.activeCast && this.castStanceTimer <= 0) {
      this.executeBasicAttackOn(target);
    }
    this.emitHud();
  }

  private executeBasicAttackOn(target: MonsterEntity) {
    if (target.dead || target.hp <= 0) return;
    const dist = Math.hypot(target.x - this.player.x, target.y - this.player.y);
    const range = this.getBasicAttackRange();
    if (dist > range + target.radius + 4) {
      this.path = [{ x: target.x, y: target.y }];
      return;
    }
    if (this.basicAtkCd > 0) return;

    const stats = computePlayerStats(this.player);
    this.basicAtkCd = 0.72 / stats.attackSpeed;
    this.playerAttackAnim = 1.0;
    this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    const res = calculateSkillDamage(stats, this.player, target, null, 1);
    const wt = this.player.equipment.weapon?.weaponType;

    if (range > 150) {
      const isMagic = isMagicBasicWeapon(wt);
      const col =
        this.player.activeImbue === 'fire'
          ? '#ff6a1a'
          : this.player.activeImbue === 'cold'
          ? '#42c8f5'
          : this.player.activeImbue === 'lightning'
          ? '#c084fc'
          : this.player.activeImbue === 'poison'
          ? '#4ade80'
          : isMagic
          ? wt === 'cleric_rod' || wt === 'harp'
            ? '#fde047'
            : wt === 'warlock_rod'
            ? '#c084fc'
            : '#60a5fa'
          : '#fde047';
      this.vfx.spawnFlyingProjectile({
        style: isMagic ? 'warlock_orb' : 'arrow',
        x: this.player.x,
        y: this.player.y - 6,
        tx: target.x,
        ty: target.y,
        speed: isMagic ? 640 : 720,
        radius: isMagic ? 14 : 10,
        color: col,
        onImpact: () => {
          if (!target.dead && target.hp > 0) {
            this.applyDamageToMonster(target, res.damage, res.isCrit, null);
            this.tryApplyImbueStatus(target);
          }
        },
      });
      audioSys.play(isMagic ? 'lightning' : 'bow');
    } else {
      this.applyDamageToMonster(target, res.damage, res.isCrit, null);
      this.vfx.spawnSlash(this.player.x, this.player.y, this.player.facing, this.player.activeImbue, 88);
      audioSys.play(res.isCrit ? 'crit' : 'slash');
      this.tryApplyImbueStatus(target);
    }
  }

  public performBasicAttack(engageAutoLoop = false) {
    if (engageAutoLoop) {
      this.triggerManualBasicAttack();
      return;
    }
    if (this.basicAtkCd > 0) return;
    let target = this.getSelectedTarget();
    if (!target) {
      target = this.findNearestAliveMonster(360);
      if (!target) return;
      this.targetId = target.id;
    }
    this.executeBasicAttackOn(target);
  }

  public castSkill(skillId: string): boolean {
    if (this.activeCast) return false;
    const def = getSkillDef(skillId);
    const rank = this.player.skills[skillId] || 0;
    if (!def || rank <= 0 || def.kind === 'passive') return false;
    if (!this.devCheats.noCooldown && this.player.skillCooldowns[skillId]) return false;
    const isOffensiveSkill = def.kind === 'attack' || def.kind === 'aoe' || def.kind === 'nuke';
    if (!this.devCheats.noCooldown && isOffensiveSkill && this.globalSkillCd > 0) return false;

    const stats = computePlayerStats(this.player);
    const mpCost = this.devCheats.noCooldown ? 0 : getSkillMpCost(def, rank, this.player.level, stats.mpCostMult);
    if (this.player.mp < mpCost) {
      this.vfx.addText(this.player.x, this.player.y - 30, `Thiếu MP! (Cần ${mpCost})`, '#60a5fa', 13);
      return false;
    }

    // Require shield check
    if (def.requireShield && !this.player.equipment.shield) {
      this.addLog(`Chiêu [${def.name}] yêu cầu trang bị Khiên!`, 'info');
      return false;
    }

    // Pre-validate target & range for offensive/debuff skills BEFORE channeling!
    let target: MonsterEntity | null = null;
    if (def.kind === 'attack' || def.kind === 'aoe' || def.kind === 'nuke' || def.kind === 'debuff') {
      target = this.getSelectedTarget();
      if (!target) {
        const near = this.grid.queryRadius(this.player.x, this.player.y, Math.max(360, def.range + 80));
        let bestD = Infinity;
        for (const m of near) {
          if (m.dead) continue;
          const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
          if (d < bestD) {
            bestD = d;
            target = m;
          }
        }
        if (!target) return false;
        this.targetId = target.id;
      }
      const dist = Math.hypot(target.x - this.player.x, target.y - this.player.y);
      if (dist > def.range + target.radius + 25) {
        this.path = [{ x: target.x, y: target.y }];
        return false;
      }
      this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    }

    // Class-based Cast / Channel Profile (C4 timings preserved + D2 10 visual castStyles, ZERO HUD cast bar!)
    const castProfile = getSkillCastProfile(def);
    if (castProfile.castTime > 0 && !this.devCheats.noCooldown) {
      const hasteFactor = Math.max(0.85, Math.min(1.2, stats.attackSpeed));
      const castDur = Math.max(0.15, Number((castProfile.castTime / hasteFactor).toFixed(2)));
      if (castProfile.moveSpeedMult <= 0) {
        this.path = [];
      }
      const element = getSkillCastElement(def);
      const styleCfg = CAST_STYLE_CONFIGS[castProfile.castStyle] || CAST_STYLE_CONFIGS.holy_chant;
      const dragonElement = getChineseCastDragon(def, castProfile.castTime);
      this.activeCast = {
        skillId,
        skillName: def.name,
        targetId: target?.id || null,
        elapsed: 0,
        duration: castDur,
        color: def.vfxColor || styleCfg.primaryColor,
        element,
        castStyle: castProfile.castStyle,
        dragonElement,
        moveSpeedMult: castProfile.moveSpeedMult,
      };
      this.castRelease = null;
      this.castParticleTimer = 0;
      this.emitHud();
      return true;
    }

    return this.executeSkillNow(skillId, target?.id || null);
  }

  private executeSkillNow(skillId: string, preferredTargetId: string | null): boolean {
    const def = getSkillDef(skillId);
    const rank = this.player.skills[skillId] || 0;
    if (!def || rank <= 0 || def.kind === 'passive') return false;

    const stats = computePlayerStats(this.player);
    const mpCost = this.devCheats.noCooldown ? 0 : getSkillMpCost(def, rank, this.player.level, stats.mpCostMult);
    if (this.player.mp < mpCost) {
      this.vfx.addText(this.player.x, this.player.y - 30, `Thiếu MP! (Cần ${mpCost})`, '#60a5fa', 13);
      return false;
    }

    // Wuxia Skill Callout above hero on EVERY active skill!
    const calloutCol = def.vfxColor || '#ffe599';

    // Classic SRO Race Cooldown Balance: Chinese 30% faster cooldowns + Bard passive CD reduction
    const bardCdRank = this.player.skills.eu_brd_passive || 0;
    const raceCdMult = this.player.race === 'chinese' ? 0.70 : 1.0;
    const cdMult = Math.max(0.55, raceCdMult - bardCdRank * 0.02);

    // Self-target kinds: Imbue, Buff, Heal, Summon, Dash
    if (def.kind === 'imbue' && def.imbueElement) {
      this.player.mp -= mpCost;
      if (!this.devCheats.noCooldown) {
        this.player.skillCooldowns[skillId] = def.cooldown * cdMult;
      }
      this.player.activeImbue = def.imbueElement;
      this.player.imbueTimer = def.duration || 15;
      this.vfx.spawnSkillCallout(this.player.x, this.player.y, def.name, calloutCol);
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 44, calloutCol, 0.55);
      this.vfx.spawnRing(this.player.x, this.player.y, 62, calloutCol);
      audioSys.play(
        def.imbueElement === 'fire'
          ? 'fire'
          : def.imbueElement === 'cold'
          ? 'cold'
          : def.imbueElement === 'poison'
          ? 'debuff'
          : 'lightning'
      );
      return true;
    }

    if (def.kind === 'buff' || def.kind === 'summon') {
      this.player.mp -= mpCost;
      if (!this.devCheats.noCooldown) {
        this.player.skillCooldowns[skillId] = def.cooldown * cdMult;
      }
      this.vfx.spawnSkillCallout(this.player.x, this.player.y, def.name, calloutCol);
      const eff = { ...(def.buffEffects || {}) };
      if (eff.speedPct) eff.speedPct += (rank - 1) * 5;
      if (eff.phyDefAdd) eff.phyDefAdd += (rank - 1) * 28;
      if (eff.magDefAdd) eff.magDefAdd += (rank - 1) * 28;
      if (eff.hpRegenPerSec) {
        const clrHealMult = 1 + (this.player.skills.eu_clr_passive || 0) * 0.06;
        eff.hpRegenPerSec = Math.round(eff.hpRegenPerSec * (1 + (rank - 1) * 0.35) * clrHealMult);
      }
      if (eff.mpRegenPerSec) {
        eff.mpRegenPerSec = Math.round(eff.mpRegenPerSec * (1 + (rank - 1) * 0.35));
      }
      if (eff.snowShieldPct) {
        const capByInt = this.player.int >= 120 ? 60 : this.player.int >= 70 ? 45 : 30;
        eff.snowShieldPct = Math.min(capByInt, eff.snowShieldPct + (rank - 1) * 4);
      }
      if (skillId === 'eu_clr_holyspell' || skillId === 'eu_war_wargod_90') {
        this.player.statuses = [];
        this.vfx.addText(
          this.player.x,
          this.player.y - 28,
          skillId === 'eu_war_wargod_90' ? 'CHIẾN THẦN BẤT KHUẤT!' : 'MIỄN NHIỄM THÁNH KHIÊN!',
          '#fef08a',
          14,
          true
        );
      }
      const existing = this.player.buffs.findIndex((b) => b.skillId === skillId);
      const buffObj = {
        skillId,
        name: def.name,
        icon: def.icon,
        duration: def.duration || 120,
        maxDuration: def.duration || 120,
        effects: eff,
      };
      if (existing >= 0) this.player.buffs[existing] = buffObj;
      else this.player.buffs.push(buffObj);

      if (def.kind === 'summon') {
        // Summon Hawk ally!
        this.allies = this.allies.filter((a) => a.kind !== 'hawk');
        this.allies.push({
          id: `hawk_${Date.now()}`,
          name: 'Thần Ưng Lôi Điện',
          kind: 'hawk',
          x: this.player.x + 30,
          y: this.player.y - 25,
          hp: 9999,
          maxHp: 9999,
          atk: Math.round(stats.phyAtkMax * 0.45),
          attackRange: 260,
          attackTimer: 0,
          color: '#facc15',
          facing: 0,
          animTime: 0,
        });
      }
      if (skillId === 'bi_shieldbuff' || skillId === 'eu_war_wargod_90') {
        this.vfx.spawnSignature('bagua_flash', this.player.x, this.player.y, this.player.x, this.player.y, skillId === 'eu_war_wargod_90' ? 115 : 88, '#fbbf24', 0.72);
      } else if (
        skillId === 'eu_brd_march' ||
        skillId === 'eu_brd_manacycle' ||
        skillId === 'eu_brd_calm' ||
        skillId === 'eu_brd_tambour' ||
        skillId === 'eu_brd_immortal_90'
      ) {
        this.vfx.spawnMusicNotes(this.player.x, this.player.y);
        if (skillId === 'eu_brd_immortal_90') {
          this.vfx.spawnRing(this.player.x, this.player.y, 92, '#5eead4');
        }
      } else if (skillId === 'eu_clr_bless' || skillId === 'eu_clr_recovery' || skillId === 'eu_clr_holyspell') {
        this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 70, '#fef08a', 0.65);
      } else {
        this.vfx.spawnRing(this.player.x, this.player.y, 58, def.vfxColor || '#fde047');
      }
      audioSys.play('heal');
      return true;
    }

    if (def.kind === 'heal') {
      this.player.mp -= mpCost;
      if (!this.devCheats.noCooldown) {
        this.player.skillCooldowns[skillId] = def.cooldown * cdMult;
      }
      this.vfx.spawnSkillCallout(this.player.x, this.player.y, def.name, calloutCol);
      if (skillId === 'fo_cure') {
        this.player.statuses = [];
        this.vfx.addText(this.player.x, this.player.y - 26, 'TỊNH HÓA!', '#4ade80', 15, true);
        this.vfx.spawnRing(this.player.x, this.player.y, 65, '#5eead4');
      } else if (skillId === 'fo_revive') {
        for (const p of this.player.pets) {
          p.hp = p.maxHp;
        }
        this.vfx.addText(this.player.x, this.player.y - 26, 'HỒI SINH PET!', '#fef08a', 15, true);
        this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 65, '#fef08a', 0.65);
      } else {
        const clrHealMult = 1 + (this.player.skills.eu_clr_passive || 0) * 0.06;
        const healAmt = Math.round(
          ((def.flatPower || 150) * (1 + (rank - 1) * 0.45) + stats.maxHp * ((def.powerPct || 25) / 100)) *
            clrHealMult
        );
        this.player.hp = Math.min(stats.maxHp, this.player.hp + healAmt);
        this.vfx.addText(this.player.x, this.player.y - 26, `+${healAmt} HP`, '#4ade80', 16, true);
        if (skillId === 'fo_taiji_60') {
          const mpGain = Math.round(stats.maxMp * 0.55);
          this.player.mp = Math.min(stats.maxMp, this.player.mp + mpGain);
          this.player.statuses = [];
          this.vfx.addText(this.player.x, this.player.y - 44, `+${mpGain} MP • TỊNH HÓA!`, '#38bdf8', 14, true);
          this.vfx.spawnSignature('heal_lotus', this.player.x, this.player.y, this.player.x, this.player.y, 92, '#4ade80', 0.82);
          this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 82, '#86efac', 0.72);
        } else if (skillId === 'eu_clr_aegis_60') {
          this.player.statuses = [];
          this.vfx.addText(this.player.x, this.player.y - 44, 'THÁNH THUẪN -40% DMG!', '#fef08a', 14, true);
          this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 95, '#fef08a', 0.78);
          this.vfx.spawnSignature('holy_nova', this.player.x, this.player.y, this.player.x, this.player.y, 115, '#fde047', 0.65);
        } else if (skillId === 'eu_clr_heal') {
          this.vfx.spawnSignature('holy_beam', this.player.x, this.player.y, this.player.x, this.player.y, 70, '#fef08a', 0.65);
        } else {
          this.vfx.spawnSignature('heal_lotus', this.player.x, this.player.y, this.player.x, this.player.y, 62, '#4ade80', 0.72);
        }
        this.vfx.spawnBurst(this.player.x, this.player.y, '#86efac', 12, 95);
        if (def.buffEffects) {
          const regenVal = Math.round((def.buffEffects.hpRegenPerSec || 25) * (1 + (rank - 1) * 0.35) * clrHealMult);
          const existIdx = this.player.buffs.findIndex((b) => b.skillId === skillId);
          const hotBuff = {
            skillId,
            name: def.name,
            icon: def.icon,
            duration: def.duration || 10,
            maxDuration: def.duration || 10,
            effects: { ...def.buffEffects, hpRegenPerSec: regenVal },
          };
          if (existIdx >= 0) this.player.buffs[existIdx] = hotBuff;
          else this.player.buffs.push(hotBuff);
        }
      }
      audioSys.play('heal');
      return true;
    }

    if (def.kind === 'dash') {
      this.player.mp -= mpCost;
      if (!this.devCheats.noCooldown) {
        this.player.skillCooldowns[skillId] = def.cooldown * cdMult;
      }
      this.vfx.spawnSkillCallout(this.player.x, this.player.y, def.name, calloutCol);
      const oldX = this.player.x;
      const oldY = this.player.y;
      // Step-check Dash / Teleport so hero NEVER blinks through a solid city wall or inside a shop!
      const steps = 12;
      let curX = oldX;
      let curY = oldY;
      const stepDx = (Math.cos(this.player.facing) * def.range) / steps;
      const stepDy = (Math.sin(this.player.facing) * def.range) / steps;
      for (let s = 0; s < steps; s++) {
        const tx = curX + stepDx;
        const ty = curY + stepDy;
        if (this.instance.type === 'world') {
          const res = resolveSlidingCollision(this.player.currentMapId, curX, curY, tx, ty, 15, false);
          curX = res.x;
          curY = res.y;
          if (res.collided) break;
        } else {
          curX = tx;
          curY = ty;
        }
      }
      this.player.x = curX;
      this.player.y = curY;
      this.vfx.spawnDashAfterimages(oldX, oldY, this.player.x, this.player.y);
      this.vfx.spawnBurst(this.player.x, this.player.y, skillId === 'eu_wiz_teleport' ? '#60a5fa' : '#e879f9', 16, 155);
      audioSys.play('lightning');
      return true;
    }

    // Offensive / Debuff skills require target
    let target =
      (preferredTargetId ? this.activeMonsters.find((m) => m.id === preferredTargetId && !m.dead) || null : null) ||
      this.getSelectedTarget();
    if (!target) {
      const near = this.grid.queryRadius(this.player.x, this.player.y, Math.max(360, def.range + 80));
      let bestD = Infinity;
      for (const m of near) {
        if (m.dead) continue;
        const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
        if (d < bestD) {
          bestD = d;
          target = m;
        }
      }
      if (!target) return false;
      this.targetId = target.id;
    }

    const dist = Math.hypot(target.x - this.player.x, target.y - this.player.y);
    if (dist > def.range + target.radius + 75) {
      this.path = [{ x: target.x, y: target.y }];
      return false;
    }

    this.player.mp -= mpCost;
    if (!this.devCheats.noCooldown) {
      this.player.skillCooldowns[skillId] = (def.cooldown * cdMult) / stats.attackSpeed;
      if (def.kind === 'attack' || def.kind === 'aoe' || def.kind === 'nuke') {
        const animLock = Math.max(0.75, ((def.hits || 1) * 0.16 + 0.65) / Math.max(0.8, stats.attackSpeed));
        this.globalSkillCd = animLock;
        this.basicAtkCd = Math.max(this.basicAtkCd, animLock * 0.8);
      }
    }
    this.playerAttackAnim = 1.0;
    this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    this.vfx.spawnSkillCallout(this.player.x, this.player.y, def.name, calloutCol);

    // Cleric Offering HP Sacrifice Mechanic (70% current HP -> massive bonus Holy damage!)
    let sacrificeBonusDmg = 0;
    if (def.sacrificeHpPct && def.sacrificeHpPct > 0) {
      const sacrificed = Math.max(0, Math.floor(this.player.hp * (def.sacrificeHpPct / 100)));
      if (sacrificed > 0) {
        this.player.hp = Math.max(1, this.player.hp - sacrificed);
        sacrificeBonusDmg = Math.round(sacrificed * 3.8);
        this.vfx.addText(this.player.x, this.player.y - 34, `HIẾN TẾ -${sacrificed} HP!`, '#fde047', 15, true);
      }
    }

    // Helper for AoE/single hit application at impact coordinates (schedules multi-hits 0.16s apart!)
    const dealAoEAt = (ix: number, iy: number, rad: number, primary: MonsterEntity) => {
      const victims = this.grid.queryRadius(ix, iy, rad).filter((m) => !m.dead);
      if (!primary.dead && !victims.includes(primary)) victims.push(primary);
      for (const v of victims) {
        const hits = def.hits || 1;
        for (let h = 0; h < hits; h++) {
          const res = calculateSkillDamage(stats, this.player, v, def, rank);
          const basePerHit = Math.max(1, Math.round(res.damage / (hits > 1 ? hits * 0.65 : 1)));
          const dmgPerHit = h === 0 ? basePerHit + sacrificeBonusDmg : basePerHit;
          if (h === 0) {
            this.applyDamageToMonster(v, dmgPerHit, res.isCrit, def);
            if (v.dead) break;
          } else {
            this.pendingHits.push({
              delay: h * 0.16,
              targetId: v.id,
              skill: def,
              damage: dmgPerHit,
              isCrit: res.isCrit,
              hitIdx: h,
            });
          }
        }
      }
    };

    // Debuff-only skill (single or AoE hex like fo_soulhex_90)
    if (def.kind === 'debuff' && def.statusEffect) {
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 44, calloutCol, 0.48);
      if (skillId === 'fo_soulhex_90') {
        const rad = def.aoeRadius || 240;
        const victims = this.grid
          .queryRadius(target.x, target.y, rad)
          .filter((m) => !m.dead)
          .slice(0, 6);
        if (!target.dead && !victims.includes(target)) victims.unshift(target);
        for (const v of victims) {
          v.statuses.push(
            { type: 'weaken_atk', duration: def.statusEffect.duration, maxDuration: def.statusEffect.duration, power: def.statusEffect.power },
            { type: 'weaken_def', duration: def.statusEffect.duration, maxDuration: def.statusEffect.duration, power: def.statusEffect.power }
          );
          this.vfx.addText(v.x, v.y - 24, 'PHÁ HỒN -35% CÔNG/THỦ', '#bef264', 12, true);
        }
        this.vfx.spawnSignature('impact_explosion', target.x, target.y, target.x, target.y, rad * 0.9, '#a3e635', 0.72);
        this.vfx.spawnRing(target.x, target.y, rad * 0.85, '#84cc16');
        audioSys.play('debuff');
        return true;
      }
      if (def.statusEffect.type === 'weaken_hp') {
        const cut = Math.round(target.hp * (target.isUnique ? 0.05 : def.statusEffect.power));
        this.applyDamageToMonster(target, cut, false, def);
      }
      target.statuses.push({
        type: def.statusEffect.type,
        duration: def.statusEffect.duration,
        maxDuration: def.statusEffect.duration,
        power: def.statusEffect.power,
      });
      this.vfx.spawnRing(target.x, target.y, 68, def.vfxColor || '#a3e635');
      this.vfx.addText(target.x, target.y - 26, def.name, def.vfxColor || '#bef264', 13, true);
      audioSys.play('debuff');
      return true;
    }

    // ==================== RANGED SPELL & PROJECTILE SKILLS (0.15s CAST STANCE + FLYING PROJECTILE + IMPACT + GROUND DECAL) ====================
    const startX = this.player.x + Math.cos(this.player.facing) * 18;
    const startY = this.player.y - 6 + Math.sin(this.player.facing) * 14;
    const tx = target.x;
    const ty = target.y;
    const lockedTarget = target;

    // 1. FIRE RANGED SPELLS (Lv 1 Fireball, Lv 15 Fire Dragon, Lv 30 Meteor Shower, EU Wizard Fire Bolt & Salamander Blow)
    if (skillId === 'fi_fireball' || skillId === 'eu_wiz_firebolt') {
      this.castStanceTimer = 0.14;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 48, '#ff6a1a', 0.45);
      audioSys.play('fire');
      this.vfx.spawnFlyingProjectile({
        style: 'fireball',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 580,
        radius: 26,
        color: '#ff6a1a',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 115, '#ff6a1a', 0.62);
          this.vfx.spawnGroundDecal('scorch_fire', ix, iy, 68, '#ff5500', 1.2);
          this.vfx.spawnBurst(ix, iy, '#ff7722', 20, 195, 'flame');
          this.vfx.triggerShake(6, 0.16);
          audioSys.play('fire_nuke');
          dealAoEAt(ix, iy, def.aoeRadius || 105, lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'fi_dragon' || skillId === 'fi_phoenix_60') {
      const isPhoenix = skillId === 'fi_phoenix_60';
      this.castStanceTimer = 0.16;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, isPhoenix ? 68 : 56, '#ff5500', 0.58);
      audioSys.play('fire');
      this.vfx.spawnFlyingProjectile({
        style: 'fire_dragon',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: isPhoenix ? 580 : 540,
        radius: isPhoenix ? 46 : 36,
        color: '#ff5500',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, isPhoenix ? 235 : 180, '#ff5500', 0.9);
          this.vfx.spawnGroundDecal('scorch_fire', ix, iy, isPhoenix ? 150 : 115, '#ff4400', 1.6);
          this.vfx.spawnBurst(ix, iy, '#ff6a1a', isPhoenix ? 34 : 26, isPhoenix ? 265 : 235, 'flame');
          this.vfx.triggerShake(isPhoenix ? 11 : 9, 0.26);
          audioSys.play('fire_nuke');
          dealAoEAt(ix, iy, def.aoeRadius || (isPhoenix ? 240 : 170), lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'fi_nuke' || skillId === 'eu_wiz_meteor' || skillId === 'fi_inferno_90' || skillId === 'eu_wiz_cataclysm_90') {
      const isUlt90 = skillId === 'fi_inferno_90' || skillId === 'eu_wiz_cataclysm_90';
      this.castStanceTimer = 0.18;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, isUlt90 ? 78 : 62, '#ff5500', 0.65);
      this.vfx.spawnMeteorShower(this.player.x, this.player.y, tx, ty, def.aoeRadius || (isUlt90 ? 320 : 230));
      if (isUlt90) {
        this.vfx.spawnGroundDecal('earth_crack', tx, ty, (def.aoeRadius || 320) * 0.72, '#ff5500', 1.8);
        this.vfx.triggerShake(13, 0.34);
      }
      audioSys.play('fire_nuke');
      dealAoEAt(tx, ty, def.aoeRadius || (isUlt90 ? 320 : 230), lockedTarget);
      return true;
    }

    // 2. LIGHTNING RANGED SPELLS (Lv 1 Lightning Bolt, Lv 15 Piercing Serpent, Lv 30 Chain Lightning, EU Charged Wind)
    if (skillId === 'lt_bolt' || skillId === 'eu_wiz_chargedwind') {
      this.castStanceTimer = 0.14;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 48, '#c084fc', 0.45);
      audioSys.play('lightning');
      this.vfx.spawnFlyingProjectile({
        style: 'lightning_bolt',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 680,
        radius: 24,
        color: '#d8b4fe',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 105, '#c084fc', 0.58);
          this.vfx.spawnGroundDecal('electric_ring', ix, iy, 62, '#c084fc', 1.05);
          this.vfx.spawnBurst(ix, iy, '#f0abfc', 18, 190, 'spark');
          this.vfx.triggerShake(5, 0.15);
          dealAoEAt(ix, iy, def.aoeRadius || 95, lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'lt_pierce') {
      this.castStanceTimer = 0.15;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 56, '#e879f9', 0.55);
      audioSys.play('lightning');
      const ang = Math.atan2(ty - startY, tx - startX);
      const endX = startX + Math.cos(ang) * Math.max(260, Math.hypot(tx - startX, ty - startY) + 90);
      const endY = startY + Math.sin(ang) * Math.max(260, Math.hypot(tx - startX, ty - startY) + 90);
      this.vfx.spawnFlyingProjectile({
        style: 'lightning_serpent',
        x: startX,
        y: startY,
        tx: endX,
        ty: endY,
        speed: 640,
        radius: 30,
        color: '#e879f9',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 145, '#e879f9', 0.7);
          this.vfx.spawnGroundDecal('electric_ring', ix, iy, 88, '#e879f9', 1.25);
          this.vfx.spawnBurst(ix, iy, '#f5d0fe', 22, 210, 'spark');
          this.vfx.triggerShake(7, 0.2);
          dealAoEAt(tx, ty, def.aoeRadius || 135, lockedTarget);
        },
      });
      return true;
    }

    if (def.chainCount && def.chainCount > 1) {
      this.castStanceTimer = 0.15;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, def.reqMasteryLevel >= 60 ? 74 : 62, '#c084fc', 0.6);
      const victims = this.grid
        .queryRadius(tx, ty, def.aoeRadius || 250)
        .filter((m) => !m.dead)
        .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))
        .slice(0, def.chainCount);
      if (!lockedTarget.dead && !victims.includes(lockedTarget)) victims.unshift(lockedTarget);
      const pts = victims.map((v) => ({ x: v.x, y: v.y }));
      this.vfx.spawnChainLightning(pts);
      if (def.reqMasteryLevel >= 60) {
        this.vfx.spawnGroundDecal('electric_ring', tx, ty, (def.aoeRadius || 310) * 0.45, '#e879f9', 1.25);
        this.vfx.triggerShake(9, 0.24);
      }
      if (skillId === 'lt_thundergod_90') {
        const idx = this.player.buffs.findIndex((b) => b.skillId === 'lt_thundergod_90');
        const speedBuff = {
          skillId: 'lt_thundergod_90',
          name: 'Xung Lôi Thần Tốc',
          icon: '🌩️',
          duration: 12,
          maxDuration: 12,
          effects: { speedPct: 25 },
        };
        if (idx >= 0) this.player.buffs[idx] = speedBuff;
        else this.player.buffs.push(speedBuff);
      }
      audioSys.play('lightning');
      const hits = def.hits || 1;
      for (const v of victims) {
        for (let h = 0; h < hits; h++) {
          const res = calculateSkillDamage(stats, this.player, v, def, rank);
          const dmgPerHit = Math.max(1, Math.round(res.damage / (hits > 1 ? hits * 0.65 : 1)));
          if (h === 0) {
            this.applyDamageToMonster(v, dmgPerHit, res.isCrit, def);
            if (v.dead) break;
          } else {
            this.pendingHits.push({ delay: h * 0.16, targetId: v.id, skill: def, damage: dmgPerHit, isCrit: res.isCrit, hitIdx: h });
          }
        }
      }
      return true;
    }

    // 3. COLD RANGED SPELLS (Lv 1 Ice Bolt, Lv 15 Snow Storm Orb, Lv 30 Blizzard, EU Wizard Ice Bolt)
    if (skillId === 'co_icebolt' || skillId === 'eu_wiz_icebolt') {
      this.castStanceTimer = 0.14;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 48, '#42c8f5', 0.45);
      audioSys.play('cold');
      this.vfx.spawnFlyingProjectile({
        style: 'ice_bolt',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 620,
        radius: 22,
        color: '#42c8f5',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 105, '#42c8f5', 0.6);
          this.vfx.spawnGroundDecal('frost_patch', ix, iy, 62, '#7dd3fc', 1.25);
          this.vfx.spawnBurst(ix, iy, '#bae6fd', 20, 185, 'shard');
          audioSys.play('ice_shatter');
          dealAoEAt(ix, iy, def.aoeRadius || 95, lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'co_iceorb' || skillId === 'co_iceage_60') {
      const isIceAge = skillId === 'co_iceage_60';
      this.castStanceTimer = 0.16;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, isIceAge ? 68 : 56, '#7dd3fc', 0.58);
      audioSys.play('cold');
      this.vfx.spawnFlyingProjectile({
        style: 'ice_orb',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: isIceAge ? 580 : 540,
        radius: isIceAge ? 44 : 34,
        color: '#7dd3fc',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, isIceAge ? 225 : 165, '#7dd3fc', 0.9);
          this.vfx.spawnGroundDecal('frost_patch', ix, iy, isIceAge ? 150 : 105, '#bae6fd', 1.7);
          this.vfx.spawnBurst(ix, iy, '#e0f7ff', isIceAge ? 34 : 26, isIceAge ? 240 : 210, 'shard');
          this.vfx.triggerShake(isIceAge ? 8 : 6, 0.22);
          audioSys.play('ice_shatter');
          dealAoEAt(ix, iy, def.aoeRadius || (isIceAge ? 255 : 155), lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'co_nuke_storm' || skillId === 'eu_wiz_blizzard' || skillId === 'co_abszero_90') {
      const isAbsZero = skillId === 'co_abszero_90';
      this.castStanceTimer = 0.18;
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, isAbsZero ? 76 : 62, '#42c8f5', 0.65);
      this.vfx.spawnSnowStorm(tx, ty, def.aoeRadius || (isAbsZero ? 315 : 235));
      if (isAbsZero) {
        this.vfx.spawnGroundDecal('frost_patch', tx, ty, 190, '#7dd3fc', 1.9);
        const idx = this.player.buffs.findIndex((b) => b.skillId === 'co_abszero_90');
        const frostBuff = {
          skillId: 'co_abszero_90',
          name: 'Hộ Thuẫn Tuyệt Đối Linh Độ',
          icon: '❄️',
          duration: 15,
          maxDuration: 15,
          effects: { phyDefAdd: 180, magDefAdd: 140 },
        };
        if (idx >= 0) this.player.buffs[idx] = frostBuff;
        else this.player.buffs.push(frostBuff);
      }
      audioSys.play('cold');
      dealAoEAt(tx, ty, def.aoeRadius || (isAbsZero ? 315 : 235), lockedTarget);
      return true;
    }

    // 4. WEAPON PROJECTILES (Phi Kiếm, Long Hồn Phá, Cung Tiễn, Độc Nguyền)
    if (skillId === 'bi_flysword') {
      audioSys.play('slash');
      this.vfx.spawnFlyingProjectile({
        style: 'fly_sword',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 650,
        radius: 20,
        color: '#7dd3fc',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 85, '#7dd3fc', 0.45);
          this.vfx.spawnBurst(ix, iy, '#bae6fd', 14, 165);
          if (!lockedTarget.dead) {
            const res = calculateSkillDamage(stats, this.player, lockedTarget, def, rank);
            this.applyDamageToMonster(lockedTarget, res.damage, res.isCrit, def);
          }
        },
      });
      return true;
    }

    if (skillId === 'hk_dragonwave') {
      audioSys.play('spear');
      this.vfx.spawnFlyingProjectile({
        style: 'dragon_wave',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 580,
        radius: 32,
        color: '#38bdf8',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 145, '#38bdf8', 0.65);
          this.vfx.spawnBurst(ix, iy, '#60a5fa', 20, 195);
          dealAoEAt(ix, iy, def.aoeRadius || 135, lockedTarget);
        },
      });
      return true;
    }

    if (skillId === 'pa_fan_aoe' || skillId === 'pa_rain_60' || skillId === 'eu_rog_poisonstorm_60') {
      const isRain = skillId === 'pa_rain_60';
      const isPoison = skillId === 'eu_rog_poisonstorm_60';
      const halfSpread = isRain ? 4 : 3;
      const projCol = isPoison ? '#4ade80' : '#86efac';
      const baseA = Math.atan2(ty - startY, tx - startX);
      for (let aIdx = -halfSpread; aIdx <= halfSpread; aIdx++) {
        const ang = baseA + aIdx * 0.12;
        const ax = startX + Math.cos(ang) * (isRain ? 410 : 340);
        const ay = startY + Math.sin(ang) * (isRain ? 410 : 340);
        this.vfx.spawnFlyingProjectile({
          style: 'arrow',
          x: startX,
          y: startY,
          tx: ax,
          ty: ay,
          speed: isRain ? 760 : 700,
          radius: isRain ? 15 : 12,
          color: projCol,
          onImpact: aIdx === 0 ? () => {
            this.vfx.spawnSignature('impact_explosion', tx, ty, tx, ty, isRain ? 195 : 150, projCol, 0.65);
            this.vfx.spawnBurst(tx, ty, projCol, isRain ? 26 : 18, 195);
            dealAoEAt(tx, ty, def.aoeRadius || 175, lockedTarget);
          } : undefined,
        });
      }
      audioSys.play('bow');
      return true;
    }

    if (skillId === 'pa_combo' || skillId === 'eu_rog_crossbow') {
      audioSys.play('bow');
      for (let k = 0; k < 3; k++) {
        this.vfx.spawnFlyingProjectile({
          style: 'arrow',
          x: startX + (k - 1) * 9,
          y: startY + (k - 1) * 9,
          tx: tx + (k - 1) * 10,
          ty: ty + (k - 1) * 10,
          speed: 720 - k * 45,
          radius: 12,
          color: '#86efac',
          onImpact: () => {
            if (!lockedTarget.dead) {
              const res = calculateSkillDamage(stats, this.player, lockedTarget, def, rank);
              this.applyDamageToMonster(lockedTarget, Math.round(res.damage * 0.55), res.isCrit, def);
            }
          },
        });
      }
      return true;
    }

    if (skillId === 'pa_knockback' || skillId === 'eu_rog_longshot' || skillId === 'pa_houyi_90') {
      const isHouYi = skillId === 'pa_houyi_90';
      audioSys.play(skillId === 'eu_rog_longshot' ? 'bow' : 'lightning');
      this.vfx.spawnFlyingProjectile({
        style: 'thunder_arrow',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: isHouYi ? 780 : 700,
        radius: isHouYi ? 26 : 18,
        color: '#fde047',
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, isHouYi ? 210 : 110, '#fde047', isHouYi ? 0.78 : 0.55);
          this.vfx.spawnGroundDecal('electric_ring', ix, iy, isHouYi ? 110 : 55, '#fde047', 1.15);
          if (isHouYi) {
            this.vfx.spawnSignature('stab_beam', startX, startY, ix, iy, 380, '#fde047', 0.55);
            this.vfx.triggerShake(9, 0.22);
            dealAoEAt(ix, iy, def.aoeRadius || 230, lockedTarget);
          } else if (!lockedTarget.dead) {
            const res = calculateSkillDamage(stats, this.player, lockedTarget, def, rank);
            this.applyDamageToMonster(lockedTarget, res.damage, res.isCrit, def);
          }
        },
      });
      return true;
    }

    // European Warlock Ranged Orbs (Blaze & Vampire Touch)
    if (skillId === 'eu_wlk_blaze' || skillId === 'eu_wlk_vampire') {
      this.castStanceTimer = 0.14;
      const orbCol = skillId === 'eu_wlk_vampire' ? '#e11d48' : '#c084fc';
      this.vfx.spawnGroundDecal('cast_seal', this.player.x, this.player.y + 10, 44, orbCol, 0.45);
      audioSys.play('debuff');
      this.vfx.spawnFlyingProjectile({
        style: 'warlock_orb',
        x: startX,
        y: startY,
        tx,
        ty,
        speed: 620,
        radius: 22,
        color: orbCol,
        onImpact: (ix, iy) => {
          this.vfx.spawnSignature('impact_explosion', ix, iy, ix, iy, 105, orbCol, 0.58);
          this.vfx.spawnBurst(ix, iy, orbCol, 18, 175, skillId === 'eu_wlk_blaze' ? 'flame' : 'spark');
          if (!lockedTarget.dead) {
            const res = calculateSkillDamage(stats, this.player, lockedTarget, def, rank);
            this.applyDamageToMonster(lockedTarget, res.damage, res.isCrit, def);
          }
        },
      });
      return true;
    }

    // 5. MELEE & SIGNATURE AoE SKILLS (Liên Hoa Trảm, Hắc Sát Cuồng Phong, Salamander Blow, Earth Quake, Holy Nova, Bard, Warlock + Lv60/Lv90)
    if (def.kind === 'aoe' || def.kind === 'nuke') {
      const centerX =
        skillId === 'eu_wiz_earthquake' || skillId === 'eu_war_quake_60'
          ? this.player.x
          : def.range > 150
          ? tx
          : this.player.x;
      const centerY =
        skillId === 'eu_wiz_earthquake' || skillId === 'eu_war_quake_60'
          ? this.player.y
          : def.range > 150
          ? ty
          : this.player.y;
      const rad = def.aoeRadius || 160;

      if (skillId === 'bi_lotus_aoe' || skillId === 'bi_sixvein_60') {
        const isSix = skillId === 'bi_sixvein_60';
        this.vfx.spawnSignature('lotus_bloom', this.player.x, this.player.y, this.player.x, this.player.y, rad * (isSix ? 1.25 : 1.15), isSix ? '#38bdf8' : '#7dd3fc', isSix ? 0.88 : 0.78);
        if (isSix) this.vfx.triggerShake(7, 0.2);
        audioSys.play('slash');
      } else if (skillId === 'hk_whirlwind' || skillId === 'hk_blackdragon_90') {
        const isBlackDragon = skillId === 'hk_blackdragon_90';
        this.vfx.spawnSignature('dark_cyclone', centerX, centerY, centerX, centerY, rad * (isBlackDragon ? 1.25 : 1.15), '#ef4444', isBlackDragon ? 0.92 : 0.75);
        if (isBlackDragon) {
          this.vfx.spawnSignature('impact_explosion', centerX, centerY, centerX, centerY, rad * 0.95, '#f87171', 0.78);
          this.vfx.triggerShake(10, 0.26);
          const idx = this.player.buffs.findIndex((b) => b.skillId === 'hk_blackdragon_90');
          const shieldBuff = {
            skillId: 'hk_blackdragon_90',
            name: 'Hắc Long Hộ Giáp',
            icon: '🐉',
            duration: 12,
            maxDuration: 12,
            effects: { magDmgReducePct: 28, magDefAdd: 180 },
          };
          if (idx >= 0) this.player.buffs[idx] = shieldBuff;
          else this.player.buffs.push(shieldBuff);
        }
        audioSys.play('spear');
      } else if (skillId === 'hk_overlord_60') {
        this.vfx.spawnSignature('spear_thrust', this.player.x, this.player.y, tx, ty, 200, '#f87171', 0.65);
        this.vfx.spawnSignature('impact_explosion', centerX, centerY, centerX, centerY, rad * 0.9, '#ef4444', 0.68);
        this.vfx.triggerShake(7, 0.2);
        audioSys.play('spear');
      } else if (skillId === 'hk_sweep') {
        this.vfx.spawnSignature('glaive_fan', this.player.x, this.player.y, tx, ty, rad * 1.1, '#fb7185', 0.55);
        audioSys.play('spear');
      } else if (skillId === 'pa_pierce') {
        this.vfx.spawnSignature('stab_beam', this.player.x, this.player.y, tx, ty, 320, '#86efac', 0.5);
        audioSys.play('bow');
      } else if (skillId === 'eu_wiz_salamander') {
        this.castStanceTimer = 0.16;
        this.vfx.spawnSignature('flame_cone', this.player.x, this.player.y, tx, ty, rad * 1.15, '#ff5500', 0.72);
        this.vfx.spawnGroundDecal('scorch_fire', centerX, centerY, rad * 0.55, '#ff5500', 1.3);
        this.vfx.spawnBurst(centerX, centerY, '#ff6a1a', 26, 210, 'flame');
        this.vfx.triggerShake(7, 0.2);
        audioSys.play('fire_nuke');
      } else if (skillId === 'eu_wiz_earthquake' || skillId === 'eu_war_quake_60') {
        this.castStanceTimer = 0.16;
        this.vfx.spawnSignature('earth_quake', this.player.x, this.player.y, this.player.x, this.player.y, rad, '#d97706', 0.85);
        this.vfx.spawnGroundDecal('earth_crack', this.player.x, this.player.y, rad * 0.88, '#d97706', 1.7);
        this.vfx.spawnBurst(this.player.x, this.player.y, '#fbbf24', 28, 235, 'dust');
        this.vfx.triggerShake(11, 0.3);
        audioSys.play('crit');
      } else if (skillId === 'eu_clr_trialcross' || skillId === 'eu_clr_offering' || skillId === 'eu_clr_judgment_90') {
        this.castStanceTimer = 0.16;
        const isUlt = skillId === 'eu_clr_offering' || skillId === 'eu_clr_judgment_90';
        this.vfx.spawnSignature('holy_nova', centerX, centerY, centerX, centerY, rad * (isUlt ? 1.18 : 0.85), '#fef08a', isUlt ? 0.96 : 0.65);
        if (skillId === 'eu_clr_judgment_90') {
          this.vfx.spawnSignature('holy_beam', centerX, centerY, centerX, centerY, 130, '#fde047', 0.85);
        }
        this.vfx.spawnBurst(centerX, centerY, '#fde047', isUlt ? 34 : 18, isUlt ? 245 : 165, 'spark');
        if (isUlt) this.vfx.triggerShake(11, 0.3);
        audioSys.play(isUlt ? 'fire_nuke' : 'heal');
      } else if (skillId === 'eu_brd_noise' || skillId === 'eu_brd_booming' || skillId === 'eu_brd_symphony_60') {
        const isSym = skillId === 'eu_brd_symphony_60';
        this.vfx.spawnSignature('music_wave', centerX, centerY, centerX, centerY, rad * (isSym ? 1.15 : 1.0), '#2dd4bf', isSym ? 0.88 : 0.72);
        this.vfx.spawnMusicNotes(centerX, centerY);
        if (isSym) this.vfx.triggerShake(7, 0.2);
        audioSys.play('heal');
      } else if (skillId === 'eu_wlk_dot' || skillId === 'eu_wlk_swarm' || skillId === 'eu_wlk_blooddevour_60' || skillId === 'eu_wlk_abyss_90') {
        const isAbyss = skillId === 'eu_wlk_abyss_90';
        const isBlood = skillId === 'eu_wlk_blooddevour_60';
        this.vfx.spawnSignature('impact_explosion', centerX, centerY, centerX, centerY, rad * (isAbyss ? 1.15 : 1.0), isBlood ? '#e11d48' : '#c084fc', isAbyss ? 0.95 : 0.78);
        if (isAbyss) {
          this.vfx.spawnSignature('dark_cyclone', centerX, centerY, centerX, centerY, rad * 1.05, '#9333ea', 0.9);
          this.vfx.triggerShake(10, 0.28);
          const extraVictims = this.grid.queryRadius(centerX, centerY, rad).filter((m) => !m.dead).slice(0, 8);
          for (const v of extraVictims) {
            v.statuses.push(
              { type: 'weaken_def', duration: 10, maxDuration: 10, power: 0.3 },
              { type: 'poison', duration: 8, maxDuration: 8, power: 110 }
            );
          }
        }
        this.vfx.spawnBurst(centerX, centerY, isBlood || skillId === 'eu_wlk_swarm' ? '#e11d48' : '#a855f7', isAbyss ? 32 : 24, isAbyss ? 225 : 185);
        audioSys.play('debuff');
      } else {
        this.vfx.spawnSlash(centerX, centerY, this.player.facing, this.player.activeImbue, rad * 1.05, true);
        audioSys.play('slash');
      }

      dealAoEAt(centerX, centerY, rad, lockedTarget);
      return true;
    }

    // 6. MELEE SINGLE-TARGET SIGNATURE SKILLS (sequential 0.16s multi-hit strikes!)
    if (skillId === 'eu_rog_shadowkill_90') {
      const oldX = this.player.x;
      const oldY = this.player.y;
      const destX = lockedTarget.x - Math.cos(this.player.facing) * 32;
      const destY = lockedTarget.y - Math.sin(this.player.facing) * 32;
      if (this.instance.type === 'world') {
        const res = resolveSlidingCollision(this.player.currentMapId, oldX, oldY, destX, destY, 15, false);
        this.player.x = res.x;
        this.player.y = res.y;
      } else {
        this.player.x = destX;
        this.player.y = destY;
      }
      this.vfx.spawnDashAfterimages(oldX, oldY, this.player.x, this.player.y);
      this.vfx.spawnSignature('impact_explosion', lockedTarget.x, lockedTarget.y, lockedTarget.x, lockedTarget.y, 125, '#a855f7', 0.65);
      this.vfx.triggerShake(8, 0.2);
    }
    const hits = def.hits || 1;
    let hadCrit = false;
    for (let h = 0; h < hits; h++) {
      const res = calculateSkillDamage(stats, this.player, lockedTarget, def, rank);
      if (res.isCrit) hadCrit = true;
      const dmgPerHit = Math.max(1, Math.round(res.damage / (hits > 1 ? hits * 0.62 : 1)));
      if (h === 0) {
        this.applyDamageToMonster(lockedTarget, dmgPerHit, res.isCrit, def);
        if (lockedTarget.dead) break;
      } else {
        this.pendingHits.push({
          delay: h * 0.16,
          targetId: lockedTarget.id,
          skill: def,
          damage: dmgPerHit,
          isCrit: res.isCrit,
          hitIdx: h,
        });
      }
    }

    if (skillId === 'bi_combo' || skillId === 'eu_rog_stab') {
      this.vfx.spawnComboSlashes(this.player.x, this.player.y, this.player.facing, this.player.activeImbue);
      audioSys.play(hadCrit ? 'crit' : 'slash');
    } else if (skillId === 'bi_knockdown' || skillId === 'eu_war_turnrising') {
      this.vfx.spawnSlash(this.player.x, this.player.y, this.player.facing, this.player.activeImbue, 108);
      this.vfx.spawnGroundDecal('earth_crack', tx, ty, 88, '#d99b43', 1.1);
      this.vfx.triggerShake(6, 0.16);
      audioSys.play('crit');
    } else if (skillId === 'bi_stab' || skillId === 'eu_rog_prick' || skillId === 'bi_dragonslayer_90') {
      const isDragon = skillId === 'bi_dragonslayer_90';
      this.vfx.spawnSignature('stab_beam', this.player.x, this.player.y, tx, ty, isDragon ? 205 : 150, isDragon ? '#0ea5e9' : '#ef4444', isDragon ? 0.65 : 0.48);
      if (isDragon) {
        this.vfx.spawnSignature('impact_explosion', tx, ty, tx, ty, 135, '#38bdf8', 0.62);
        this.vfx.triggerShake(9, 0.22);
      }
      this.vfx.addText(
        tx,
        ty - 42,
        isDragon ? 'THIÊN KIẾM TRẢM LONG!' : skillId === 'eu_rog_prick' ? 'ÁM SÁT XUYÊN TIM!' : 'XUYÊN TÂM!',
        isDragon ? '#7dd3fc' : '#fca5a5',
        17,
        true
      );
      audioSys.play('crit');
    } else if (skillId === 'bi_armorbreak') {
      this.vfx.spawnSlash(this.player.x, this.player.y, this.player.facing, this.player.activeImbue, 100);
      this.vfx.spawnSignature('armor_break', this.player.x, this.player.y, tx, ty, 52, '#fb923c', 0.6);
      audioSys.play('debuff');
    } else if (skillId === 'hk_soulspear') {
      this.vfx.spawnSignature('spear_thrust', this.player.x, this.player.y, tx, ty, 145, '#f87171', 0.5);
      audioSys.play(hadCrit ? 'crit' : 'spear');
    } else {
      this.vfx.spawnSlash(this.player.x, this.player.y, this.player.facing, this.player.activeImbue, 98);
      audioSys.play(hadCrit ? 'crit' : 'slash');
    }
    return true;
  }

  private applyDamageToMonster(m: MonsterEntity, damage: number, isCrit: boolean, skill: ReturnType<typeof getSkillDef> | null) {
    if (m.dead) return;
    this.inCombatTimer = 6.0;

    // Wake up sleeping monster (Warlock Slumber breaks upon taking damage!)
    if (m.statuses.some((s) => s.type === 'sleep')) {
      m.statuses = m.statuses.filter((s) => s.type !== 'sleep');
    }

    // Consume Rogue Stealth on first ambush strike (+60% bonus already applied in calculateSkillDamage!)
    const stealthIdx = this.player.buffs.findIndex((b) => b.effects.stealth);
    if (stealthIdx >= 0) {
      const bonusPct = this.player.buffs[stealthIdx].effects.stealthBonusPct;
      this.player.buffs.splice(stealthIdx, 1);
      if (bonusPct) {
        this.vfx.addText(m.x, m.y - m.radius - 28, `ÁM SÁT +${bonusPct}%!`, '#fbbf24', 16, true);
      }
    }

    const finalDmg = this.devCheats.oneHitKill ? Math.max(damage, Math.ceil(m.maxHp)) : Math.max(1, Math.round(damage));
    m.hp = Math.max(0, m.hp - finalDmg);
    m.hitFlash = 0.11;
    m.targetId = 'player';

    // Lifesteal skills (e.g. Warlock Vampire Touch: 35% of damage restored as HP!)
    if (skill?.lifestealPct && skill.lifestealPct > 0) {
      const steal = Math.max(1, Math.round(finalDmg * (skill.lifestealPct / 100)));
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + steal);
      this.vfx.addText(this.player.x, this.player.y - 26, `+${steal} HP (Hút Máu)`, '#4ade80', 13, true);
    }

    // Mild durability decay on weapon (Steady Stone cuts wear by 80%!)
    if (this.player.equipment.weapon && this.player.equipment.weapon.durability !== undefined) {
      const wearChance = (this.player.equipment.weapon.blueStats?.steady || 0) > 0 ? 0.016 : 0.08;
      if (Math.random() < wearChance) {
        this.player.equipment.weapon.durability = Math.max(1, this.player.equipment.weapon.durability - 1);
      }
    }

    if (this.devCheats.oneHitKill) {
      this.vfx.addText(m.x, m.y - m.radius, `${finalDmg} (ONE-HIT!)`, '#fbbf24', 18, true);
    } else if (isCrit) {
      this.vfx.addText(m.x, m.y - m.radius, `${finalDmg}! CHÍ MẠNG`, '#fbbf24', 18, true);
      this.vfx.triggerHitstop(0.032);
      this.vfx.triggerShake(4, 0.11);
    } else {
      this.vfx.addText(m.x, m.y - m.radius, `${finalDmg}`, '#ffffff', 14);
    }

    // Apply Skill Knockback & Status (blocked by solid town walls!)
    if (skill?.knockback && !m.isUnique && !m.isFortressTarget && !m.isChest) {
      const ang = Math.atan2(m.y - this.player.y, m.x - this.player.x);
      const kx = m.x + Math.cos(ang) * skill.knockback * 0.55;
      const ky = m.y + Math.sin(ang) * skill.knockback * 0.55;
      if (this.instance.type === 'world') {
        const res = resolveSlidingCollision(this.player.currentMapId, m.x, m.y, kx, ky, Math.min(24, m.radius * 0.75), !m.isCaravanThief);
        m.x = res.x;
        m.y = res.y;
      } else {
        m.x = kx;
        m.y = ky;
      }
    }
    if (skill?.statusEffect && Math.random() < skill.statusEffect.chance) {
      m.statuses.push({
        type: skill.statusEffect.type,
        duration: m.isUnique ? skill.statusEffect.duration * 0.5 : skill.statusEffect.duration,
        maxDuration: skill.statusEffect.duration,
        power: skill.statusEffect.power + this.player.level * 2,
      });
    }
    this.tryApplyImbueStatus(m);

    if (m.hp <= 0) {
      this.handleMonsterDeath(m);
    }
    if (m.id === this.targetId || m.dead) {
      this.emitHud();
    }
  }

  private tryApplyImbueStatus(m: MonsterEntity) {
    if (!this.player.activeImbue) return;
    // Vivid elemental hit sparks on every Imbued strike!
    if (this.player.activeImbue === 'fire') {
      this.vfx.spawnBurst(m.x, m.y, '#ff6a1a', 7, 130, 'flame');
      if (Math.random() < 0.35) {
        m.statuses.push({ type: 'burn', duration: 4.5, maxDuration: 4.5, power: 14 + this.player.level * 3 });
      }
    } else if (this.player.activeImbue === 'cold') {
      this.vfx.spawnBurst(m.x, m.y, '#7dd3fc', 7, 130, 'shard');
      if (Math.random() < 0.28) {
        m.statuses.push({ type: Math.random() < 0.4 ? 'freeze' : 'frostbite', duration: 3, maxDuration: 3, power: 40 });
      }
    } else if (this.player.activeImbue === 'lightning') {
      this.vfx.spawnBurst(m.x, m.y, '#e879f9', 7, 135, 'spark');
      if (Math.random() < 0.32) {
        m.statuses.push({ type: 'shock', duration: 4, maxDuration: 4, power: 20 });
      }
    } else if (this.player.activeImbue === 'poison') {
      this.vfx.spawnBurst(m.x, m.y, '#4ade80', 8, 130, 'spark');
      if (Math.random() < 0.5) {
        m.statuses.push({ type: 'poison', duration: 6, maxDuration: 6, power: 18 + this.player.level * 3.2 });
      }
    }
  }

  private handleMonsterDeath(m: MonsterEntity, killedByPlayer = true) {
    if (m.dead) return;
    m.dead = true;
    m.hp = 0;
    const tpl = getMonsterTemplate(m.templateId);
    m.respawnTimer = m.isUnique ? tpl?.respawnSeconds || 210 : 7 + Math.random() * 5;
    this.vfx.spawnBurst(m.x, m.y, m.color, m.isUnique ? 35 : 14, m.isUnique ? 240 : 140);

    this.player.totalKills += 1;

    // Zerk Orbs gain (+12 per mob, +60 Giant, +180 Unique) boosted by VIP Premium zerkRatePct
    if (!this.player.zerkActive) {
      let zerkRateBonus = 0;
      for (const vb of this.player.activeVipBuffs || []) {
        if (vb.effects.zerkRatePct) zerkRateBonus += vb.effects.zerkRatePct;
      }
      const baseZGain = m.isUnique ? 180 : m.grade === 'giant' || m.grade === 'giant_party' ? 60 : m.grade === 'party' ? 35 : 14;
      const zGain = Math.round(baseZGain * (1 + zerkRateBonus / 100));
      this.player.zerkPoints = Math.min(500, this.player.zerkPoints + zGain);
    }

    // C3: Level-gap reward decay (Exempt: Boss Unique & active Quest target mobs!)
    const isActiveQuestMob = QUEST_LIST.some((q) => {
      const prog = this.player.quests[q.id];
      if (!prog || prog.status !== 'active') return false;
      if ((q.objectiveType === 'kill' || q.objectiveType === 'kill_boss') && q.targetId === m.templateId) return true;
      if (
        q.objectiveType === 'kill_grade' &&
        (m.grade === q.targetGrade || (q.targetGrade === 'giant' && m.grade === 'giant_party'))
      ) {
        return true;
      }
      return false;
    });
    const isGapExempt = m.isUnique || isActiveQuestMob;
    const gapMult = isGapExempt ? 1.0 : getLevelGapRewardMult(this.player.level, m.level);

    // Offline Silk Source 1 (Unique Bosses: +50..500 Silk + 40% Magic Pop Card) & Source 2 (Giant/Party: scaled by gapMult)
    let silkGained = 0;
    if (m.isUnique) {
      const bossSilk = 50 + Math.round((m.level / 120) * 450);
      silkGained = bossSilk;
      this.player.silk += bossSilk;
      this.vfx.addText(m.x, m.y - m.radius - 24, `+${bossSilk} Silk 💎`, '#38bdf8', 18, true);
      this.addLog(`💎 Săn Boss Unique [${m.name}] thưởng nóng +${bossSilk} Silk (Lụa)!`, 'rare');
      if (Math.random() < 0.4) {
        addItemToInventory(this.player, createVipItem('magic_pop_card', 1), true);
        this.addLog(`🎴 Boss [${m.name}] rơi thêm 1 Thẻ Magic Pop!`, 'rare');
      }
    } else if ((m.grade === 'giant' || m.grade === 'party' || m.grade === 'giant_party') && gapMult > 0) {
      if (Math.random() < 0.45 * gapMult) {
        const mobSilk = Math.max(1, Math.round((2 + Math.floor(Math.random() * 14)) * gapMult));
        silkGained = mobSilk;
        this.player.silk += mobSilk;
        this.vfx.addText(m.x, m.y - m.radius - 16, `+${mobSilk} Silk 💎`, '#38bdf8', 14, true);
      }
    }

    // EXP Reward (Scaled by Difficulty & C3 Level-Gap Decay!)
    const gCfg = MONSTER_GRADE_CONFIG[m.grade];
    const diffCfg = this.getDifficultyConfig();
    const baseExp = tpl ? tpl.expReward : 45 * Math.pow(1.06, m.level);
    const expGained = gapMult <= 0 ? 0 : Math.round(baseExp * gCfg.expMult * diffCfg.expMult * gapMult);
    if (expGained > 0) {
      this.grantExp(expGained);
    }

    // Pet EXP (also scaled by gapMult)
    const atkPet = this.player.pets.find((p) => p.active && p.type === 'attack');
    if (atkPet) {
      if (gapMult > 0) {
        atkPet.exp += Math.round(baseExp * 0.4 * gapMult);
        const petNeed = atkPet.level * 500;
        if (atkPet.exp >= petNeed && atkPet.level < this.player.level) {
          atkPet.exp -= petNeed;
          atkPet.level += 1;
          atkPet.maxHp = Math.round(atkPet.maxHp * 1.12);
          atkPet.hp = atkPet.maxHp;
        }
      }
      atkPet.hunger = Math.max(0, atkPet.hunger - 0.6);
    }

    // Hunter medal reward for killing caravan thieves
    if (m.isCaravanThief && this.player.job === 'hunter') {
      this.player.hunterMedals += 1;
      awardJobExp(this.player, 120);
      this.addLog('Hạ Đạo Tặc AI: +1 Huy Chương Bảo Tiêu & +120 Job EXP!', 'loot');
    }

    // Unique Boss kill log & real spawn-timer sync (counts normal + DEV-summoned bosses killed by player!)
    if (m.isUnique && this.instance.type === 'world') {
      const respawnTimestamp = Date.now() + m.respawnTimer * 1000;
      this.bossRespawnAt.set(m.templateId, respawnTimestamp);
      // Sync any duplicate entity of the same boss template so Radar never stays stuck on green
      for (const other of this.worldMonsters) {
        if (other !== m && other.templateId === m.templateId) {
          other.dead = true;
          other.hp = 0;
          other.respawnTimer = m.respawnTimer;
        }
      }
      if (killedByPlayer) {
        const prev = this.player.uniqueKillLog[m.templateId] || { name: m.name, count: 0, lastTime: 0 };
        this.player.uniqueKillLog[m.templateId] = { name: m.name, count: prev.count + 1, lastTime: Date.now() };
        const respawnLabel = formatRespawnDuration(Math.round(m.respawnTimer));
        const msg = `🏆 [${this.player.name}] đã tiêu diệt Boss Unique [${m.name}] (Tổng hạ: ${prev.count + 1} lần • Hồi sinh sau ${respawnLabel})!`;
        this.showBanner(msg, '#4ade80');
        this.addLog(msg, 'boss');
        audioSys.play('levelup');
      }
      this.saveNow();
      this.emitHud(true);
    }

    // Spawn Ground Drops (scaled by Difficulty & C3 Level-Gap Decay!)
    const loot = gapMult <= 0 ? { gold: 0, items: [] } : rollMonsterDrops(m, diffCfg.dropMult, gapMult);
    const nowMs = Date.now();
    if (loot.gold > 0) {
      this.drops.push({
        id: `dr_g_${nowMs}_${Math.random()}`,
        x: m.x + (Math.random() - 0.5) * 32,
        y: m.y + (Math.random() - 0.5) * 32,
        gold: loot.gold,
        spawnTime: nowMs,
        despawnAt: nowMs + 60000,
      });
    }
    for (const item of loot.items) {
      this.drops.push({
        id: `dr_i_${item.uid}`,
        x: m.x + (Math.random() - 0.5) * 48,
        y: m.y + (Math.random() - 0.5) * 48,
        item,
        spawnTime: nowMs,
        despawnAt: nowMs + 90000,
      });
      if (item.rarity === 'sos' || item.rarity === 'som' || item.rarity === 'sun') {
        audioSys.play('rare_drop');
        this.addLog(`✨ CỰC PHẨM RƠI RA: [${item.name}]!`, 'rare');
      }
    }

    // Visual gray text + log clarity when rewards are reduced by level gap (C3)
    if (gapMult < 1) {
      const pct = Math.round(gapMult * 100);
      if (gapMult <= 0) {
        this.vfx.addText(m.x, m.y - m.radius - 18, '0 EXP/Vàng (0% — chênh ≥30 cấp)', '#9ca3af', 13, false);
        this.addLog(
          `[Chênh cấp] Hạ ${m.name} (Lv.${m.level}, chênh ${this.player.level - m.level} cấp) → 0% EXP/Vàng/Rơi đồ.`,
          'info'
        );
      } else {
        this.vfx.addText(m.x, m.y - m.radius - 18, `EXP +${expGained.toLocaleString()} (${pct}% — chênh cấp)`, '#9ca3af', 13, false);
        this.addLog(
          `[Chênh cấp] Hạ ${m.name} (Lv.${m.level}) → nhận ${pct}% thưởng (+${expGained.toLocaleString()} EXP, +${loot.gold.toLocaleString()} Vàng).`,
          'info'
        );
      }
    }

    this.lastKillReward = {
      mobName: m.name,
      mobLevel: m.level,
      playerLevel: this.player.level,
      gap: this.player.level - m.level,
      gapMult,
      exempt: isGapExempt,
      expGained,
      gold: loot.gold,
      itemCount: loot.items.length,
      silkGained,
    };

    // Update Quest Progress
    this.progressQuestsOnKill(m);

    if (this.targetId === m.id) this.targetId = null;
    if (this.autoAttackTargetId === m.id) this.autoAttackTargetId = null;
  }

  public grantExp(rawExp: number) {
    if (rawExp > 0 && this.player.level < 120) {
      let vipExpPct = 0;
      for (const vb of this.player.activeVipBuffs || []) {
        if (vb.effects.expPct) vipExpPct += vb.effects.expPct;
      }
      this.player.exp += Math.round(rawExp * (1 + vipExpPct / 100));
      while (this.player.exp >= this.player.expToNext && this.player.level < 120) {
        this.player.exp -= this.player.expToNext;
        this.player.level += 1;
        this.player.expToNext = expRequiredForLevel(this.player.level);
        this.player.str += 1;
        this.player.int += 1;
        this.player.statPoints += 3;
        const newSt = computePlayerStats(this.player);
        this.player.hp = newSt.maxHp;
        this.player.mp = newSt.maxMp;
        this.vfx.spawnBurst(this.player.x, this.player.y, '#fbbf24', 30, 200);
        this.vfx.addText(this.player.x, this.player.y - 40, `LÊN CẤP ${this.player.level}!`, '#fde047', 22, true);
        audioSys.play('levelup');
        this.addLog(
          `🎉 Chúc mừng lên Cấp ${this.player.level}! (+1 STR, +1 INT, +3 điểm tiềm năng, +${this.player.race === 'chinese' ? 3 : 2} điểm Mastery)`,
          'system'
        );
        this.saveNow();
      }
    }
  }

  // ==================== ALLIES (GRAB PET, ATTACK PET, HAWK, HUNTERS, GUILDMATES) ====================
  public syncPetAllies() {
    this.allies = this.allies.filter((a) => a.kind !== 'attack_pet' && a.kind !== 'grab_pet');
    const grab = this.player.pets.find((p) => p.active && p.type === 'grab');
    if (grab) {
      const def = getPetDef(grab.defId);
      this.allies.push({
        id: 'active_grab_pet',
        name: grab.name,
        kind: 'grab_pet',
        x: this.player.x - 32,
        y: this.player.y + 20,
        hp: 9999,
        maxHp: 9999,
        atk: 0,
        attackRange: 0,
        attackTimer: 0,
        color: def?.color || '#fbbf24',
        facing: 0,
        animTime: 0,
      });
    }
    const atk = this.player.pets.find((p) => p.active && p.type === 'attack');
    if (atk) {
      const def = getPetDef(atk.defId);
      this.allies.push({
        id: 'active_attack_pet',
        name: `${atk.name} (Lv.${atk.level})`,
        kind: 'attack_pet',
        x: this.player.x + 34,
        y: this.player.y + 20,
        hp: atk.hp,
        maxHp: atk.maxHp,
        atk: Math.round((def?.baseAtk || 45) * (1 + atk.level * 0.14)),
        attackRange: 95,
        attackTimer: 0,
        color: def?.color || '#f97316',
        facing: 0,
        animTime: 0,
      });
    }
  }

  private updateAllies(dt: number) {
    for (const a of this.allies) {
      a.animTime += dt;
      if (a.attackTimer > 0) a.attackTimer = Math.max(0, a.attackTimer - dt);

      if (a.kind === 'grab_pet') {
        const activeGrab = this.player.pets.find((p) => p.active && p.type === 'grab');
        const isVipGrab = !!activeGrab?.defId.startsWith('grab_vip_');
        // Grab Pet actively runs to pick up loot (VIP Grab Pet = 2x speed & wider radius!)
        let targetIdx = -1;
        let bestD = isVipGrab ? 460 : 320;
        const grabSpeed = isVipGrab ? 640 : 320;
        for (let i = 0; i < this.drops.length; i++) {
          const d = Math.hypot(this.drops[i].x - this.player.x, this.drops[i].y - this.player.y);
          if (d < bestD && (!this.autoBot.enabled || matchesLootFilter(this.drops[i], this.autoBot.lootFilter))) {
            bestD = d;
            targetIdx = i;
          }
        }
        if (targetIdx >= 0) {
          const dr = this.drops[targetIdx];
          const d = Math.hypot(dr.x - a.x, dr.y - a.y);
          if (d < 24) {
            this.pickupDrop(targetIdx, true);
          } else {
            a.x += ((dr.x - a.x) / d) * grabSpeed * dt;
            a.y += ((dr.y - a.y) / d) * grabSpeed * dt;
          }
          continue;
        }
      }

      // Combat allies attack nearby enemies
      if (a.kind !== 'grab_pet') {
        const enemies = this.grid.queryRadius(this.player.x, this.player.y, 380).filter((m) => !m.dead);
        const enemy = enemies[0];
        if (enemy) {
          const d = Math.hypot(enemy.x - a.x, enemy.y - a.y);
          if (d > a.attackRange + enemy.radius) {
            a.x += ((enemy.x - a.x) / d) * 215 * dt;
            a.y += ((enemy.y - a.y) / d) * 215 * dt;
          } else if (a.attackTimer <= 0) {
            a.attackTimer = 1.1;
            const dmg = Math.max(5, Math.round(a.atk * (0.85 + Math.random() * 0.3)));
            enemy.hp = Math.max(0, enemy.hp - dmg);
            enemy.hitFlash = 0.08;
            this.vfx.addText(enemy.x, enemy.y - 16, `${dmg}`, '#86efac', 12);
            if (a.kind === 'hawk') {
              this.vfx.spawnFlyingProjectile({
                style: 'thunder_arrow',
                x: a.x,
                y: a.y,
                tx: enemy.x,
                ty: enemy.y,
                speed: 720,
                radius: 10,
                color: '#facc15',
              });
            }
            if (enemy.hp <= 0) this.handleMonsterDeath(enemy);
            if (enemy.id === this.targetId) this.emitHud();
          }
          continue;
        }
      }

      // Follow player smoothly
      const tx = this.player.x + (a.kind === 'grab_pet' ? -36 : 36);
      const ty = this.player.y + (a.kind === 'hawk' ? -24 : 26);
      const d = Math.hypot(tx - a.x, ty - a.y);
      if (d > 28) {
        a.x += ((tx - a.x) / d) * 260 * dt;
        a.y += ((ty - a.y) / d) * 260 * dt;
      }
    }
  }

  // ==================== JOB CARAVAN UPDATE ====================
  private updateCaravan(dt: number) {
    if (!this.caravan || this.caravan.completed || this.caravan.failed || this.instance.type !== 'world') return;
    const car = this.caravan;
    const destZone = getZoneById(car.destTownId);
    if (!destZone) return;
    const destCenter = getZoneCenter(destZone);

    // Caravan follows player (for Trader/Thief) or moves toward dest/portal when player is near (Hunter Escort)
    const sameMapAsDest = destZone.mapId === this.player.currentMapId;
    const nextPortal = !sameMapAsDest ? findPortalStepToward(this.player.currentMapId, destZone.mapId) : null;
    const guideTarget = sameMapAsDest ? destCenter : nextPortal ? { x: nextPortal.x, y: nextPortal.y } : destCenter;
    const targetX = car.role === 'hunter_escort' ? guideTarget.x : this.player.x;
    const targetY = car.role === 'hunter_escort' ? guideTarget.y : this.player.y;
    const distToPlayer = Math.hypot(this.player.x - car.x, this.player.y - car.y);
    const distToTarget = Math.hypot(targetX - car.x, targetY - car.y);

    if (car.role === 'hunter_escort') {
      if (distToPlayer < 420 && distToTarget > 30) {
        car.x += ((targetX - car.x) / distToTarget) * 145 * dt;
        car.y += ((targetY - car.y) / distToTarget) * 145 * dt;
      }
    } else if (distToTarget > 65) {
      car.x += ((targetX - car.x) / distToTarget) * 185 * dt;
      car.y += ((targetY - car.y) / distToTarget) * 185 * dt;
    }

    // Spawn Thief / Hunter ambush waves on the road outside town!
    const curZ = getZoneAt(car.x, car.y, this.player.currentMapId);
    if (!curZ.isTown && car.ambushesSpawned < car.totalAmbushes) {
      car.ambushTimer -= dt;
      if (car.ambushTimer <= 0) {
        car.ambushTimer = 11;
        car.ambushesSpawned += 1;
        const starCfg = TRADE_STAR_CONFIGS.find((s) => s.stars === car.stars) || TRADE_STAR_CONFIGS[0];
        const count = starCfg.thievesPerWave;
        const isThiefRole = car.role === 'thief_raid';
        this.showBanner(
          isThiefRole
            ? `⚠️ Đội Bảo Tiêu AI truy đuổi đợt ${car.ambushesSpawned}/${car.totalAmbushes}!`
            : `⚠️ Đạo Tặc AI phục kích đoàn hàng đợt ${car.ambushesSpawned}/${car.totalAmbushes}!`,
          '#ef4444'
        );
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count;
          const mob = createJobMob(
            isThiefRole ? 'Bảo Tiêu Truy Đuổi AI' : 'Đạo Tặc Phục Kích AI',
            Math.max(20, this.player.level - 2 + Math.floor(Math.random() * 3)),
            car.x + Math.cos(ang) * 210,
            car.y + Math.sin(ang) * 210,
            isThiefRole ? '#38bdf8' : '#dc2626',
            !isThiefRole
          );
          this.worldMonsters.push(mob);
        }
      }
    }

    // Check arrival at destination town (ONLY on destination town's Map!)
    const distDest = sameMapAsDest ? Math.hypot(destCenter.x - car.x, destCenter.y - car.y) : Infinity;
    if (distDest < 260) {
      car.completed = true;
      const starCfg = TRADE_STAR_CONFIGS.find((s) => s.stars === car.stars) || TRADE_STAR_CONFIGS[0];
      const payout = Math.round(car.goodsValue * starCfg.profitMult);
      this.player.gold += payout;
      const tradeSilk = car.stars >= 3 ? car.stars * 25 : 20;
      this.player.silk += tradeSilk;
      const leveled = awardJobExp(this.player, starCfg.jobExpBase);
      if (car.role === 'hunter_escort') {
        this.player.hunterMedals += car.stars * 5;
      }
      this.allies = this.allies.filter((a) => a.kind !== 'hunter_npc');
      this.progressTradeQuest();
      audioSys.play('levelup');
      this.showBanner(`💰 GIAO HÀNG THÀNH CÔNG! +${payout.toLocaleString()} Vàng, +${tradeSilk} Silk 💎 & +${starCfg.jobExpBase} Job EXP!`, '#fbbf24');
      this.addLog(
        `Hoàn thành chuyến hàng ${car.stars}★! Thu +${payout.toLocaleString()} Vàng & +${tradeSilk} Silk 💎${leveled ? ' — THĂNG HẠNG NGHỀ NGHIỆP!' : ''}`,
        'rare'
      );
      this.saveNow();
    }
  }

  // ==================== INSTANCE UPDATE (FGW / ARENA / FORTRESS) ====================
  private updateInstance(dt: number) {
    if (this.instance.type === 'world' || this.instance.completed) return;

    this.instance.timer -= dt;
    if (this.instance.timer <= 0) {
      this.addLog('Hết thời gian phó bản!', 'boss');
      this.exitInstance(false);
      return;
    }

    const alive = this.instanceMonsters.filter((m) => !m.dead);
    if (alive.length > 0) return;

    // All enemies in current wave defeated!
    if (this.instance.type === 'fgw') {
      const star = parseInt(this.instance.starOrMode, 10) || 1;
      const def = FGW_DUNGEONS.find((d) => d.star === star) || FGW_DUNGEONS[0];
      if (this.instance.wave < this.instance.maxWaves) {
        this.instance.wave += 1;
        this.instanceMonsters = spawnFgwWave(star, this.instance.wave, def.mobLevel, def.bossName);
        this.showBanner(`🌀 Thế Giới Lãng Quên — Ải ${this.instance.wave}/${this.instance.maxWaves}!`, '#c084fc');
      } else {
        this.instance.completed = true;
        const res = grantFgwCompletionRewards(this.player, star);
        const fgwSilk = star * 35;
        this.player.silk += fgwSilk;
        this.addLog(`${res.summary} | +${fgwSilk} Silk 💎`, 'rare');
        this.showBanner(`🏆 HOÀN THÀNH THẾ GIỚI LÃNG QUÊN! (+${fgwSilk} Silk 💎)`, '#fbbf24');
        audioSys.play('levelup');
        this.checkFgwCollectionQuest();
        this.exitInstance(true);
      }
    } else if (this.instance.type === 'arena') {
      const mode = ARENA_MODES.find((m) => m.id === this.instance.starOrMode) || ARENA_MODES[0];
      const arenaSilk = mode.id === '4v4' ? 60 : 25;
      this.player.arenaCoins += mode.coinReward;
      this.player.gold += mode.goldReward;
      this.player.silk += arenaSilk;
      this.showBanner(`🏆 CHIẾN THẮNG ĐẤU TRƯỜNG! +${mode.coinReward} Xu, +${arenaSilk} Silk 💎 & +${mode.goldReward.toLocaleString()} Vàng!`, '#fbbf24');
      this.addLog(`Thắng ${mode.name}: +${mode.coinReward} Xu Đấu Trường, +${arenaSilk} Silk 💎, +${mode.goldReward.toLocaleString()} Vàng.`, 'rare');
      audioSys.play('levelup');
      this.exitInstance(true);
    } else if (this.instance.type === 'fortress') {
      const tid = this.instance.fortressTownId || 'T1';
      if (this.instance.wave < this.instance.maxWaves) {
        this.instance.wave += 1;
        this.instanceMonsters = spawnFortressStage(tid, this.instance.wave);
        const stageName = this.instance.wave === 2 ? 'Hạ 2 Tháp Canh Lôi Điện!' : 'Phá Trái Tim Pháo Đài!';
        this.showBanner(`⚔️ CÔNG THÀNH GIAI ĐOẠN ${this.instance.wave}/3: ${stageName}`, '#f97316');
      } else {
        if (!this.player.fortress.ownedFortresses.includes(tid)) {
          this.player.fortress.ownedFortresses.push(tid);
        }
        this.player.fortress.lastTaxClaimTime = Date.now();
        this.player.gold += 300000;
        this.player.silk += 150;
        const fDef = FORTRESS_LIST.find((f) => f.townId === tid);
        this.showBanner(`🏰 BANG HỘI [${this.player.fortress.guildName}] ĐÃ CHIẾM ĐƯỢC ${fDef?.name || tid}! (+150 Silk 💎)`, '#fbbf24');
        this.addLog(`Chiếm giữ thành công ${fDef?.name}! Nhận +300,000 Vàng, +150 Silk 💎 và quyền thu Thuế hàng ngày!`, 'boss');
        audioSys.play('levelup');
        this.exitInstance(true);
      }
    }
  }

  public exitInstance(victory = false) {
    this.clearTransientBuffsOnTeleport();
    const returnMap = this.instance.returnMapId;
    const clampCoord = (v: number) => Math.max(MAP_BORDER + 60, Math.min(MAP_SIZE - MAP_BORDER - 60, Number.isFinite(v) && v > 0 ? v : 3500));
    const rx = clampCoord(this.instance.returnX || 3500);
    const ry = clampCoord(this.instance.returnY || 3500);

    if (returnMap && returnMap !== this.player.currentMapId) {
      this.player.currentMapId = returnMap;
      terrainChunkCache.setMap(returnMap);
    }
    this.player.x = rx;
    this.player.y = ry;
    // Snap camera immediately so exiting FGW never pans across 3000px baking 30+ chunks at once!
    this.cameraX = rx;
    this.cameraY = ry;

    this.instance = {
      type: 'world',
      name: 'Thế Giới Mở',
      starOrMode: '',
      wave: 0,
      maxWaves: 0,
      timer: 0,
      returnX: 0,
      returnY: 0,
      completed: false,
      victory,
    };
    this.instanceMonsters = [];
    this.drops = [];
    this.path = [];
    this.pendingHits = [];
    this.allies = this.allies.filter((a) => a.kind !== 'arena_ally' && a.kind !== 'guild_mate');
    this.targetId = null;
    this.autoAttackTargetId = null;
    this.hoveredMonsterId = null;
    this.hoveredDropId = null;
    if (!victory) this.globalBanner = null;
    this.saveNow();
    this.emitHud(true);
  }

  // ==================== PUBLIC PLAYER ACTIONS (CALLED BY UI) ====================
  public navigateTo(x: number, y: number) {
    this.autoAttackTargetId = null;
    this.player.returnCastTimer = 0;
    this.path = findWorldPath(this.player.x, this.player.y, x, y, this.player.currentMapId);
    this.moveMarker = { x, y, life: 0.6 };
    this.emitHud();
  }

  public navigateToZone(zoneId: string) {
    const tz = getZoneById(zoneId);
    if (!tz) return;
    if (tz.mapId === this.player.currentMapId) {
      const c = getZoneCenter(tz);
      this.navigateTo(c.x, c.y);
      return;
    }
    const portal = findPortalStepToward(this.player.currentMapId, tz.mapId);
    if (portal) {
      this.navigateTo(portal.x, portal.y);
      this.addLog(`🧭 [${tz.shortName}] nằm ở bản đồ khác! Đang dẫn đường tới [${portal.name}] để chuyển vùng...`, 'info');
    } else {
      this.addLog(`🧭 Hãy mở Bản Đồ Thế Giới (M) → Tab 2 để xem tuyến đường sang ${tz.shortName}.`, 'info');
    }
  }

  public teleportToTown(townId: string, freeAndIgnoreUnlock = false): { ok: boolean; msg: string } {
    const z = getZoneById(townId);
    if (!z || !z.isTown) return { ok: false, msg: 'Thành không tồn tại.' };
    if (!freeAndIgnoreUnlock && !this.player.unlockedMaps.includes(z.mapId)) {
      const sc = getMapScene(z.mapId);
      return { ok: false, msg: `Bạn chưa từng đặt chân tới ${sc.shortName}! Hãy đi qua Bến Phà / Cửa Ải trước để mở khóa Cổng Dịch Chuyển.` };
    }
    const cost = freeAndIgnoreUnlock ? 0 : z.teleportCost || 500;
    if (this.player.gold < cost) return { ok: false, msg: `Cần ${cost.toLocaleString()} Vàng để dịch chuyển.` };
    this.player.gold -= cost;
    const c = getZoneCenter(z);
    const destScene = getMapScene(z.mapId);
    if (z.mapId !== this.player.currentMapId) {
      this.startMapTransition(`Dịch chuyển đến: ${destScene.name}`, `${destScene.shortName} (${destScene.levelRange})`, () => {
        this.player.homeTownId = z.id;
        this.loadMapImmediate(z.mapId, c.x, c.y, false);
        this.addLog(`🌀 Dịch chuyển tới ${z.name}${cost > 0 ? ` (-${cost.toLocaleString()} Vàng)` : ''}.`, 'system');
      });
    } else {
      this.clearTransientBuffsOnTeleport();
      this.player.x = c.x;
      this.player.y = c.y;
      this.player.homeTownId = z.id;
      this.path = [];
      this.vfx.spawnRing(c.x, c.y, 70, '#38bdf8');
      audioSys.play('heal');
      this.addLog(`🌀 Dịch chuyển tới ${z.name}${cost > 0 ? ` (-${cost.toLocaleString()} Vàng)` : ''}.`, 'system');
      this.saveNow();
      this.emitHud();
    }
    return { ok: true, msg: `Đã dịch chuyển tới ${z.name}!` };
  }

  public useReturnScroll(): boolean {
    if (this.instance.type !== 'world') {
      this.exitInstance(false);
      return true;
    }
    if (this.player.returnCastTimer > 0) return false;
    if (!consumeStackItem(this.player, 'return_scroll', 1)) {
      this.addLog('Hết Giấy Về Thành (Return Scroll)!', 'info');
      return false;
    }
    const curZ = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    if (!curZ.isTown) {
      this.player.lastRecallPos = {
        mapId: this.player.currentMapId,
        x: this.player.x,
        y: this.player.y,
        zoneName: curZ.shortName,
      };
    }
    this.player.returnCastTimer = 5.0;
    this.path = [];
    this.addLog('Đang niệm Giấy Về Thành (5 giây — đừng di chuyển hoặc dính đòn)...', 'info');
    return true;
  }

  private completeReturnToTown() {
    const ht = getZoneById(this.player.homeTownId) || getTownZoneForMap(this.player.currentMapId);
    const hc = getZoneCenter(ht);
    if (ht.mapId !== this.player.currentMapId) {
      this.loadMapImmediate(ht.mapId, hc.x, hc.y, false);
    } else {
      this.clearTransientBuffsOnTeleport();
      this.player.x = hc.x;
      this.player.y = hc.y;
    }
    this.path = [];
    this.vfx.spawnRing(hc.x, hc.y, 65, '#38bdf8');
    audioSys.play('heal');
    this.addLog(`Đã trở về ${ht.name}!`, 'system');
  }

  public activateZerk(): boolean {
    if (this.player.zerkActive) return false;
    if (this.player.zerkPoints < 500) {
      this.addLog(`Cần đủ 5 Hạt Linh Hồn (hiện có ${Math.floor(this.player.zerkPoints / 100)}/5) để hóa Cuồng Nộ!`, 'info');
      return false;
    }
    const hwan = HWAN_TITLES[this.player.hwanTitle] || HWAN_TITLES[0];
    const zerkDuration = 30;
    this.player.zerkPoints = 0;
    this.player.zerkActive = true;
    this.player.zerkTimer = zerkDuration;
    this.vfx.spawnBurst(this.player.x, this.player.y, hwan.auraColor, 36, 230);
    this.vfx.triggerShake(8, 0.25);
    audioSys.play('zerk');
    this.addLog(`🔥 HÓA CUỒNG NỘ (ZERK — ${hwan.name}) trong ${zerkDuration} giây! (+100% Sát thương & Tốc chạy)`, 'boss');
    this.emitHud();
    return true;
  }

  public toggleAutoBot() {
    this.autoBot.enabled = !this.autoBot.enabled;
    if (this.autoBot.enabled) {
      const z = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
      if (!z.isTown) {
        this.autoBot.centerX = this.player.x;
        this.autoBot.centerY = this.player.y;
      }
      this.botStage = 'grinding';
      this.syncDefaultBotSkills();
      this.addLog('🤖 ĐÃ BẬT Auto-Bot (SBot/mBot)! Nhấn Z để dừng.', 'system');
    } else {
      this.botStage = 'grinding';
      this.addLog('⏹️ ĐÃ TẮT Auto-Bot.', 'system');
    }
    this.emitHud();
  }

  public setHotbarPage(page: number) {
    this.player.activeHotbarPage = Math.max(0, Math.min(3, page));
    this.emitHud();
  }

  public triggerHotbarSlot(slotIdx: number) {
    const slot = this.player.hotbars[this.player.activeHotbarPage]?.[slotIdx];
    if (!slot || slot.type === 'empty') return;
    if (slot.type === 'skill') {
      this.castSkill(slot.id);
    } else if (slot.type === 'item') {
      this.useItemByTemplate(slot.id);
    }
    this.emitHud();
  }

  public assignHotbarSlot(slotIdx: number, type: 'skill' | 'item', id: string) {
    this.assignHotbarSlotOnPage(this.player.activeHotbarPage, slotIdx, type, id);
  }

  public assignHotbarSlotOnPage(page: number, slotIdx: number, type: 'skill' | 'item', id: string) {
    const p = Math.max(0, Math.min(3, page));
    const idx = Math.max(0, Math.min(9, slotIdx));
    this.player.hotbars[p][idx] = { type, id };
    this.player.activeHotbarPage = p;
    this.lastAssignedSlot = { page: p, slotIdx: idx, at: Date.now() };
    audioSys.play('click');
    this.saveNow();
    this.emitHud();
  }

  public clearHotbarSlotOnPage(page: number, slotIdx: number) {
    const p = Math.max(0, Math.min(3, page));
    const idx = Math.max(0, Math.min(9, slotIdx));
    this.player.hotbars[p][idx] = { type: 'empty', id: '' };
    audioSys.play('click');
    this.saveNow();
    this.emitHud();
  }

  public autoAssignSkillToNearestEmpty(skillId: string): { page: number; slotIdx: number } | null {
    // Check active page first, then pages 0..3
    const order = [this.player.activeHotbarPage, 0, 1, 2, 3];
    for (const p of order) {
      for (let i = 0; i < 10; i++) {
        if (this.player.hotbars[p][i].type === 'empty') {
          this.assignHotbarSlotOnPage(p, i, 'skill', skillId);
          return { page: p, slotIdx: i };
        }
      }
    }
    return null;
  }

  public useItemByTemplate(templateId: string): boolean {
    const it = this.player.inventory.find((i) => i.templateId === templateId);
    if (!it) {
      if (templateId.startsWith('hp_pot')) return this.useBestPotion('potion_hp');
      if (templateId.startsWith('mp_pot')) return this.useBestPotion('potion_mp');
      return false;
    }
    return this.useItemByUid(it.uid);
  }

  public useBestPotion(category: 'potion_hp' | 'potion_mp'): boolean {
    const cd = category === 'potion_hp' ? this.player.hpPotCd : this.player.mpPotCd;
    if (cd > 0) return false;
    const pots = this.player.inventory
      .filter((i) => i.category === category)
      .sort((a, b) => (b.healAmount || 0) - (a.healAmount || 0));
    if (pots.length === 0) return false;
    return this.useItemByUid(pots[0].uid);
  }

  public useUniversalPill(): boolean {
    if (this.player.pillCd > 0) return false;
    if (!consumeStackItem(this.player, 'universal_pill', 1)) return false;
    this.player.pillCd = getPotionCooldownMax(this.player.race, 'universal_pill');
    this.player.statuses = [];
    this.vfx.addText(this.player.x, this.player.y - 25, 'GIẢI ĐỘC!', '#a3e635', 14, true);
    audioSys.play('heal');
    this.emitHud();
    return true;
  }

  public usePetPotion(): boolean {
    const pet = this.player.pets.find((p) => p.active && p.hp < p.maxHp);
    if (!pet) return false;
    if (!consumeStackItem(this.player, 'pet_potion', 1)) return false;
    pet.hp = Math.min(pet.maxHp, pet.hp + 1500);
    return true;
  }

  public useItemByUid(uid: string): boolean {
    const idx = this.player.inventory.findIndex((i) => i.uid === uid);
    if (idx === -1) return false;
    const item = this.player.inventory[idx];
    const stats = computePlayerStats(this.player);
    const hpPotCdMax = getPotionCooldownMax(this.player.race, 'potion_hp');
    const mpPotCdMax = getPotionCooldownMax(this.player.race, 'potion_mp');

    if (item.category === 'equipment' && item.slot) {
      if (this.player.level < item.levelReq) {
        this.addLog(`Cần Cấp ${item.levelReq} để mặc [${item.name}]!`, 'info');
        return false;
      }
      if (item.slot === 'weapon' && !isWeaponCompatibleWithRace(item.weaponType, this.player.race)) {
        const raceLabel = this.player.race === 'chinese' ? 'Châu Á' : 'Châu Âu';
        this.addLog(`Không thể trang bị [${item.name}]: vũ khí này không hợp với chủng tộc ${raceLabel}!`, 'info');
        return false;
      }
      // Two-handed weapons cannot be paired with a Shield!
      if (item.slot === 'shield' && isTwoHandedWeapon(this.player.equipment.weapon?.weaponType)) {
        this.addLog('Vũ khí hai tay (Cung / Thương / Đại Đao / Trượng / Đại Kiếm...) không thể cầm kèm Khiên!', 'info');
        return false;
      }
      if (item.slot === 'weapon' && isTwoHandedWeapon(item.weaponType) && this.player.equipment.shield) {
        if (this.player.inventory.length >= this.player.inventoryCapacity) {
          this.addLog('Túi đồ đầy — không thể tự tháo Khiên khi chuyển sang vũ khí hai tay!', 'info');
          return false;
        }
        const oldShield = this.player.equipment.shield;
        delete this.player.equipment.shield;
        this.player.inventory.push(oldShield);
        this.addLog(`Đã tự động tháo [${oldShield.name}] để sử dụng vũ khí hai tay.`, 'info');
      }
      const prev = this.player.equipment[item.slot];
      this.player.inventory.splice(idx, 1);
      this.player.equipment[item.slot] = item;
      if (prev) this.player.inventory.push(prev);
      if (item.slot === 'weapon' && prev?.weaponType !== item.weaponType) {
        this.dismissEuropeanWeaponBuffs(item.weaponType);
      }
      audioSys.play('click');
      this.emitHud();
      return true;
    }

    if (item.category === 'potion_hp') {
      if (this.player.hp >= stats.maxHp - 0.5) {
        const nowMs = Date.now();
        if (nowMs - this.lastFullPotWarnAt > 500) {
          this.lastFullPotWarnAt = nowMs;
          this.vfx.addText(this.player.x, this.player.y - 24, 'Máu đã đầy!', '#fbbf24', 14, true);
          this.addLog('❤️ Máu đã đầy — không tiêu hao bình HP.', 'info');
          this.emitHud(false);
        }
        return false;
      }
      if (this.player.hpPotCd > 0) return false;
      this.player.hpPotCd = hpPotCdMax;
      const amt = item.healAmount || 240;
      this.player.hp = Math.min(stats.maxHp, this.player.hp + amt);
      this.vfx.addText(this.player.x, this.player.y - 22, `+${amt} HP`, '#4ade80', 14);
      audioSys.play('potion');
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.emitHud();
      return true;
    }

    if (item.category === 'potion_mp') {
      if (this.player.mp >= stats.maxMp - 0.5) {
        const nowMs = Date.now();
        if (nowMs - this.lastFullPotWarnAt > 500) {
          this.lastFullPotWarnAt = nowMs;
          this.vfx.addText(this.player.x, this.player.y - 24, 'Mana đã đầy!', '#38bdf8', 14, true);
          this.addLog('💧 Mana đã đầy — không tiêu hao bình MP.', 'info');
          this.emitHud(false);
        }
        return false;
      }
      if (this.player.mpPotCd > 0) return false;
      this.player.mpPotCd = mpPotCdMax;
      const amt = item.healAmount || 220;
      this.player.mp = Math.min(stats.maxMp, this.player.mp + amt);
      this.vfx.addText(this.player.x, this.player.y - 22, `+${amt} MP`, '#38bdf8', 14);
      audioSys.play('potion');
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.emitHud();
      return true;
    }

    if (item.category === 'universal_pill') return this.useUniversalPill();
    if (item.category === 'return_scroll') return this.useReturnScroll();

    if (item.category === 'stat_reset') {
      const base = 20 + (this.player.level - 1);
      const refund = Math.max(0, this.player.str - base) + Math.max(0, this.player.int - base);
      this.player.str = base;
      this.player.int = base;
      this.player.statPoints += refund;
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.addLog(`Đã tẩy toàn bộ điểm STR/INT (+${refund} điểm tiềm năng tự do)!`, 'system');
      audioSys.play('heal');
      this.emitHud();
      return true;
    }

    if (item.category === 'pet_food') {
      const pet = this.player.pets.find((p) => p.type === 'attack');
      if (!pet) {
        this.addLog('Bạn chưa có Thú Chiến Đấu nào.', 'info');
        return false;
      }
      pet.hunger = Math.min(100, pet.hunger + 50);
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.addLog(`Đã cho ${pet.name} ăn (Độ no: ${Math.round(pet.hunger)}%).`, 'info');
      return true;
    }

    if (item.category === 'dimension_hole' && item.fgwStar) {
      this.launchFgw(item.fgwStar);
      return true;
    }

    // ==================== F10 VIP CONSUMABLES ====================
    if (item.category === 'vip_buff' && item.vipBuffId) {
      const tpl = VIP_BUFF_TEMPLATES[item.vipBuffId];
      if (!tpl) return false;
      const existing = this.player.activeVipBuffs.find((b) => b.id === tpl.id);
      if (existing) {
        existing.duration += tpl.maxDuration;
        existing.maxDuration = Math.max(existing.maxDuration, existing.duration);
      } else {
        this.player.activeVipBuffs.push({ ...tpl, duration: tpl.maxDuration });
      }
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.vfx.spawnRing(this.player.x, this.player.y, 75, '#fbbf24');
      audioSys.play('levelup');
      this.addLog(`👑 Đã kích hoạt VIP: [${tpl.name}]!`, 'rare');
      this.saveNow();
      this.emitHud();
      return true;
    }

    if (item.category === 'zerk_potion') {
      this.player.zerkPoints = 500;
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      this.vfx.spawnBurst(this.player.x, this.player.y, '#f97316', 22, 160);
      this.vfx.addText(this.player.x, this.player.y - 26, 'FULL 5/5 ZERK!', '#fbbf24', 16, true);
      audioSys.play('zerk');
      this.addLog('🔥 Đã uống Bình Cuồng Nộ — Đầy 5/5 Hạt Linh Hồn (Nhấn TAB để hóa Zerk)!', 'rare');
      this.emitHud();
      return true;
    }

    if (item.category === 'repair_hammer') {
      for (const eq of Object.values(this.player.equipment)) {
        if (eq && eq.maxDurability) eq.durability = eq.maxDurability;
      }
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      audioSys.play('heal');
      this.addLog('🔨 Búa Sửa Chữa Hoàng Kim: Đã hồi 100% độ bền toàn bộ trang bị!', 'rare');
      this.emitHud();
      return true;
    }

    if (item.category === 'reverse_scroll') {
      this.onOpenReverseScroll?.();
      return true;
    }

    if (item.category === 'inv_expand_card') {
      const add = item.expandSlots || 16;
      this.player.inventoryCapacity += add;
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      audioSys.play('levelup');
      this.addLog(`🎒 Mở rộng Túi đồ +${add} ô (Tổng: ${this.player.inventoryCapacity} ô)!`, 'rare');
      this.saveNow();
      this.emitHud();
      return true;
    }

    if (item.category === 'storage_expand_card') {
      const add = item.expandSlots || 30;
      this.player.storageCapacity = (this.player.storageCapacity || 60) + add;
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      audioSys.play('levelup');
      this.addLog(`📦 Mở rộng Kho Đồ +${add} ô (Tổng: ${this.player.storageCapacity} ô)!`, 'rare');
      this.saveNow();
      this.emitHud();
      return true;
    }

    if (item.category === 'fgw_reset_scroll') {
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      addItemToInventory(this.player, createConsumable('dim_hole_3', 1), true);
      audioSys.play('levelup');
      this.addLog('⏳ Đã Reset phó bản Thế Giới Lãng Quên & nhận kèm 1 Đá Không Gian 3★!', 'rare');
      this.saveNow();
      this.emitHud();
      return true;
    }

    if (item.category === 'pet_revive_elixir') {
      for (const p of this.player.pets) {
        p.hp = p.maxHp;
        p.hunger = 100;
      }
      item.quantity -= 1;
      if (item.quantity <= 0) this.player.inventory.splice(idx, 1);
      audioSys.play('heal');
      this.addLog('⌛ Đã hồi sinh & phục hồi 100% HP + 100% Độ No cho toàn bộ Thú Nuôi!', 'rare');
      this.emitHud();
      return true;
    }

    if (item.category === 'vip_pet_egg' && item.vipPetDefId) {
      const def = getPetDef(item.vipPetDefId);
      if (!def) return false;
      if (this.player.pets.some((p) => p.defId === def.id)) {
        this.addLog(`Bạn đã sở hữu [${def.name}] rồi!`, 'info');
        return false;
      }
      this.player.inventory.splice(idx, 1);
      this.player.pets.push({
        defId: def.id,
        name: def.name,
        type: def.type,
        level: Math.max(1, this.player.level),
        exp: 0,
        hp: def.hp,
        maxHp: def.hp,
        hunger: 100,
        active: false,
      });
      this.togglePetActive(def.id);
      audioSys.play('levelup');
      this.addLog(`🐾 Nở Trứng Thú VIP thành công: Triệu hồi [${def.name}]!`, 'rare');
      this.saveNow();
      this.emitHud();
      return true;
    }

    return false;
  }

  private getEuropeanWeaponMastery(wt?: WeaponType): MasteryId | null {
    if (wt === 'twohand') return 'warrior';
    if (wt === 'dagger' || wt === 'crossbow') return 'rogue';
    if (wt === 'staff') return 'wizard';
    if (wt === 'warlock_rod') return 'warlock';
    if (wt === 'cleric_rod') return 'cleric';
    if (wt === 'harp') return 'bard';
    return null;
  }

  /**
   * Authentic Silkroad Online European Weapon-Swap Rule:
   * - Chinese players swap Sword/Blade/Spear/Glaive/Bow freely without losing Qi buffs!
   * - European players swapping to another class's weapon automatically cancel weapon-bound buffs of the previous class
   *   (e.g. Life Control, Iron/Mana Skin, Pain Quota, Crossbow Extreme, Stealth, Reflect, Bless/Recovery, Guard Tambour, Noise, Mana Cycle).
   */
  private dismissEuropeanWeaponBuffs(newWeaponType?: WeaponType) {
    if (this.player.race !== 'european') return;
    const activeMastery = this.getEuropeanWeaponMastery(newWeaponType);
    const WEAPON_BOUND_EU_BUFFS = new Set<string>([
      'eu_wiz_lifecontrol',
      'eu_war_ironskin',
      'eu_war_manaskin',
      'eu_war_painquota',
      'eu_rog_extreme',
      'eu_rog_stealth',
      'eu_wlk_reflect',
      'eu_clr_bless',
      'eu_clr_recovery',
      'eu_brd_tambour',
      'eu_brd_calm',
      'eu_brd_manacycle',
    ]);
    const removedNames: string[] = [];
    for (let i = this.player.buffs.length - 1; i >= 0; i--) {
      const b = this.player.buffs[i];
      if (!WEAPON_BOUND_EU_BUFFS.has(b.skillId)) continue;
      const def = getSkillDef(b.skillId);
      if (def && def.mastery !== activeMastery) {
        removedNames.push(b.name);
        this.player.buffs.splice(i, 1);
      }
    }
    if (this.player.activeImbue === 'poison' && activeMastery !== 'rogue') {
      this.player.activeImbue = null;
      this.player.imbueTimer = 0;
      removedNames.push('Tẩm Độc Vũ Khí');
    }
    if (removedNames.length > 0) {
      this.addLog(
        `⚔️ Quy tắc đổi vũ khí Châu Âu: đã tự tắt buff gắn vũ khí lớp cũ (${removedNames.join(', ')}).`,
        'info'
      );
    }
  }

  public unequipSlot(slot: EquipSlot) {
    const eq = this.player.equipment[slot];
    if (!eq) return;
    if (this.player.inventory.length >= this.player.inventoryCapacity) {
      this.addLog('Túi đồ đã đầy!', 'info');
      return;
    }
    delete this.player.equipment[slot];
    this.player.inventory.push(eq);
    if (slot === 'weapon') {
      this.dismissEuropeanWeaponBuffs(undefined);
    }
    audioSys.play('click');
    this.emitHud();
  }

  public toggleHideAvatar() {
    this.player.hideAvatar = !this.player.hideAvatar;
    audioSys.play('click');
    this.saveNow();
    this.emitHud();
  }

  public sortInventory() {
    // 1. Merge stackable items of the same templateId
    const merged: ItemInstance[] = [];
    for (const item of this.player.inventory) {
      if (item.stackable) {
        let remaining = item.quantity;
        for (const existing of merged) {
          if (existing.templateId === item.templateId && existing.quantity < existing.maxStack) {
            const take = Math.min(remaining, existing.maxStack - existing.quantity);
            existing.quantity += take;
            remaining -= take;
            if (remaining <= 0) break;
          }
        }
        if (remaining > 0) {
          merged.push({ ...item, quantity: remaining });
        }
      } else {
        merged.push(item);
      }
    }

    // 2. Sort: Equipment (SUN -> SOM -> SOS -> Magic -> Normal, then Degree desc, Plus desc) -> Consumables -> Alchemy -> Misc
    const rarityRank: Record<ItemRarity, number> = { sun: 5, som: 4, sos: 3, magic: 2, normal: 1 };
    const catGroup = (it: ItemInstance): number => {
      if (it.category === 'equipment' && it.slot === 'weapon') return 1;
      if (it.category === 'equipment') return 2;
      if (
        it.category === 'potion_hp' ||
        it.category === 'potion_mp' ||
        it.category === 'universal_pill' ||
        it.category === 'return_scroll' ||
        it.category === 'reverse_scroll' ||
        it.category === 'resurrect_scroll' ||
        it.category === 'vip_buff'
      ) {
        return 3;
      }
      if (
        it.category === 'elixir' ||
        it.category === 'lucky_powder' ||
        it.category === 'vip_lucky_powder' ||
        it.category === 'adv_elixir' ||
        it.category === 'magic_stone' ||
        it.category === 'attr_stone' ||
        it.category === 'tablet' ||
        it.category === 'element' ||
        it.category === 'devil_stone'
      ) {
        return 4;
      }
      return 5;
    };

    merged.sort((a, b) => {
      const ga = catGroup(a);
      const gb = catGroup(b);
      if (ga !== gb) return ga - gb;
      const ra = rarityRank[a.rarity] || 0;
      const rb = rarityRank[b.rarity] || 0;
      if (ra !== rb) return rb - ra;
      if (a.degree !== b.degree) return b.degree - a.degree;
      if ((a.plus || 0) !== (b.plus || 0)) return (b.plus || 0) - (a.plus || 0);
      return a.name.localeCompare(b.name, 'vi');
    });

    this.player.inventory = merged;
    audioSys.play('click');
    this.saveNow();
    this.emitHud();
  }

  public sellSingleItem(uid: string): { ok: boolean; gold: number; msg: string } {
    const idx = this.player.inventory.findIndex((i) => i.uid === uid);
    if (idx === -1) return { ok: false, gold: 0, msg: 'Vật phẩm không tồn tại.' };
    const item = this.player.inventory[idx];
    if (item.category === 'quest_item' || item.category === 'fgw_talisman') {
      return { ok: false, gold: 0, msg: 'Không thể bán vật phẩm nhiệm vụ / Bùa cổ!' };
    }
    const gold = Math.max(1, item.sellPrice * item.quantity);
    this.player.gold += gold;
    this.player.inventory.splice(idx, 1);
    audioSys.play('pickup');
    this.addLog(`💰 Đã bán [${item.name}]${item.quantity > 1 ? ` ×${item.quantity}` : ''} (+${gold.toLocaleString()} Vàng).`, 'loot');
    this.saveNow();
    this.emitHud();
    return { ok: true, gold, msg: `+${gold.toLocaleString()} Vàng` };
  }

  public getQuickSellNormalPreview(): { count: number; totalGold: number } {
    let count = 0;
    let totalGold = 0;
    for (const it of this.player.inventory) {
      if (it.category === 'equipment' && it.rarity === 'normal') {
        count += 1;
        totalGold += Math.max(1, it.sellPrice * it.quantity);
      }
    }
    return { count, totalGold };
  }

  public quickSellNormalItems(): { count: number; totalGold: number } {
    let count = 0;
    let totalGold = 0;
    const kept: ItemInstance[] = [];
    for (const it of this.player.inventory) {
      if (it.category === 'equipment' && it.rarity === 'normal') {
        count += 1;
        totalGold += Math.max(1, it.sellPrice * it.quantity);
      } else {
        kept.push(it);
      }
    }
    if (count > 0) {
      this.player.inventory = kept;
      this.player.gold += totalGold;
      audioSys.play('rare_drop');
      this.addLog(`💰 Bán nhanh ${count} trang bị Thường (Trắng): +${totalGold.toLocaleString()} Vàng!`, 'loot');
      this.saveNow();
      this.emitHud();
    }
    return { count, totalGold };
  }

  public getQuickSellJunkPreview(): { count: number; totalGold: number } {
    let count = 0;
    let totalGold = 0;
    const maxJunkLv = this.player.level - 10;
    for (const it of this.player.inventory) {
      const isNormalEq = it.category === 'equipment' && it.rarity === 'normal';
      const isOldMagicEq = it.category === 'equipment' && it.rarity === 'magic' && it.levelReq <= maxJunkLv && (it.plus || 0) === 0;
      if (isNormalEq || isOldMagicEq) {
        count += 1;
        totalGold += Math.max(1, it.sellPrice * it.quantity);
      }
    }
    return { count, totalGold };
  }

  public quickSellJunkItems(): { count: number; totalGold: number } {
    let count = 0;
    let totalGold = 0;
    const maxJunkLv = this.player.level - 10;
    const kept: ItemInstance[] = [];
    for (const it of this.player.inventory) {
      const isNormalEq = it.category === 'equipment' && it.rarity === 'normal';
      const isOldMagicEq = it.category === 'equipment' && it.rarity === 'magic' && it.levelReq <= maxJunkLv && (it.plus || 0) === 0;
      if (isNormalEq || isOldMagicEq) {
        count += 1;
        totalGold += Math.max(1, it.sellPrice * it.quantity);
      } else {
        kept.push(it);
      }
    }
    if (count > 0) {
      this.player.inventory = kept;
      this.player.gold += totalGold;
      audioSys.play('rare_drop');
      this.addLog(`🧹 Bán nhanh ${count} đồ rác (Trắng & Xanh bậc thấp): +${totalGold.toLocaleString()} Vàng!`, 'loot');
      this.saveNow();
      this.emitHud();
    }
    return { count, totalGold };
  }

  public pickupNearestLoot() {
    let bestIdx = -1;
    let bestD = 160;
    for (let i = 0; i < this.drops.length; i++) {
      const d = Math.hypot(this.drops[i].x - this.player.x, this.drops[i].y - this.player.y);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) this.pickupDrop(bestIdx);
  }

  private pickupDrop(index: number, viaPet = false) {
    const dr = this.drops[index];
    if (!dr) return;
    if (dr.gold) {
      this.player.gold += dr.gold;
      this.vfx.addText(dr.x, dr.y - 10, `+${dr.gold} Vàng`, '#fde047', 13);
      this.drops.splice(index, 1);
      audioSys.play('pickup');
      return;
    }
    if (dr.item) {
      const ok = addItemToInventory(this.player, dr.item, viaPet || true);
      if (ok) {
        this.addLog(`Nhặt được [${dr.item.name}]${viaPet ? ' (Thú nhặt)' : ''}.`, dr.item.rarity === 'normal' ? 'loot' : 'rare');
        this.drops.splice(index, 1);
        audioSys.play('pickup');
      } else {
        this.addLog('Túi đồ đã đầy! Hãy về thành dọn đồ hoặc làm nhiệm vụ Mở rộng túi đồ.', 'info');
      }
    }
  }

  // ==================== CHARACTER, SKILLS & QUESTS ====================
  public allocateStat(stat: 'str' | 'int', amount: number) {
    const spend = Math.min(amount, this.player.statPoints);
    if (spend <= 0) return;
    this.player[stat] += spend;
    this.player.statPoints -= spend;
    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.maxMp = st.maxMp;
    this.emitHud();
  }

  public upgradeMastery(id: MasteryId, delta: number) {
    const stats = computePlayerStats(this.player);
    const cur = this.player.masteries[id] || 0;
    if (delta > 0) {
      const remainingTotal = Math.max(0, stats.maxMasterySum - stats.currentMasterySum);
      const roomInTree = Math.max(0, this.player.level - cur);
      const add = Math.min(delta, remainingTotal, roomInTree);
      if (add <= 0) {
        if (roomInTree <= 0) {
          this.addLog(`Bảng này đã đạt tối đa theo cấp nhân vật (Lv.${this.player.level})!`, 'info');
        } else {
          this.addLog(
            `Đã dùng hết quỹ Mastery (${stats.currentMasterySum}/${stats.maxMasterySum})! Hãy hạ bớt điểm bảng khác để chuyển sang.`,
            'info'
          );
        }
        return;
      }
      this.player.masteries[id] = cur + add;
      syncSkillsFromMasteries(this.player);
      audioSys.play('click');
    } else if (delta < 0 && cur > 0) {
      const sub = Math.min(Math.abs(delta), cur);
      this.player.masteries[id] = cur - sub;
      syncSkillsFromMasteries(this.player);
      audioSys.play('click');
    }
    this.saveNow();
    this.emitHud();
  }

  public resetAllMasteries() {
    for (const key of Object.keys(this.player.masteries) as MasteryId[]) {
      this.player.masteries[key] = 0;
    }
    syncSkillsFromMasteries(this.player);
    audioSys.play('heal');
    this.addLog('🔄 Đã đặt lại toàn bộ điểm Mastery miễn phí! Bạn có thể cộng lại đường build mới ngay.', 'system');
    this.saveNow();
    this.emitHud();
  }

  // ==================== DEV TOOLS & QUICK TEST API (F9 / Ctrl+Shift+D) ====================
  public markDevTainted() {
    if (!this.isDevSession) {
      this.isDevSession = true;
      this.addLog('🧪 [DEV] Phiên chơi đã chuyển sang ô SAVE TEST riêng — bản lưu chính được bảo vệ nguyên vẹn!', 'system');
    }
  }

  public devSetCheat<K extends keyof DevCheatsState>(key: K, val: DevCheatsState[K]) {
    this.markDevTainted();
    this.devCheats[key] = val;
    this.emitHud(true);
  }

  public async clearDevSave(): Promise<void> {
    await deleteDevSave();
    this.addLog('🗑️ Đã xóa sạch ô SAVE TEST (DEV) khỏi IndexedDB/localStorage!', 'system');
    this.emitHud(true);
  }

  public devSetLevel(targetLevel: number) {
    this.markDevTainted();
    const lv = Math.max(1, Math.min(120, Math.round(targetLevel)));
    this.player.level = lv;
    this.player.exp = 0;
    this.player.expToNext = expRequiredForLevel(lv);
    this.player.str = 20 + (lv - 1);
    this.player.int = 20 + (lv - 1);
    this.player.statPoints = 6 + (lv - 1) * 3;
    // Clamp masteries safely to new level & maxTotal
    const maxTotal = this.player.race === 'chinese' ? lv * 3 : lv * 2;
    let running = 0;
    for (const k of Object.keys(this.player.masteries) as MasteryId[]) {
      let val = Math.min(lv, this.player.masteries[k] || 0);
      if (running + val > maxTotal) val = Math.max(0, maxTotal - running);
      this.player.masteries[k] = val;
      running += val;
    }
    syncSkillsFromMasteries(this.player);
    const st = computePlayerStats(this.player);
    this.player.hp = st.maxHp;
    this.player.mp = st.maxMp;
    audioSys.play('levelup');
    this.addLog(`🛠️ [DEV] Đặt cấp nhân vật thành Lv.${lv}!`, 'system');
    this.saveNow();
    this.emitHud();
  }

  public devFullRestoreAndZerk() {
    this.markDevTainted();
    const st = computePlayerStats(this.player);
    this.player.hp = st.maxHp;
    this.player.mp = st.maxMp;
    this.player.zerkPoints = 500;
    this.player.statuses = [];
    this.player.skillCooldowns = {};
    audioSys.play('heal');
    this.addLog('🛠️ [DEV] Đã hồi đầy 100% HP/MP + Đầy 5 Hạt Cuồng Nộ (Zerk)!', 'system');
    this.emitHud();
  }

  public devSwitchRace(): { ok: boolean; msg: string; unequippedNames: string[] } {
    const nextRace: Race = this.player.race === 'chinese' ? 'european' : 'chinese';

    // 1. Collect ONLY equipped items incompatible with the target race — NEVER create, delete, or replace any item!
    const incompatibleSlots: EquipSlot[] = [];
    for (const [slotKey, eq] of Object.entries(this.player.equipment) as [EquipSlot, ItemInstance | undefined][]) {
      if (!eq) continue;
      if (!isEquipmentCompatibleWithRace(eq, nextRace)) {
        incompatibleSlots.push(slotKey);
      }
    }

    // 2. Check free inventory slots BEFORE modifying anything; block switch if inventory is full!
    const freeSlots = Math.max(0, this.player.inventoryCapacity - this.player.inventory.length);
    if (freeSlots < incompatibleSlots.length) {
      const msg = `Không thể đổi chủng tộc: Túi đồ không đủ chỗ trống (cần ${incompatibleSlots.length} ô để tháo trang bị không hợp chủng tộc, hiện còn ${freeSlots} ô)!`;
      this.addLog(`⚠️ [DEV] ${msg}`, 'info');
      this.emitHud(true);
      return { ok: false, msg, unequippedNames: [] };
    }

    this.markDevTainted();

    // Preserve exact HP/MP fill ratios before switching so Á -> Âu -> Á returns exact numbers
    const prevStats = computePlayerStats(this.player);
    const hpRatio = prevStats.maxHp > 0 ? Math.min(1, Math.max(0, this.player.hp / prevStats.maxHp)) : 1;
    const mpRatio = prevStats.maxMp > 0 ? Math.min(1, Math.max(0, this.player.mp / prevStats.maxMp)) : 1;

    // 3. Unequip incompatible items cleanly into inventory (exact same ItemInstance preserved!)
    const unequippedNames: string[] = [];
    for (const slot of incompatibleSlots) {
      const eq = this.player.equipment[slot];
      if (!eq) continue;
      this.player.inventory.push(eq);
      unequippedNames.push(`${eq.name}${eq.plus ? ` +${eq.plus}` : ''}`);
      delete this.player.equipment[slot];
    }

    this.player.race = nextRace;

    // 4. Reset ALL masteries strictly to Lv 0 and clear race-specific buffs/imbue/cooldowns
    for (const k of Object.keys(this.player.masteries) as MasteryId[]) {
      this.player.masteries[k] = 0;
    }
    this.player.buffs = [];
    this.player.activeImbue = null;
    this.player.imbueTimer = 0;
    this.player.skillCooldowns = {};
    this.activeCast = null;

    syncSkillsFromMasteries(this.player);

    // Clear all skill slots across hotbars (keep potions/items intact!)
    for (let p = 0; p < this.player.hotbars.length; p++) {
      for (let i = 0; i < this.player.hotbars[p].length; i++) {
        if (this.player.hotbars[p][i].type === 'skill') {
          this.player.hotbars[p][i] = { type: 'empty', id: '' };
        }
      }
    }
    // Reset bot skill lists so old race skills are not retained
    this.autoBot.attackSkills = [];
    this.autoBot.buffSkills = [];
    this.autoBot.imbueSkill = '';

    // 5. Recompute Max HP/MP strictly from target race base formula
    const st = computePlayerStats(this.player);
    this.player.maxHp = st.maxHp;
    this.player.hp = Math.min(st.maxHp, Math.max(1, Math.round(st.maxHp * hpRatio)));
    this.player.maxMp = st.maxMp;
    this.player.mp = Math.min(st.maxMp, Math.max(0, Math.round(st.maxMp * mpRatio)));

    const unequipNote =
      unequippedNames.length > 0
        ? ` Đã tháo xuống túi đồ (không xóa): ${unequippedNames.join(', ')}.`
        : ' Toàn bộ trang bị hiện tại đều giữ nguyên.';
    const msg = `Đã đổi sang ${nextRace === 'chinese' ? 'Châu Á (Chinese)' : 'Châu Âu (European)'}!${unequipNote}`;
    this.addLog(`🛠️ [DEV] ${msg}`, 'system');
    this.saveNow();
    this.emitHud(true);
    return { ok: true, msg, unequippedNames };
  }

  public devAddGold(amount: number) {
    this.markDevTainted();
    this.player.gold += amount;
    audioSys.play('rare_drop');
    this.addLog(`🛠️ [DEV] +${amount.toLocaleString()} Vàng!`, 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devGiveAlchemyPack() {
    this.markDevTainted();
    const pack: [string, number][] = [
      ['elixir_weapon', 50],
      ['elixir_armor', 50],
      ['elixir_shield', 50],
      ['elixir_accessory', 50],
      ['lucky_powder', 50],
      ['stone_astral', 20],
      ['stone_immortal', 20],
      ['adv_elixir_a', 10],
      ['adv_elixir_b', 10],
      ['attr_stone', 20],
      ['stone_str', 20],
      ['stone_int', 20],
      ['stone_hp', 20],
      ['stone_mp', 20],
      ['stone_lucky', 20],
      ['stone_steady', 20],
    ];
    this.player.inventoryCapacity = Math.max(this.player.inventoryCapacity, 64);
    for (const [id, qty] of pack) {
      addItemToInventory(this.player, createConsumable(id, qty), true);
    }
    audioSys.play('rare_drop');
    this.addLog('🛠️ [DEV] Đã tặng Full Gói Đập Đồ (Elixir, Bột May Mắn, Astral, Immortal, Adv A/B, Đá)!', 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devSpawnItem(params: {
    degree: number;
    slot: EquipSlot;
    rarity: ItemRarity;
    plus: number;
    weaponType?: WeaponType;
    armorClass?: ArmorClass;
  }) {
    this.markDevTainted();
    const item = generateEquipmentItem(params);
    if (!addItemToInventory(this.player, item, true)) {
      this.player.inventoryCapacity = Math.max(this.player.inventoryCapacity, this.player.inventory.length + 4);
      this.player.inventory.push(item);
    }
    audioSys.play('rare_drop');
    this.addLog(`🛠️ [DEV] Đã tạo [${item.name} +${item.plus || 0}] vào túi đồ!`, 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devMaxBagAndRepair() {
    this.markDevTainted();
    this.player.inventoryCapacity = 64;
    for (const eq of Object.values(this.player.equipment)) {
      if (eq && eq.maxDurability) eq.durability = eq.maxDurability;
    }
    audioSys.play('heal');
    this.addLog('🛠️ [DEV] Đã mở khóa Full 64 ô túi đồ & hồi 100% độ bền trang bị!', 'system');
    this.saveNow();
    this.emitHud();
  }

  public devTeleportZone(zoneId: string) {
    this.markDevTainted();
    const z = getZoneById(zoneId);
    if (!z) return;
    if (this.instance.type !== 'world') this.exitInstance(false);
    const c = getZoneCenter(z);
    if (z.mapId !== this.player.currentMapId) {
      this.loadMapImmediate(z.mapId, c.x, c.y, false);
    } else {
      this.clearTransientBuffsOnTeleport();
      this.player.x = c.x;
      this.player.y = c.y;
      this.cameraX = c.x;
      this.cameraY = c.y;
      this.path = [];
    }
    if (z.isTown && !this.player.discoveredTowns.includes(z.id)) {
      this.player.discoveredTowns.push(z.id);
    }
    this.vfx.spawnRing(c.x, c.y, 75, '#38bdf8');
    audioSys.play('heal');
    this.addLog(`🛠️ [DEV] Dịch chuyển tức thì tới ${z.name}!`, 'system');
    this.saveNow();
    this.emitHud();
  }

  public devUnlockAllMaps() {
    this.markDevTainted();
    const allMaps = Object.keys(MAP_SCENES) as MapId[];
    this.player.unlockedMaps = [...allMaps];
    for (const m of allMaps) {
      const tid = MAP_SCENES[m].townId;
      if (!this.player.discoveredTowns.includes(tid)) this.player.discoveredTowns.push(tid);
    }
    audioSys.play('levelup');
    this.addLog('🛠️ [DEV] Đã mở khóa dịch chuyển tức thì toàn bộ 6 Vùng Đất!', 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devSummonBoss(bossTemplateId: string) {
    this.markDevTainted();
    const tpl = getMonsterTemplate(bossTemplateId);
    if (!tpl) return;
    const x = this.player.x + Math.cos(this.player.facing) * 180;
    const y = this.player.y + Math.sin(this.player.facing) * 180;

    let boss: MonsterEntity;
    // Reuse existing world boss entity of this template if present on current map so no duplicates exist!
    const existing = this.instance.type === 'world' ? this.worldMonsters.find((m) => m.templateId === tpl.id) : undefined;
    if (existing) {
      existing.dead = false;
      existing.hp = existing.maxHp;
      existing.x = x;
      existing.y = y;
      existing.respawnTimer = 0;
      existing.statuses = [];
      existing.triggeredPhases = [];
      existing.targetId = 'player';
      boss = existing;
    } else {
      boss = this.instantiateMonster(
        tpl.id,
        getZoneAt(this.player.x, this.player.y, this.player.currentMapId).id,
        x,
        y,
        'unique'
      );
      boss.targetId = 'player';
      this.activeMonsters.push(boss);
    }

    if (this.instance.type === 'world') {
      this.bossRespawnAt.set(tpl.id, 0);
    }
    this.targetId = boss.id;
    this.showBanner(`👑 [DEV TRIỆU HỒI] ${boss.name} (Lv.${boss.level}) đã giáng lâm trước mặt bạn!`, '#fbbf24');
    audioSys.play('boss_spawn');
    audioSys.setTheme('boss_tomb');
    this.addLog(`🛠️ [DEV] Triệu hồi Boss Unique [${boss.name}] ngay trước mặt!`, 'boss');
    this.emitHud(true);
  }

  public devClearNearbyMobs() {
    this.markDevTainted();
    const near = this.grid.queryRadius(this.player.x, this.player.y, 900);
    let killed = 0;
    for (const m of near) {
      if (!m.dead) {
        this.handleMonsterDeath(m, false);
        killed++;
      }
    }
    this.addLog(`🛠️ [DEV] Đã quét sạch ${killed} quái vật xung quanh!`, 'system');
    this.emitHud(true);
  }

  public devCompleteActiveQuests(): {
    count: number;
    completedTitles: string[];
    alreadyReadyTitles: string[];
    msg: string;
  } {
    this.markDevTainted();
    const completedTitles: string[] = [];
    const alreadyReadyTitles: string[] = [];
    for (const q of QUEST_LIST) {
      const prog = this.player.quests[q.id];
      if (!prog) continue;
      if (prog.status === 'active' && prog.progress < q.requiredCount) {
        prog.progress = q.requiredCount;
        prog.status = 'completed';
        completedTitles.push(`${q.title} (${q.requiredCount}/${q.requiredCount})`);
      } else if (prog.status === 'completed' || (prog.status === 'active' && prog.progress >= q.requiredCount)) {
        prog.status = 'completed';
        alreadyReadyTitles.push(q.title);
      }
    }
    const count = completedTitles.length;
    let msg: string;
    if (count > 0) {
      msg = `Đã đánh dấu đủ mục tiêu ${count} nhiệm vụ: ${completedTitles.join(' • ')} — CHƯA TRẢ thưởng! Mở [Q] bấm "Trả Nhiệm Vụ" để nhận thưởng.`;
      audioSys.play('levelup');
    } else if (alreadyReadyTitles.length > 0) {
      msg = `0 nhiệm vụ mới cần đánh dấu — hiện có ${alreadyReadyTitles.length} nhiệm vụ đã đủ mục tiêu (CHƯA TRẢ) trong [Q]: ${alreadyReadyTitles.join(' • ')}.`;
    } else {
      msg = '0 nhiệm vụ đang làm để đánh dấu — hãy nhận nhiệm vụ trong [Q] hoặc dùng ô Nhận Thẳng Chương bên dưới.';
    }
    this.addLog(`🛠️ [DEV] ${msg}`, 'quest');
    this.saveNow();
    this.emitHud(true);
    return { count, completedTitles, alreadyReadyTitles, msg };
  }

  public devAcceptQuestDirect(questId: string): { ok: boolean; msg: string } {
    this.markDevTainted();
    const def = QUEST_LIST.find((q) => q.id === questId);
    if (!def) return { ok: false, msg: 'Không tìm thấy nhiệm vụ này!' };
    const prev = this.player.quests[questId];
    this.player.quests[questId] = {
      questId,
      status: 'active',
      progress: def.objectiveType === 'collect_talisman' ? this.player.fgwTalismans.filter(Boolean).length : 0,
      timesCompleted: prev?.timesCompleted || 0,
    };
    const msg = `Đã nhận thẳng nhiệm vụ [${def.title}] (0/${def.requiredCount} — mục tiêu: ${def.targetName})!`;
    this.addLog(`🛠️ [DEV] ${msg}`, 'quest');
    audioSys.play('click');
    this.saveNow();
    this.emitHud(true);
    return { ok: true, msg };
  }

  public devUpgradeHwanTitle() {
    this.markDevTainted();
    const next = Math.min(5, this.player.hwanTitle + 1) as 0 | 1 | 2 | 3 | 4 | 5;
    this.player.hwanTitle = next;
    const hw = HWAN_TITLES[next];
    this.showBanner(`👑 [DEV] Thăng danh hiệu Hwan: [${hw.name}]!`, hw.color);
    audioSys.play('levelup');
    this.saveNow();
    this.emitHud();
  }

  public devGiveTopPets() {
    this.markDevTainted();
    const ids = ['mount_qilin', 'trans_elephant', 'grab_dragon', 'atk_phoenix'];
    for (const id of ids) {
      if (this.player.pets.some((p) => p.defId === id)) continue;
      const def = getPetDef(id);
      if (!def) continue;
      this.player.pets.push({
        defId: def.id,
        name: def.name,
        type: def.type,
        level: Math.max(1, this.player.level),
        exp: 0,
        hp: def.hp,
        maxHp: def.hp,
        hunger: 100,
        active: false,
      });
    }
    // Activate Mount Qilin, Grab Dragon, Attack Phoenix!
    for (const p of this.player.pets) p.active = false;
    for (const id of ['mount_qilin', 'grab_dragon', 'atk_phoenix']) {
      const found = this.player.pets.find((p) => p.defId === id);
      if (found) found.active = true;
    }
    this.syncPetAllies();
    audioSys.play('levelup');
    this.addLog('🛠️ [DEV] Đã tặng Full 4 Thú Nuôi tối thượng (Kỳ Lân, Voi Chiến, Tiểu Kim Long, Phượng Hoàng)!', 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devMaxJobRank() {
    this.markDevTainted();
    if (this.player.job === 'none') this.player.job = 'trader';
    this.player.jobLevel = 7;
    this.player.jobExp = 0;
    this.player.hunterMedals += 50;
    this.player.arenaCoins += 200;
    audioSys.play('levelup');
    this.addLog('🛠️ [DEV] Đã nâng Hạng Nghề lên Cấp 7 tối đa (+50 Huy Chương & +200 Xu Đấu Trường)!', 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devSetTimeOfDay(hour: number) {
    if (!Number.isFinite(hour)) return;
    this.markDevTainted();
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.emitHud(true);
  }

  public devSetWeather(w: WeatherType | null) {
    this.markDevTainted();
    this.devCheats.weatherOverride = w;
    this.emitHud(true);
  }

  // Quests
  public acceptQuest(questId: string) {
    const def = QUEST_LIST.find((q) => q.id === questId);
    if (!def) return;
    if (this.player.level < def.minLevel) {
      this.addLog(`Cần Cấp ${def.minLevel} để nhận nhiệm vụ này!`, 'info');
      return;
    }
    const prev = this.player.quests[questId];
    this.player.quests[questId] = {
      questId,
      status: 'active',
      progress: def.objectiveType === 'collect_talisman' ? this.player.fgwTalismans.filter(Boolean).length : 0,
      timesCompleted: prev?.timesCompleted || 0,
    };
    this.addLog(`📜 Đã nhận nhiệm vụ: [${def.title}]!`, 'quest');
    this.emitHud();
  }

  public turnInQuest(questId: string) {
    const def = QUEST_LIST.find((q) => q.id === questId);
    const prog = this.player.quests[questId];
    if (!def || !prog || prog.status === 'turned_in' || prog.progress < def.requiredCount) return;

    this.grantExp(def.rewards.exp);
    this.player.gold += def.rewards.gold;
    const questSilk =
      def.category === 'fgw'
        ? 200
        : def.category === 'hwan'
          ? 120
          : def.category === 'main'
            ? 35
            : def.category === 'inventory'
              ? 30
              : 0;
    if (questSilk > 0) {
      this.player.silk += questSilk;
    }
    if (def.rewards.invSlots) {
      this.player.inventoryCapacity += def.rewards.invSlots;
      this.addLog(`🎒 Túi đồ mở rộng thêm +${def.rewards.invSlots} ô (Tổng: ${this.player.inventoryCapacity} ô)!`, 'rare');
    }
    if (def.rewards.hwanTitle) {
      this.player.hwanTitle = def.rewards.hwanTitle;
      const hw = HWAN_TITLES[def.rewards.hwanTitle];
      this.showBanner(`👑 PHONG TƯỚC DANH HIỆU HWAN: [${hw.name}]!`, hw.color);
    }
    if (def.rewards.luckyPowderCount) {
      addItemToInventory(this.player, createConsumable('lucky_powder', def.rewards.luckyPowderCount));
    }
    if (def.rewards.itemRarity) {
      const deg = def.rewards.itemDegree || getDegreeForLevel(this.player.level);
      const wt = this.player.equipment.weapon?.weaponType || 'blade';
      addItemToInventory(
        this.player,
        generateEquipmentItem({ degree: deg, slot: 'weapon', weaponType: wt, rarity: def.rewards.itemRarity })
      );
    }
    if (def.objectiveType === 'collect_talisman') {
      this.player.fgwTalismans = [false, false, false, false, false, false, false, false];
    }

    prog.timesCompleted += 1;
    if (def.category === 'repeatable' || def.category === 'fgw') {
      prog.status = 'active';
      prog.progress = 0;
    } else {
      prog.status = 'turned_in';
    }

    audioSys.play('levelup');
    this.addLog(
      `🎁 Đã trả nhiệm vụ [${def.title}] & nhận thưởng: +${def.rewards.exp.toLocaleString()} EXP, +${def.rewards.gold.toLocaleString()} Vàng${questSilk > 0 ? `, +${questSilk} Silk 💎` : ''}!`,
      'quest'
    );
    this.saveNow();
    this.emitHud(true);
  }

  private progressQuestsOnKill(m: MonsterEntity) {
    let anyQuestChanged = false;
    for (const q of QUEST_LIST) {
      const prog = this.player.quests[q.id];
      if (!prog || prog.status !== 'active') continue;
      let match = false;
      if (q.objectiveType === 'kill' && (q.targetId === '*' || q.targetId === m.templateId)) match = true;
      if (q.objectiveType === 'kill_boss' && q.targetId === m.templateId) match = true;
      if (q.objectiveType === 'kill_grade' && (m.grade === q.targetGrade || (q.targetGrade === 'giant' && m.grade === 'giant_party'))) {
        match = true;
      }
      if (match && prog.progress < q.requiredCount) {
        prog.progress += 1;
        anyQuestChanged = true;
        if (prog.progress >= q.requiredCount) {
          prog.status = 'completed';
          this.addLog(
            `📌 Đủ mục tiêu [${q.title}] (${prog.progress}/${q.requiredCount}) — CHƯA TRẢ! Mở bảng Nhiệm vụ [Q] bấm "Trả Nhiệm Vụ" để nhận thưởng.`,
            'quest'
          );
        }
      }
    }
    if (anyQuestChanged) {
      this.emitHud(true);
    }
  }

  private progressTradeQuest() {
    const prog = this.player.quests.rep_trade_run;
    if (prog && prog.status === 'active') {
      prog.progress = 1;
      prog.status = 'completed';
    }
  }

  private checkFgwCollectionQuest() {
    const count = this.player.fgwTalismans.filter(Boolean).length;
    if (!this.player.quests.fgw_collection) {
      this.player.quests.fgw_collection = { questId: 'fgw_collection', status: 'active', progress: count, timesCompleted: 0 };
    } else {
      this.player.quests.fgw_collection.progress = count;
      if (count >= 8) this.player.quests.fgw_collection.status = 'completed';
    }
  }

  // ==================== JOBS, PETS & ENDGAME LAUNCHERS ====================
  public handleJoinJob(job: JobType) {
    const res = joinJob(this.player, job);
    this.addLog(res.msg, res.ok ? 'rare' : 'info');
    this.emitHud();
    return res;
  }

  public launchTraderCaravan(origin: string, dest: string, stars: number, hunters: number) {
    const res = startTraderCaravan(this.player, origin, dest, stars, hunters);
    if (res.ok && res.caravan) {
      const originZone = getZoneById(origin);
      if (originZone && originZone.mapId !== this.player.currentMapId) {
        this.loadMapImmediate(originZone.mapId, this.player.x, this.player.y, false);
      }
      this.caravan = res.caravan;
      this.allies = this.allies.filter((a) => a.kind !== 'hunter_npc');
      if (res.hiredHunters) this.allies.push(...res.hiredHunters);
      this.navigateToZone(dest);
    }
    this.addLog(res.msg, res.ok ? 'rare' : 'info');
    this.emitHud();
    return res;
  }

  public launchHunterEscort(origin: string, dest: string, stars: number) {
    const res = startHunterEscortContract(this.player, origin, dest, stars);
    if (res.ok && res.caravan) {
      const originZone = getZoneById(origin);
      if (originZone && originZone.mapId !== this.player.currentMapId) {
        this.loadMapImmediate(originZone.mapId, this.player.x, this.player.y, false);
      }
      this.caravan = res.caravan;
      this.navigateToZone(dest);
    }
    this.addLog(res.msg, res.ok ? 'rare' : 'info');
    this.emitHud();
    return res;
  }

  public launchThiefRaid(stars: number) {
    const res = startThiefRaid(this.player, stars);
    if (res.ok && res.caravan) {
      if (this.player.currentMapId !== 'map_donwhang') {
        this.loadMapImmediate('map_donwhang', this.player.x, this.player.y, false);
      }
      this.caravan = res.caravan;
      if (res.escortDefenders) this.worldMonsters.push(...res.escortDefenders);
    }
    this.addLog(res.msg, res.ok ? 'rare' : 'info');
    this.emitHud();
    return res;
  }

  public buyPet(defId: string): { ok: boolean; msg: string } {
    const def = getPetDef(defId);
    if (!def) return { ok: false, msg: 'Thú nuôi không tồn tại.' };
    if (this.player.level < def.levelReq) return { ok: false, msg: `Cần Cấp ${def.levelReq}!` };
    if (this.player.gold < def.price) return { ok: false, msg: `Thiếu Vàng (cần ${def.price.toLocaleString()})!` };
    if (this.player.pets.some((p) => p.defId === defId)) return { ok: false, msg: 'Bạn đã sở hữu thú nuôi này rồi!' };

    this.player.gold -= def.price;
    this.player.pets.push({
      defId: def.id,
      name: def.name,
      type: def.type,
      level: Math.min(this.player.level, Math.max(1, def.levelReq)),
      exp: 0,
      hp: def.hp,
      maxHp: def.hp,
      hunger: 100,
      active: false,
    });
    this.togglePetActive(def.id);
    this.addLog(`🐾 Đã mua [${def.name}] thành công!`, 'rare');
    this.emitHud();
    return { ok: true, msg: `Đã mua ${def.name}!` };
  }

  public togglePetActive(defId: string) {
    const target = this.player.pets.find((p) => p.defId === defId);
    if (!target) return;
    const willActivate = !target.active;
    // Only 1 active pet per type (mount & transport share riding slot)
    for (const p of this.player.pets) {
      if (p.type === target.type || ((target.type === 'mount' || target.type === 'transport') && (p.type === 'mount' || p.type === 'transport'))) {
        p.active = false;
      }
    }
    target.active = willActivate;
    this.syncPetAllies();
    this.emitHud();
  }

  public launchFgw(star: number) {
    if (this.instance.type !== 'world') {
      return { ok: false, msg: 'Hãy thoát khỏi phó bản hiện tại trước khi mở Thế Giới Lãng Quên!' };
    }
    const res = startFgwDungeon(this.player, star);
    if (res.ok && res.instance && res.mobs) {
      this.clearTransientBuffsOnTeleport();
      this.instance = res.instance;
      this.instanceMonsters = res.mobs;
      this.drops = [];
      this.targetId = null;
      this.autoAttackTargetId = null;
      this.hoveredMonsterId = null;
      this.player.x = 900;
      this.player.y = 980;
      this.cameraX = 900;
      this.cameraY = 980;
      this.path = [];
      this.showBanner(`🌀 ${res.instance.name} — Ải 1/4!`, '#c084fc');
    }
    this.addLog(res.msg, res.ok ? 'boss' : 'info');
    this.emitHud(true);
    return res;
  }

  public launchArena(mode: '1v1' | '4v4') {
    this.clearTransientBuffsOnTeleport();
    const res = startBattleArena(this.player, mode);
    this.instance = res.instance;
    this.instanceMonsters = res.enemies;
    this.allies = this.allies.filter((a) => a.kind !== 'arena_ally');
    this.allies.push(...res.allies);
    this.player.x = 480;
    this.player.y = 700;
    this.path = [];
    this.showBanner(`⚔️ ĐẤU TRƯỜNG TỶ VÕ (${mode.toUpperCase()}) BẮT ĐẦU!`, '#fbbf24');
    this.emitHud();
  }

  public launchFortress(townId: string) {
    const res = startFortressSiege(this.player, townId);
    if (res.ok && res.instance && res.targets) {
      this.clearTransientBuffsOnTeleport();
      this.instance = res.instance;
      this.instanceMonsters = res.targets;
      this.allies = this.allies.filter((a) => a.kind !== 'guild_mate');
      if (res.guildMates) this.allies.push(...res.guildMates);
      this.player.x = 460;
      this.player.y = 700;
      this.path = [];
      this.showBanner(`🏰 CÔNG THÀNH CHIẾN BẮT ĐẦU!`, '#f97316');
    }
    this.addLog(res.msg, res.ok ? 'boss' : 'info');
    this.emitHud();
    return res;
  }

  public claimFortressTax(): number {
    const amt = computeAvailableFortressTax(this.player);
    if (amt <= 0) return 0;
    const silkTax = Math.max(20, Math.min(120, Math.floor(amt / 4000)));
    this.player.gold += amt;
    this.player.silk += silkTax;
    this.player.fortress.accumulatedTax = 0;
    this.player.fortress.lastTaxClaimTime = Date.now();
    this.addLog(`💰 Đã thu thuế Pháo Đài: +${amt.toLocaleString()} Vàng & +${silkTax} Silk 💎!`, 'rare');
    audioSys.play('rare_drop');
    this.saveNow();
    this.emitHud();
    return amt;
  }

  // ==================== F10 VIP ITEM MALL, DEVIL SPIRIT, REVERSE SCROLL & MAGIC POP ====================
  public activateDevilSpirit(): boolean {
    const dev = this.player.equipment.devil_spirit;
    if (!dev) {
      this.addLog('Bạn cần trang bị Linh Hồn Ác Quỷ (Devil Spirit) tại ô (C) trước!', 'info');
      return false;
    }
    if (this.player.devilSpiritActive) return false;
    if (!this.devCheats.noCooldown && this.player.devilSpiritCd > 0) {
      this.addLog(`Biến hình Devil Spirit đang hồi chiêu (${Math.ceil(this.player.devilSpiritCd)}s)!`, 'info');
      return false;
    }
    const isS = dev.devilGrade === 'S';
    this.player.devilSpiritActive = true;
    this.player.devilSpiritTimer = 60;
    this.player.devilSpiritCd = this.devCheats.noCooldown ? 0 : 240;
    this.vfx.spawnBurst(this.player.x, this.player.y, isS ? '#c026d3' : '#ef4444', 36, 240);
    this.vfx.spawnRing(this.player.x, this.player.y, 95, isS ? '#e879f9' : '#f87171');
    this.vfx.triggerShake(8, 0.25);
    audioSys.play('zerk');
    this.addLog(
      `😈 BIẾN HÌNH LINH HỒN ÁC QUỶ (${isS ? 'Grade S' : 'Grade A'} +${dev.plus || 0}) trong 60s! (+20%+ Công, Tốc chạy & Tốc đánh — cộng dồn Zerk!)`,
      'boss'
    );
    this.emitHud();
    return true;
  }

  public exchangeGoldToSilk(silkAmount: number): { ok: boolean; msg: string } {
    const qty = Math.max(1, Math.floor(silkAmount));
    const goldCost = qty * 5000; // 50,000 Gold = 10 Silk
    if (this.player.gold < goldCost) {
      return { ok: false, msg: `Cần ${goldCost.toLocaleString()} Vàng để đổi ${qty} Silk!` };
    }
    this.player.gold -= goldCost;
    this.player.silk += qty;
    audioSys.play('rare_drop');
    this.addLog(`💎 Quy đổi Thương Nhân Tơ Lụa: -${goldCost.toLocaleString()} Vàng → +${qty.toLocaleString()} Silk!`, 'rare');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: `Đã đổi thành công +${qty.toLocaleString()} Silk!` };
  }

  public buyVipListing(listingId: string, qty = 1): { ok: boolean; msg: string } {
    const listing = VIP_SHOP_CATALOG.find((l) => l.id === listingId);
    if (!listing) return { ok: false, msg: 'Vật phẩm F10 không tồn tại!' };
    const count = listing.allowQuantity ? Math.max(1, Math.min(20, Math.floor(qty))) : 1;
    const totalCost = listing.priceSilk * count;
    if (this.player.silk < totalCost) {
      return { ok: false, msg: `Không đủ Silk! Cần ${totalCost.toLocaleString()} Silk (hiện có ${this.player.silk.toLocaleString()}).` };
    }
    this.player.silk -= totalCost;
    const built = listing.buildItems(count, this.player.level);
    for (const it of built) {
      if (it.stackable) {
        const ex = this.player.vipStorage.find((s) => s.templateId === it.templateId && s.quantity < s.maxStack);
        if (ex) {
          ex.quantity += it.quantity;
          continue;
        }
      }
      this.player.vipStorage.push(it);
    }
    audioSys.play('rare_drop');
    this.addLog(`💎 Mua thành công [${listing.name}]${count > 1 ? ` ×${count}` : ''} (-${totalCost} Silk) → Đã gửi vào Hộp Quà F10!`, 'rare');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: `Đã mua [${listing.name}] → vào Hộp Quà F10 bên phải!` };
  }

  public claimVipStorageItem(uid: string): { ok: boolean; msg: string } {
    const idx = this.player.vipStorage.findIndex((i) => i.uid === uid);
    if (idx === -1) return { ok: false, msg: 'Không tìm thấy vật phẩm trong Hộp Quà.' };
    const item = this.player.vipStorage[idx];
    if (!addItemToInventory(this.player, item, true)) {
      return { ok: false, msg: 'Túi đồ đã đầy! Hãy dọn bớt đồ hoặc mở rộng túi.' };
    }
    this.player.vipStorage.splice(idx, 1);
    audioSys.play('pickup');
    this.addLog(`🎁 Đã nhận [${item.name}] từ Hộp Quà F10 vào Túi đồ!`, 'loot');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: `Đã nhận ${item.name}!` };
  }

  public claimAllVipStorage(): { ok: boolean; count: number; msg: string } {
    let count = 0;
    for (let i = this.player.vipStorage.length - 1; i >= 0; i--) {
      const it = this.player.vipStorage[i];
      if (addItemToInventory(this.player, it, true)) {
        this.player.vipStorage.splice(i, 1);
        count++;
      }
    }
    if (count > 0) {
      audioSys.play('levelup');
      this.addLog(`🎁 Đã nhận ${count} vật phẩm từ Hộp Quà F10 vào Túi đồ!`, 'rare');
      this.saveNow();
      this.emitHud();
      return { ok: true, count, msg: `Đã nhận ${count} vật phẩm!` };
    }
    return { ok: false, count: 0, msg: this.player.vipStorage.length === 0 ? 'Hộp Quà đang trống.' : 'Túi đồ đã đầy!' };
  }

  public playMagicPop(): { ok: boolean; msg: string; reward?: MagicPopReward; pity: number } {
    if (!consumeStackItem(this.player, 'magic_pop_card', 1)) {
      return { ok: false, msg: 'Cần ít nhất 1 Thẻ Magic Pop trong Túi đồ (nhớ nhận từ Hộp Quà F10 trước!).', pity: this.player.magicPopPity };
    }
    const nextPity = (this.player.magicPopPity || 0) + 1;
    const guaranteed = nextPity >= 20;
    const reward = rollMagicPopReward(this.player.level, guaranteed);
    this.player.magicPopPity = reward.isJackpot ? 0 : nextPity;

    for (const it of reward.items) {
      this.player.vipStorage.push(it);
    }

    if (reward.isJackpot) {
      this.showBanner(`🎉 MAGIC POP NỔ HŨ! [${this.player.name}] nhận ${reward.label}`, '#fbbf24');
      audioSys.play('levelup');
    } else {
      audioSys.play('rare_drop');
    }
    this.addLog(`🎴 Magic Pop: ${reward.label} (đã gửi vào Hộp Quà F10)!`, 'rare');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: reward.label, reward, pity: this.player.magicPopPity };
  }

  public useReverseScrollTo(mode: 'death' | 'recall' | 'waypoint', wpIndex?: number): { ok: boolean; msg: string } {
    let dest: { mapId: MapId; x: number; y: number; label: string } | null = null;
    if (mode === 'death') {
      if (!this.player.lastDeathPos) return { ok: false, msg: 'Chưa có tọa độ tử trận nào!' };
      dest = {
        mapId: this.player.lastDeathPos.mapId || this.player.currentMapId,
        x: this.player.lastDeathPos.x,
        y: this.player.lastDeathPos.y,
        label: `Nơi tử trận (${this.player.lastDeathPos.zoneName})`,
      };
    } else if (mode === 'recall') {
      if (!this.player.lastRecallPos) return { ok: false, msg: 'Chưa có tọa độ dùng Giấy Về Thành trước đó!' };
      dest = {
        mapId: this.player.lastRecallPos.mapId || this.player.currentMapId,
        x: this.player.lastRecallPos.x,
        y: this.player.lastRecallPos.y,
        label: `Chỗ Recall trước (${this.player.lastRecallPos.zoneName})`,
      };
    } else if (mode === 'waypoint' && wpIndex !== undefined) {
      const wp = this.player.customWaypoints[wpIndex];
      if (!wp) return { ok: false, msg: 'Điểm đánh dấu không tồn tại!' };
      dest = {
        mapId: wp.mapId || this.player.currentMapId,
        x: wp.x,
        y: wp.y,
        label: `${wp.name} (${wp.zoneName})`,
      };
    }
    if (!dest) return { ok: false, msg: 'Điểm đến không hợp lệ.' };

    if (!consumeStackItem(this.player, 'vip_reverse_scroll', 1)) {
      return { ok: false, msg: 'Hết Giấy Dịch Chuyển Ngược (Reverse Return Scroll)!' };
    }
    if (this.instance.type !== 'world') this.exitInstance(false);
    if (dest.mapId !== this.player.currentMapId) {
      this.loadMapImmediate(dest.mapId, dest.x, dest.y, false);
    } else {
      this.clearTransientBuffsOnTeleport();
      this.player.x = dest.x;
      this.player.y = dest.y;
      this.path = [];
      this.player.returnCastTimer = 0;
    }
    this.vfx.spawnRing(dest.x, dest.y, 90, '#c084fc');
    this.vfx.spawnBurst(dest.x, dest.y, '#e879f9', 24, 175);
    audioSys.play('heal');
    this.addLog(`🌀 Dịch chuyển tức thì (0s) bằng Reverse Scroll tới: ${dest.label}!`, 'rare');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: `Đã dịch chuyển tới ${dest.label}!` };
  }

  public saveCustomWaypoint(name: string): { ok: boolean; msg: string } {
    if (this.instance.type !== 'world') {
      return { ok: false, msg: 'Chỉ có thể lưu tọa độ ở bản đồ Thế Giới Mở!' };
    }
    if (this.player.customWaypoints.length >= 5) {
      return { ok: false, msg: 'Đã đạt tối đa 5 Điểm Đánh Dấu! Hãy xóa bớt 1 điểm cũ.' };
    }
    const curZ = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    const clean = name.trim() || `Bãi Train ${curZ.shortName}`;
    this.player.customWaypoints.push({
      name: clean,
      mapId: this.player.currentMapId,
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      zoneName: curZ.shortName,
    });
    audioSys.play('click');
    this.saveNow();
    this.emitHud();
    return { ok: true, msg: `Đã lưu tọa độ [${clean}]!` };
  }

  public deleteCustomWaypoint(idx: number) {
    if (idx < 0 || idx >= this.player.customWaypoints.length) return;
    this.player.customWaypoints.splice(idx, 1);
    this.saveNow();
    this.emitHud();
  }

  public devAddSilk(amount: number) {
    this.markDevTainted();
    this.player.silk += amount;
    audioSys.play('rare_drop');
    this.addLog(`🛠️ [DEV] +${amount.toLocaleString()} Silk (Lụa) VIP!`, 'rare');
    this.saveNow();
    this.emitHud();
  }

  public devAddMagicPopCards(count: number) {
    this.markDevTainted();
    addItemToInventory(this.player, createVipItem('magic_pop_card', count), true);
    audioSys.play('rare_drop');
    this.addLog(`🛠️ [DEV] Đã tặng +${count} Thẻ Magic Pop vào Túi đồ!`, 'rare');
    this.saveNow();
    this.emitHud();
  }

  // ==================== SAVE / SNAPSHOT / LOGS ====================
  public buildSavePayload(): SaveDataV1 {
    return {
      version: 1,
      savedAt: Date.now(),
      isDevSave: this.isDevSession,
      player: this.player,
      autoBot: this.autoBot,
      settings: this.settings,
    };
  }

  public async saveNow() {
    const slot = this.isDevSession ? 'dev' : 'main';
    await saveGameOffline(this.buildSavePayload(), slot);
  }

  public addLog(text: string, type: CombatLogEntry['type'] = 'info') {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    this.logs.unshift({
      id: `${Date.now()}_${Math.random()}`,
      time: `${hh}:${mm}:${ss}`,
      text,
      type,
    });
    if (this.logs.length > 60) this.logs.length = 60;
  }

  public showBanner(text: string, color = '#fbbf24') {
    this.globalBanner = { text, color, timer: 6 };
  }

  public getUniqueStatuses(): UniqueBossStatus[] {
    const now = Date.now();
    return UNIQUE_BOSS_TEMPLATES.map((tpl) => {
      const liveEnt = this.worldMonsters.find((m) => m.templateId === tpl.id && !m.dead);
      const anyEnt = liveEnt || this.worldMonsters.find((m) => m.templateId === tpl.id);
      const off = BOSS_SPAWN_OFFSETS[tpl.id] || { zoneId: tpl.zoneIds[0], rx: 0.5, ry: 0.5 };
      const z = getZoneById(off.zoneId);
      const mapId: MapId = z ? z.mapId : 'map_jangan';
      const bx = anyEnt ? anyEnt.x : z ? z.x + z.width * off.rx : 3500;
      const by = anyEnt ? anyEnt.y : z ? z.y + z.height * off.ry : 3500;

      let alive: boolean;
      let respawnTimestamp: number;
      if (liveEnt) {
        alive = true;
        respawnTimestamp = now;
      } else if (anyEnt) {
        alive = false;
        respawnTimestamp = now + Math.max(1, anyEnt.respawnTimer) * 1000;
      } else {
        const scheduled = this.bossRespawnAt.get(tpl.id);
        if (scheduled === undefined) {
          respawnTimestamp = now + (tpl.respawnSeconds || 210) * 1000;
          this.bossRespawnAt.set(tpl.id, respawnTimestamp);
          alive = false;
        } else {
          respawnTimestamp = scheduled;
          alive = scheduled <= now;
        }
      }

      const log = this.player.uniqueKillLog[tpl.id];
      return {
        templateId: tpl.id,
        name: tpl.name,
        level: tpl.level,
        mapId,
        zoneId: off.zoneId,
        zoneName: z ? `${getMapScene(mapId).shortName} — ${z.shortName}` : off.zoneId,
        alive,
        respawnAt: respawnTimestamp,
        x: bx,
        y: by,
        killCount: log?.count || 0,
        lastKilledAt: log?.lastTime,
      };
    });
  }

  private computeModalSignature(stats: ComputedStats): string {
    const p = this.player;
    const eqSig = Object.entries(p.equipment)
      .map(([k, v]) => (v ? `${k}:${v.uid}:${v.plus || 0}:${v.durability || 0}` : ''))
      .join(',');
    const invQtySum = p.inventory.reduce((s, i) => s + (i.quantity || 1), 0);
    const vipQtySum = p.vipStorage.reduce((s, i) => s + (i.quantity || 1), 0);
    const questSig = Object.values(p.quests)
      .map((q) => `${q.questId}:${q.status}:${q.progress}`)
      .join(',');
    const skillSig = Object.entries(p.skills)
      .map(([k, r]) => `${k}:${r}`)
      .join(',');
    const bossKillSum = Object.values(p.uniqueKillLog || {}).reduce((s, v) => s + (v?.count || 0), 0);
    return [
      p.level,
      p.race,
      p.difficulty || 'normal',
      p.gold,
      p.silk,
      p.str,
      p.int,
      p.statPoints,
      stats.maxHp,
      stats.maxMp,
      stats.currentMasterySum,
      p.inventory.length,
      invQtySum,
      p.inventoryCapacity,
      p.storage.length,
      p.vipStorage.length,
      vipQtySum,
      p.pets.length,
      p.pets.filter((pt) => pt.active).length,
      p.arenaCoins,
      p.hunterMedals,
      p.hwanTitle,
      p.job,
      p.jobLevel,
      p.magicPopPity,
      bossKillSum,
      p.currentMapId,
      p.homeTownId,
      p.unlockedMaps.length,
      p.customWaypoints.length,
      p.hideAvatar ? 1 : 0,
      this.instance.type,
      this.instance.wave,
      this.autoBot.enabled ? 1 : 0,
      this.autoBot.autoHpEnabled ? 1 : 0,
      this.autoBot.hpPotThreshold,
      this.autoBot.autoMpEnabled ? 1 : 0,
      this.autoBot.mpPotThreshold,
      this.isDevSession ? 1 : 0,
      this.devCheats.godMode ? 1 : 0,
      this.devCheats.oneHitKill ? 1 : 0,
      this.devCheats.noCooldown ? 1 : 0,
      this.devCheats.speedMult,
      this.devCheats.weatherOverride || '',
      Math.floor(this.timeOfDay),
      eqSig,
      skillSig,
      questSig,
    ].join('|');
  }

  public emitHud(forceModalUpdate = true) {
    if (!this.onHudUpdate && !this.onModalUpdate) return;
    const stats = computePlayerStats(this.player);
    const zone = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    const nearbyNpc =
      this.instance.type === 'world' ? getNearestNpc(this.player.x, this.player.y, 165, this.player.currentMapId) : null;
    const selTarget = this.getSelectedTarget();
    const modalSig = this.computeModalSignature(stats);
    const modalDirty = forceModalUpdate || modalSig !== this.lastModalSig;
    if (modalDirty) {
      this.lastModalSig = modalSig;
      this.uiVersion += 1;
    }

    const snap: HudSnapshot = {
      player: {
        ...this.player,
        equipment: { ...this.player.equipment },
        inventory: [...this.player.inventory],
        storage: [...this.player.storage],
        petStorage: [...this.player.petStorage],
        vipStorage: [...this.player.vipStorage],
        buffs: [...this.player.buffs],
        activeVipBuffs: [...this.player.activeVipBuffs],
        statuses: [...this.player.statuses],
        quests: Object.fromEntries(
          Object.entries(this.player.quests).map(([k, v]) => [k, { ...v }])
        ),
      },
      stats,
      currentMapId: this.player.currentMapId,
      zone,
      target: selTarget ? { ...selTarget, statuses: selTarget.statuses.map((s) => ({ ...s })) } : null,
      autoBot: { ...this.autoBot },
      botStage: this.botStage,
      logs: [...this.logs],
      globalBanner: this.globalBanner ? { text: this.globalBanner.text, color: this.globalBanner.color } : null,
      mapTransition: this.mapTransition
        ? { title: this.mapTransition.title, subtitle: this.mapTransition.subtitle, alpha: this.mapTransition.alpha }
        : null,
      uniqueStatuses: this.getUniqueStatuses(),
      timeOfDay: this.timeOfDay,
      caravan: this.caravan ? { ...this.caravan } : null,
      instance: { ...this.instance },
      nearbyNpc,
      fps: this.fps,
      lastAssignedSlot: this.lastAssignedSlot && Date.now() - this.lastAssignedSlot.at < 1000 ? this.lastAssignedSlot : null,
      autoAttackTargetId: this.autoAttackTargetId,
      potionCooldowns: getPotionCooldownState(this.player),
      devCheats: { ...this.devCheats },
      isDevSession: this.isDevSession,
      uiVersion: this.uiVersion,
    };

    this.onHudUpdate?.(snap);
    if (modalDirty) {
      this.onModalUpdate?.(snap);
    }
  }

  private render() {
    if (!this.ctx || !this.canvas) return;
    const w = this.viewportWidth;
    const h = this.viewportHeight;
    const zone = getZoneAt(this.player.x, this.player.y, this.player.currentMapId);
    renderGameCanvas(this.ctx, w, h, {
      player: this.player,
      playerMoving: this.playerMoving,
      playerAttackAnim: this.playerAttackAnim,
      activeCast: this.activeCast
        ? {
            progress: Math.min(1, Math.max(0, this.activeCast.elapsed / Math.max(0.05, this.activeCast.duration))),
            element: this.activeCast.element,
            style: this.activeCast.castStyle,
            dragonElement: this.activeCast.dragonElement,
            color: this.activeCast.color,
          }
        : null,
      castRelease: this.castRelease
        ? {
            style: this.castRelease.style,
            progress: Math.min(1, Math.max(0, this.castRelease.elapsed / Math.max(0.05, this.castRelease.duration))),
            color: this.castRelease.color,
            angle: this.castRelease.angle,
          }
        : null,
      monsters: this.activeMonsters,
      allies: this.allies,
      drops: this.drops,
      caravan: this.caravan,
      targetId: this.targetId,
      hoveredMonsterId: this.hoveredMonsterId,
      hoveredDropId: this.hoveredDropId,
      showDropLabels: this.keys.has('alt'),
      vfx: this.vfx,
      autoBot: this.autoBot,
      timeOfDay: this.timeOfDay,
      weather: this.devCheats.weatherOverride || zone.weather,
      zoneId: zone.id,
      instance: this.instance,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      cameraZoom: this.getEffectiveCameraZoom(),
      time: this.elapsedTime,
      quality: this.settings.graphicsQuality,
      moveMarker: this.moveMarker,
    });
  }
}
