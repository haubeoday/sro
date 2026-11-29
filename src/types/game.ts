export type Race = 'chinese' | 'european';
export type GameDifficulty = 'easy' | 'normal' | 'hard';

export type ArmorClass = 'armor' | 'protector' | 'garment';

export type WeaponType =
  | 'sword'
  | 'blade'
  | 'spear'
  | 'glaive'
  | 'bow'
  | 'twohand'
  | 'dagger'
  | 'crossbow'
  | 'staff'
  | 'warlock_rod'
  | 'cleric_rod'
  | 'harp';

export type EquipSlot =
  | 'weapon'
  | 'shield'
  | 'head'
  | 'chest'
  | 'shoulder'
  | 'legs'
  | 'hands'
  | 'feet'
  | 'ring1'
  | 'ring2'
  | 'necklace'
  | 'earring'
  | 'talisman'
  | 'avatar_hat'
  | 'avatar_dress'
  | 'avatar_attach'
  | 'devil_spirit'
  | 'job_suit';

export type ItemRarity = 'normal' | 'magic' | 'sos' | 'som' | 'sun';

export type ItemCategory =
  | 'equipment'
  | 'potion_hp'
  | 'potion_mp'
  | 'universal_pill'
  | 'return_scroll'
  | 'stat_reset'
  | 'elixir'
  | 'lucky_powder'
  | 'adv_elixir'
  | 'magic_stone'
  | 'attr_stone'
  | 'tablet'
  | 'element'
  | 'trade_good'
  | 'pet_food'
  | 'pet_potion'
  | 'dimension_hole'
  | 'fgw_talisman'
  | 'arena_coin'
  | 'hunter_medal'
  | 'quest_item'
  | 'vip_buff'
  | 'vip_lucky_powder'
  | 'repair_hammer'
  | 'reverse_scroll'
  | 'resurrect_scroll'
  | 'inv_expand_card'
  | 'storage_expand_card'
  | 'fgw_reset_scroll'
  | 'magic_pop_card'
  | 'devil_stone'
  | 'pet_revive_elixir'
  | 'zerk_potion'
  | 'vip_pet_egg'
  | 'misc';

export type ElixirTarget = 'weapon' | 'armor' | 'shield' | 'accessory';
export type ElementType = 'water' | 'fire' | 'earth' | 'wind';

export interface BlueStats {
  str?: number;
  int?: number;
  hp?: number;
  mp?: number;
  lucky?: number; // % tăng tỉ lệ đập đồ
  steady?: number;
  immortal?: number; // số lần bảo vệ không vỡ đồ khi đập +5+
  astral?: number; // số lần bảo vệ rớt về +4
  resistCold?: number;
  resistFire?: number;
  resistLightning?: number;
  resistPoison?: number;
  critBonus?: number;
  damagePct?: number;
}

export interface ItemInstance {
  uid: string;
  templateId: string;
  name: string;
  category: ItemCategory;
  icon: string;
  description: string;
  degree: number; // 1..12
  levelReq: number;
  rarity: ItemRarity;
  stackable: boolean;
  quantity: number;
  maxStack: number;
  sellPrice: number;
  buyPrice: number;
  // Equipment specific
  slot?: EquipSlot;
  weaponType?: WeaponType;
  armorClass?: ArmorClass;
  plus?: number; // 0..15
  advElixirUsed?: boolean;
  whitePercent?: number; // 0..100
  phyAtkMin?: number;
  phyAtkMax?: number;
  magAtkMin?: number;
  magAtkMax?: number;
  phyDef?: number;
  magDef?: number;
  critRate?: number;
  blockRate?: number;
  parryRate?: number;
  durability?: number;
  maxDurability?: number;
  blueStats?: BlueStats;
  // Consumable / Alchemy specific
  healAmount?: number;
  elixirTarget?: ElixirTarget;
  advPlus?: number; // +1 or +2
  stoneStat?: keyof BlueStats;
  stoneValue?: number;
  elementType?: ElementType;
  tabletStoneStat?: keyof BlueStats;
  fgwStar?: number;
  fgwTalismanIndex?: number; // 0..7
  tradeOriginTown?: string;
  // VIP F10 specific
  avatarStyle?: 'dragon' | 'angel' | 'demon' | 'wuxia' | 'persian';
  devilGrade?: 'A' | 'S';
  vipBuffId?: string;
  vipPetDefId?: string;
  expandSlots?: number;
}

