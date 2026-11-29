import { MAP_BORDER, MAP_SCENES, MAP_SIZE } from '../data/worldMap';
import { MapId, SaveDataV1 } from '../types/game';

const DB_NAME = 'SRO_Offline_ARPG_DB';
const STORE_NAME = 'saves';
const SAVE_KEY = 'primary_save_v1';
const DEV_SAVE_KEY = 'dev_save_v1';
const LS_FALLBACK_KEY = 'sro_offline_arpg_save_v1';
const LS_DEV_FALLBACK_KEY = 'sro_offline_arpg_dev_save_v1';

export type SaveSlotKind = 'main' | 'dev';

function getSlotKeys(slot: SaveSlotKind): { idbKey: string; lsKey: string } {
  return slot === 'dev'
    ? { idbKey: DEV_SAVE_KEY, lsKey: LS_DEV_FALLBACK_KEY }
    : { idbKey: SAVE_KEY, lsKey: LS_FALLBACK_KEY };
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveGameOffline(data: SaveDataV1, slot: SaveSlotKind = 'main'): Promise<boolean> {
  const { idbKey, lsKey } = getSlotKeys(slot);
  const payload: SaveDataV1 = { ...data, version: 1, isDevSave: slot === 'dev', savedAt: Date.now() };
  try {
    localStorage.setItem(lsKey, JSON.stringify(payload));
  } catch {
    // Ignore quota errors on fallback
  }

  const db = await openDB();
  if (!db) return true;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, idbKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function sanitizeLegacySave(raw: SaveDataV1 | null): SaveDataV1 | null {
  if (!raw || !raw.player || typeof raw.player.level !== 'number' || !raw.player.name) return null;
  // Safely strip legacy SP / Gap / EXP Freeze fields without crashing old saves
  const p = raw.player as unknown as Record<string, unknown>;
  delete p.sp;
  delete p.spExp;
  delete p.expFrozen;

  // Safely initialize new VIP F10 fields for legacy saves without crashing!
  if (typeof raw.player.silk !== 'number') raw.player.silk = 100;
  if (!Array.isArray(raw.player.vipStorage)) raw.player.vipStorage = [];
  if (!Array.isArray(raw.player.activeVipBuffs)) raw.player.activeVipBuffs = [];
  if (typeof raw.player.devilSpiritActive !== 'boolean') raw.player.devilSpiritActive = false;
  if (typeof raw.player.devilSpiritTimer !== 'number') raw.player.devilSpiritTimer = 0;
  if (typeof raw.player.devilSpiritCd !== 'number') raw.player.devilSpiritCd = 0;
  if (typeof raw.player.storageCapacity !== 'number') raw.player.storageCapacity = 60;
  if (!Array.isArray(raw.player.customWaypoints)) raw.player.customWaypoints = [];
  if (typeof raw.player.magicPopPity !== 'number') raw.player.magicPopPity = 0;
  if (typeof raw.player.hideAvatar !== 'boolean') raw.player.hideAvatar = false;
  if (raw.player.difficulty !== 'easy' && raw.player.difficulty !== 'normal' && raw.player.difficulty !== 'hard') {
    raw.player.difficulty = 'normal';
  }
  raw.player.pendingDeathResurrect = false;

  if (raw.autoBot) {
    if (typeof raw.autoBot.autoHpEnabled !== 'boolean') raw.autoBot.autoHpEnabled = true;
    if (typeof raw.autoBot.autoMpEnabled !== 'boolean') raw.autoBot.autoMpEnabled = true;
    if (raw.autoBot.autoTownLoop) {
      if (typeof raw.autoBot.autoTownLoop.returnOnOutOfHpPot !== 'boolean') {
        raw.autoBot.autoTownLoop.returnOnOutOfHpPot = true;
      }
      if (typeof raw.autoBot.autoTownLoop.returnOnOutOfMpPot !== 'boolean') {
        raw.autoBot.autoTownLoop.returnOnOutOfMpPot = true;
      }
    }
  }

  // Multi-map migration for legacy single-map saves: ensure valid currentMapId, unlockedMaps & safe plaza coords!
  const validMaps = Object.keys(MAP_SCENES) as MapId[];
  const hadMapId = typeof raw.player.currentMapId === 'string' && validMaps.includes(raw.player.currentMapId);
  if (!hadMapId) {
    raw.player.currentMapId = 'map_jangan';
    raw.player.x = 3500;
    raw.player.y = 3500;
    raw.player.homeTownId = 'T1';
  }
  if (!Array.isArray(raw.player.unlockedMaps) || raw.player.unlockedMaps.length === 0) {
    raw.player.unlockedMaps = ['map_jangan'];
    if (raw.player.discoveredTowns?.includes('T2')) raw.player.unlockedMaps.push('map_donwhang');
    if (raw.player.discoveredTowns?.includes('T3')) raw.player.unlockedMaps.push('map_hotan');
    if (raw.player.discoveredTowns?.includes('T4')) raw.player.unlockedMaps.push('map_taklamakan');
    if (raw.player.discoveredTowns?.includes('T5')) raw.player.unlockedMaps.push('map_qintomb');
    if (raw.player.discoveredTowns?.includes('T6')) raw.player.unlockedMaps.push('map_samarkand');
  }
  if (!raw.player.unlockedMaps.includes(raw.player.currentMapId)) {
    raw.player.unlockedMaps.push(raw.player.currentMapId);
  }
  if (
    raw.player.x < MAP_BORDER ||
    raw.player.x > MAP_SIZE - MAP_BORDER ||
    raw.player.y < MAP_BORDER ||
    raw.player.y > MAP_SIZE - MAP_BORDER
  ) {
    raw.player.x = 3500;
    raw.player.y = 3500;
  }

  // Cleanly strip obsolete Element & Tablet junk from legacy saves!
  const stripJunk = (arr?: typeof raw.player.inventory) =>
    Array.isArray(arr) ? arr.filter((it) => it && it.category !== 'element' && it.category !== 'tablet') : [];
  raw.player.inventory = stripJunk(raw.player.inventory);
  raw.player.storage = stripJunk(raw.player.storage);
  raw.player.petStorage = stripJunk(raw.player.petStorage);
  raw.player.vipStorage = stripJunk(raw.player.vipStorage);

  // Clamp Mastery levels so old saves obey maxMasterySum (Chinese: lv*3, European: lv*2) and each <= lv
  const lv = Math.max(1, Math.min(120, raw.player.level));
  const maxTotal = raw.player.race === 'chinese' ? lv * 3 : lv * 2;
  let running = 0;
  for (const k of Object.keys(raw.player.masteries) as (keyof typeof raw.player.masteries)[]) {
    let val = Math.max(0, Math.min(lv, raw.player.masteries[k] || 0));
    if (running + val > maxTotal) val = Math.max(0, maxTotal - running);
    raw.player.masteries[k] = val;
    running += val;
  }
  return raw;
}

export async function loadGameOffline(slot: SaveSlotKind = 'main'): Promise<SaveDataV1 | null> {
  const { idbKey, lsKey } = getSlotKeys(slot);
  const db = await openDB();
  if (db) {
    const idbResult = await new Promise<SaveDataV1 | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(idbKey);
        req.onsuccess = () => resolve((req.result as SaveDataV1) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    const cleanIdb = sanitizeLegacySave(idbResult);
    if (cleanIdb) {
      cleanIdb.isDevSave = slot === 'dev';
      return cleanIdb;
    }
  }

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const parsed = JSON.parse(raw) as SaveDataV1;
      const cleanLs = sanitizeLegacySave(parsed);
      if (cleanLs) {
        cleanLs.isDevSave = slot === 'dev';
        return cleanLs;
      }
    }
  } catch {
    // Corrupted localStorage
  }
  return null;
}

export async function loadAllSaves(): Promise<{ mainSave: SaveDataV1 | null; devSave: SaveDataV1 | null }> {
  const [mainSave, devSave] = await Promise.all([loadGameOffline('main'), loadGameOffline('dev')]);
  return { mainSave, devSave };
}

export async function deleteGameSave(slot: SaveSlotKind = 'main'): Promise<void> {
  const { idbKey, lsKey } = getSlotKeys(slot);
  try {
    localStorage.removeItem(lsKey);
  } catch {
    // ignore
  }
  const db = await openDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(idbKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteDevSave(): Promise<void> {
  return deleteGameSave('dev');
}

export function exportSaveToJsonFile(data: SaveDataV1) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sro_save_${data.player.name}_lv${data.player.level}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedSave(jsonText: string): SaveDataV1 | null {
  try {
    const parsed = JSON.parse(jsonText) as SaveDataV1;
    return sanitizeLegacySave(parsed);
  } catch {
    return null;
  }
}