export interface ActiveVipBuff {
  id: string;
  name: string;
  icon: string;
  duration: number; // seconds
  maxDuration: number;
  effects: {
    expPct?: number;
    phyAtkPct?: number;
    magAtkPct?: number;
    phyDefPct?: number;
    magDefPct?: number;
    dmgReducePct?: number;
    hpMpPct?: number;
    strAdd?: number;
    intAdd?: number;
    alchemyLuck?: number;
    zerkRatePct?: number;
  };
}

export interface CustomWaypoint {
  name: string;
  mapId?: MapId;
  x: number;
  y: number;
  zoneName: string;
}

export type MasteryId =
  // Chinese Weapon
  | 'bicheon'
  | 'heuksal'
  | 'pacheon'
  // Chinese Force
  | 'fire'
  | 'lightning'
  | 'cold'
  | 'force'
  // European Classes
  | 'warrior'
  | 'rogue'
  | 'wizard'
  | 'warlock'
  | 'cleric'
  | 'bard';

export type SkillKind = 'attack' | 'aoe' | 'nuke' | 'imbue' | 'buff' | 'debuff' | 'heal' | 'summon' | 'dash' | 'passive';
export type ImbueElement = 'fire' | 'lightning' | 'cold' | 'poison' | null;

export type StatusEffectType =
  | 'burn'
  | 'frostbite'
  | 'freeze'
  | 'shock'
  | 'bleed'
  | 'stun'
  | 'knockdown'
  | 'poison'
  | 'weaken_atk'
  | 'weaken_def'
  | 'weaken_hp'
  | 'slow_all'
  | 'stealth'
  | 'sleep'
  | 'petrify';

export interface ActiveStatusEffect {
  type: StatusEffectType;
  duration: number;
  maxDuration: number;
  power: number;
  sourceId?: string;
}

export interface ActiveBuff {
  skillId: string;
  name: string;
  icon: string;
  duration: number;
  maxDuration: number;
  effects: {
    phyAtkPct?: number;
    magAtkPct?: number;
    phyDefAdd?: number;
    magDefAdd?: number;
    magDmgReducePct?: number;
    allDmgReducePct?: number;
    hpMaxPctMod?: number; // e.g. -50 for Wizard Life Control
    defPctMod?: number; // e.g. -35 for Rogue Crossbow Extreme
    reflectPct?: number; // e.g. 35 for Warlock Reflect
    antiAggro?: boolean; // Bard Noise prevents normal mob aggro
    stealthBonusPct?: number; // e.g. 60 (+60% first hit breaking stealth)
    blockAdd?: number;
    parryAdd?: number;
    speedPct?: number;
    statusResistPct?: number;
    snowShieldPct?: number;
    stealth?: boolean;
    hpRegenPerSec?: number;
    mpRegenPerSec?: number;
    critAdd?: number;
    fireWallHp?: number;
  };
}

export interface SkillDef {
  id: string;
  name: string;
  mastery: MasteryId;
  race: Race;
  kind: SkillKind;
  description: string;
  icon: string;
  reqMasteryLevel: number;
  maxRank: number;
  spCostBase: number;
  mpCostBase: number;
  castTime?: number; // seconds to channel before firing
  cooldown: number; // seconds
  range: number; // pixels
  aoeRadius?: number;
  hits?: number;
  damageType?: 'physical' | 'magical' | 'hybrid';
  powerPct?: number; // % of base atk
  flatPower?: number;
  weaponReq?: WeaponType[];
  requireShield?: boolean;
  imbueElement?: ImbueElement;
  duration?: number;
  statusEffect?: {
    type: StatusEffectType;
    chance: number;
    duration: number;
    power: number;
  };
  knockback?: number;
  bonusVsKnockdown?: number; // e.g. 0.6 (+60%)
  chainCount?: number;
  lifestealPct?: number; // e.g. 35 (Warlock Vampire Touch)
  sacrificeHpPct?: number; // e.g. 70 (Cleric Offering sacrifices 70% current HP)
  buffEffects?: ActiveBuff['effects'];
  passiveBonus?: {
    blockAdd?: number;
    hpPct?: number;
    rangeAdd?: number;
    critDmgPct?: number;
    phyAtkPct?: number;
    parryAdd?: number;
    phyDefAdd?: number;
    magDefAdd?: number;
    mpPct?: number;
    magAtkPct?: number;
    speedPct?: number;
    cdReducePct?: number;
    healPowerPct?: number;
  };
  minIntForHighRank?: number;
  vfxColor?: string;
}

export type MonsterGrade =
  | 'general'
  | 'champion'
  | 'giant'
  | 'party'
  | 'giant_party'
  | 'elite'
  | 'unique';

export type WeatherType = 'clear' | 'rain' | 'sandstorm' | 'snow' | 'purple_mist';

export type BiomeType =
  | 'town_jangan'
  | 'plains'
  | 'tomb_ruins'
  | 'town_donwhang'
  | 'desert'
  | 'cave_stone'
  | 'town_hotan'
  | 'oasis_jungle'
  | 'snow_mountain'
  | 'town_taklamakan'
  | 'deep_desert'
  | 'roc_mountain'
  | 'town_qin_tomb'
  | 'qin_tomb'
  | 'samarkand'
  | 'thief_town';

export type MapId =
  | 'map_jangan'
  | 'map_donwhang'
  | 'map_hotan'
  | 'map_taklamakan'
  | 'map_qintomb'
  | 'map_samarkand';

export type MapBorderStyle =
  | 'river_forest'
  | 'desert_canyon'
  | 'snow_peaks'
  | 'deep_canyon'
  | 'tomb_walls'
  | 'sand_sea';

export interface MapPortalDef {
  id: string;
  fromMapId: MapId;
  toMapId: MapId;
  name: string;
  npcName: string;
  npcTitle: string;
  structureKind: 'ferry_dock' | 'mountain_gate' | 'desert_outpost' | 'tomb_gate' | 'western_port';
  x: number;
  y: number;
  destX: number;
  destY: number;
  costGold: number;
  reqLevel: number;
  travelTitle: string;
  arrivalBanner: string;
}

export interface WorldZone {
  id: string; // T1..T6, K1..K25, THIEF
  mapId: MapId;
  name: string;
  shortName: string;
  isTown: boolean;
  isSafe: boolean;
  minLevel: number;
  maxLevel: number;
  x: number;
  y: number;
  width: number;
  height: number;
  biome: BiomeType;
  weather: WeatherType;
  color: string;
  description: string;
  monsterTemplateIds: string[];
  bossId?: string;
  teleportCost?: number;
}

export interface MapSceneDef {
  id: MapId;
  townId: string;
  name: string;
  shortName: string;
  levelRange: string;
  minLevel: number;
  maxLevel: number;
  width: number;
  height: number;
  borderStyle: MapBorderStyle;
  baseColor: string;
  atlasX: number;
  atlasY: number;
  description: string;
  zones: WorldZone[];
  roads: { from: { x: number; y: number }; to: { x: number; y: number }; isTradeRoute?: boolean }[];
}

export type NpcRole =
  | 'weapon'
  | 'armor'
  | 'potion'
  | 'grocery'
  | 'storage'
  | 'skill_master'
  | 'teleport'
  | 'job_guild'
  | 'quest'
  | 'endgame'
  | 'thief_fence'
  | 'transfer';

export interface NpcDef {
  id: string;
  mapId: MapId;
  name: string;
  title: string;
  townId: string;
  role: NpcRole;
  x: number;
  y: number;
  color: string;
  greeting: string;
  transferPortalId?: string;
}

export interface MonsterTemplate {
  id: string;
  name: string;
  level: number;
  zoneIds: string[];
  isUnique?: boolean;
  uniqueCode?: string;
  color: string;
  accentColor: string;
  shape:
    | 'slime'
    | 'beast'
    | 'bandit'
    | 'skeleton'
    | 'golem'
    | 'spider'
    | 'yeti'
    | 'serpent'
    | 'dragon'
    | 'bird'
    | 'boss_humanoid'
    | 'wasp'
    | 'ghost'
    | 'flower'
    | 'terracotta'
    | 'sphinx';
  radius: number;
  baseHp: number;
  basePhyAtk: number;
  baseMagAtk: number;
  basePhyDef: number;
  baseMagDef: number;
  moveSpeed: number;
  attackRange: number;
  attackSpeed: number; // attacks/sec
  aggroRange: number;
  expReward: number;
  spExpReward: number;
  goldMin: number;
  goldMax: number;
  aggressive?: boolean;
  summonId?: string;
  bossSkills?: {
    name: string;
    cooldown: number;
    aoeRadius: number;
    dmgMult: number;
    status?: StatusEffectType;
    phaseHpPct?: number;
  }[];
  respawnSeconds?: number;
}

export interface MonsterEntity {
  id: string;
  templateId: string;
  name: string;
  level: number;
  grade: MonsterGrade;
  zoneId: string;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  phyAtk: number;
  magAtk: number;
  phyDef: number;
  magDef: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  aggroRange: number;
  targetId: string | null; // 'player' or ally id
  statuses: ActiveStatusEffect[];
  facing: number;
  animTime: number;
  hitFlash: number;
  dead: boolean;
  respawnTimer: number;
  // Boss state
  isUnique: boolean;
  bossSkillTimers: number[];
  triggeredPhases: number[];
  // Special instance roles
  isCaravanThief?: boolean;
  isCaravanHunter?: boolean;
  isArenaOpponent?: boolean;
  isFortressTarget?: 'gate' | 'tower' | 'heart' | 'defender';
  isChest?: boolean;
  color: string;
  accentColor: string;
  shape: MonsterTemplate['shape'];
}

export interface GroundDrop {
  id: string;
  x: number;
  y: number;
  gold?: number;
  item?: ItemInstance;
  spawnTime: number;
  despawnAt: number;
}

export type JobType = 'none' | 'trader' | 'hunter' | 'thief';

export interface ActiveCaravan {
  id: string;
  owner: 'player' | 'ai';
  role: 'trader' | 'hunter_escort' | 'thief_raid';
  stars: number; // 1..5
  originTownId: string;
  destTownId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  goodsValue: number;
  goodsCount: number;
  ambushTimer: number;
  ambushesSpawned: number;
  totalAmbushes: number;
  completed: boolean;
  failed: boolean;
}

export interface AllyEntity {
  id: string;
  name: string;
  kind: 'hunter_npc' | 'attack_pet' | 'grab_pet' | 'hawk' | 'arena_ally' | 'guild_mate';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  attackRange: number;
  attackTimer: number;
  color: string;
  facing: number;
  animTime: number;
}

export type PetType = 'mount' | 'transport' | 'grab' | 'attack';

export interface PetDef {
  id: string;
  name: string;
  type: PetType;
  price: number;
  levelReq: number;
  speedBonus?: number; // e.g. 0.6 (+60%)
  hp: number;
  slots?: number;
  baseAtk?: number;
  skillName?: string;
  description: string;
  color: string;
}

export interface OwnedPet {
  defId: string;
  name: string;
  type: PetType;
  level: number;
  exp: number;
  hp: number;
  maxHp: number;
  hunger: number; // 0..100
  active: boolean;
}

export type QuestCategory = 'main' | 'inventory' | 'hwan' | 'repeatable' | 'fgw';

export interface QuestDef {
  id: string;
  title: string;
  category: QuestCategory;
  minLevel: number;
  prereqQuestId?: string;
  npcId: string;
  targetZoneId: string;
  description: string;
  objectiveType: 'kill' | 'kill_grade' | 'kill_boss' | 'collect_talisman' | 'visit_zone' | 'trade_complete';
  targetId?: string;
  targetGrade?: MonsterGrade;
  targetName: string;
  requiredCount: number;
  rewards: {
    exp: number;
    gold: number;
    invSlots?: number;
    hwanTitle?: HwanTitleLevel;
    itemTemplateId?: string;
    itemRarity?: ItemRarity;
    itemDegree?: number;
    luckyPowderCount?: number;
  };
}

export interface QuestProgress {
  questId: string;
  status: 'active' | 'completed' | 'turned_in';
  progress: number;
  timesCompleted: number;
}

export type HwanTitleLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface HotbarSlot {
  type: 'skill' | 'item' | 'empty';
  id: string;
}

export interface AutoBotConfig {
  enabled: boolean;
  centerX: number;
  centerY: number;
  radius: number;
  autoHpEnabled: boolean;
  autoMpEnabled: boolean;
  hpPotThreshold: number; // %
  mpPotThreshold: number; // %
  useUniversalPill: boolean;
  petPotThreshold: number;
  attackSkills: string[];
  buffSkills: string[];
  imbueSkill: string | null;
  autoZerkOnSpecial: boolean;
  lootFilter: {
    gold: boolean;
    elixir: boolean;
    stones: boolean;
    materials: boolean;
    normalEquip: boolean;
    magicEquip: boolean;
    sealEquip: boolean;
    potions: boolean;
  };
  autoTownLoop: {
    enabled: boolean;
    returnOnOutOfHpPot?: boolean;
    returnOnOutOfMpPot?: boolean;
    returnOnLowHpPot: number;
    returnOnLowMpPot: number;
    returnOnFullInv: boolean;
    returnOnLowDura: boolean;
    targetHpPotCount: number;
    targetMpPotCount: number;
    sellNormalEquip: boolean;
    depositSeals: boolean;
  };
  offlineIdleEnabled: boolean;
}

export type BotLoopStage =
  | 'grinding'
  | 'returning_cast'
  | 'town_sell_repair'
  | 'town_storage'
  | 'town_buy_pots'
  | 'walking_back';

export interface ActiveInstance {
  type: 'world' | 'fgw' | 'arena' | 'fortress';
  name: string;
  starOrMode: string;
  wave: number;
  maxWaves: number;
  timer: number;
  returnMapId?: MapId;
  returnX: number;
  returnY: number;
  fortressTownId?: string;
  completed?: boolean;
  victory?: boolean;
}

export interface FortressState {
  guildName: string;
  guildLevel: number;
  aiMembers: number;
  aiMemberPower: number;
  ownedFortresses: string[]; // townIds: T1, T2, T3
  lastTaxClaimTime: number;
  accumulatedTax: number;
}

export interface UniqueBossStatus {
  templateId: string;
  name: string;
  level: number;
  mapId: MapId;
  zoneId: string;
  zoneName: string;
  alive: boolean;
  respawnAt: number; // epoch ms
  x: number;
  y: number;
  killCount: number;
  lastKilledAt?: number;
}

export interface PlayerState {
  name: string;
  race: Race;
  difficulty?: GameDifficulty;
  level: number;
  exp: number;
  expToNext: number;
  gold: number;
  silk: number;
  arenaCoins: number;
  hunterMedals: number;
  str: number;
  int: number;
  statPoints: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  zerkPoints: number; // 0..500 (5 orbs x 100)
  zerkActive: boolean;
  zerkTimer: number;
  devilSpiritActive: boolean;
  devilSpiritTimer: number;
  devilSpiritCd: number;
  hwanTitle: HwanTitleLevel;
  // Position & movement
  currentMapId: MapId;
  unlockedMaps: MapId[];
  x: number;
  y: number;
  facing: number;
  homeTownId: string;
  discoveredTowns: string[];
  lastDeathPos?: { mapId?: MapId; x: number; y: number; zoneName: string };
  lastRecallPos?: { mapId?: MapId; x: number; y: number; zoneName: string };
  customWaypoints: CustomWaypoint[];
  // Masteries & Skills
  masteries: Record<MasteryId, number>;
  skills: Record<string, number>; // skillId -> rank
  skillCooldowns: Record<string, number>;
  activeImbue: ImbueElement;
  imbueTimer: number;
  buffs: ActiveBuff[];
  activeVipBuffs: ActiveVipBuff[];
  statuses: ActiveStatusEffect[];
  // Equipment & Inventory
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  hideAvatar?: boolean;
  inventory: ItemInstance[];
  inventoryCapacity: number; // starts 32, expands to 64+
  storage: ItemInstance[];
  storageCapacity: number;
  petStorage: ItemInstance[];
  vipStorage: ItemInstance[];
  magicPopPity: number; // 0..20
  pendingDeathResurrect: boolean;
  // Hotbar: 4 pages x 10 slots
  hotbars: HotbarSlot[][];
  activeHotbarPage: number;
  // Job
  job: JobType;
  jobLevel: number;
  jobExp: number;
  jobExpToNext: number;
  // Pets
  pets: OwnedPet[];
  // Quests
  quests: Record<string, QuestProgress>;
  fgwTalismans: boolean[]; // 8 slots
  // Stats & Tracking
  totalKills: number;
  uniqueKillLog: Record<string, { name: string; count: number; lastTime: number }>;
  // Cooldowns
  hpPotCd: number;
  mpPotCd: number;
  pillCd: number;
  returnCastTimer: number;
  // Endgame
  fortress: FortressState;
}

export interface ComputedStats {
  maxHp: number;
  maxMp: number;
  bonusStr: number;
  bonusInt: number;
  alchemyLucky: number;
  phyAtkMin: number;
  phyAtkMax: number;
  magAtkMin: number;
  magAtkMax: number;
  phyDef: number;
  magDef: number;
  phyBalance: number;
  magBalance: number;
  critRate: number;
  critDmgMult: number;
  blockRate: number;
  parryRate: number;
  moveSpeed: number;
  attackSpeed: number;
  mpCostMult: number;
  snowShieldPct: number;
  statusResistPct: number;
  maxMasterySum: number;
  currentMasterySum: number;
}

export interface DevCheatsState {
  godMode: boolean;
  oneHitKill: boolean;
  noCooldown: boolean;
  speedMult: 1 | 2 | 4;
  weatherOverride: WeatherType | null;
}

export interface CombatLogEntry {
  id: string;
  time: string;
  text: string;
  type: 'info' | 'combat' | 'loot' | 'rare' | 'boss' | 'system' | 'quest' | 'alchemy';
}

export interface OfflineRewardSummary {
  elapsedSeconds: number;
  zoneName: string;
  expGained: number;
  goldGained: number;
  killsEstimated: number;
  itemsFound: ItemInstance[];
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface SaveDataV1 {
  version: number;
  savedAt: number;
  isDevSave?: boolean;
  player: PlayerState;
  autoBot: AutoBotConfig;
  settings: {
    bgmVolume: number;
    sfxVolume: number;
    muted: boolean;
    forceMobileUI: boolean;
    graphicsQuality?: GraphicsQuality;
    showFps?: boolean;
    showDevButton?: boolean;
    cameraZoom?: number | null; // null = auto (1.0 PC, 0.72 Mobile Portrait, 0.78 Mobile Landscape)
  };
}
