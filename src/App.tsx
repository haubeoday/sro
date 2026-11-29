import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, HudSnapshot, createNewPlayer } from './engine/GameEngine';
import { deleteDevSave, loadAllSaves } from './engine/SaveManager';
import { ArmorClass, GameDifficulty, MapPortalDef, NpcDef, OfflineRewardSummary, Race, SaveDataV1, WeaponType } from './types/game';
import { AlchemyModal } from './ui/AlchemyModal';
import { AutoBotModal } from './ui/AutoBotModal';
import { CharacterModal } from './ui/CharacterModal';
import { DevPanelModal } from './ui/DevPanelModal';
import { EndgameModal } from './ui/EndgameModal';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { GameHUD } from './ui/GameHUD';
import { GameTooltipLayer, hideTooltip } from './ui/GameTooltip';
import { InventoryModal } from './ui/InventoryModal';
import { JobModal } from './ui/JobModal';
import { PetModal } from './ui/PetModal';
import { QuestModal } from './ui/QuestModal';
import { ResurrectModal, ReverseScrollModal } from './ui/ReverseScrollModal';
import { OfflineRewardsModal, SettingsModal } from './ui/SettingsModal';
import { SkillTreeModal } from './ui/SkillTreeModal';
import { TitleScreen } from './ui/TitleScreen';
import { VipShopModal } from './ui/VipShopModal';
import { WorldMapModal } from './ui/WorldMapModal';

const DEV_PASSWORDS = new Set(['srodev', 'sro2026']);

function hasDevUrlParam(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('dev') === '1';
  } catch {
    return false;
  }
}

const MODAL_TITLES: Record<string, string> = {
  map: 'Bản Đồ Thế Giới (M)',
  char: 'Thông Tin Nhân Vật (C)',
  inv: 'Túi Đồ & Cửa Hàng NPC (I)',
  skills: 'Bảng Kỹ Năng (S)',
  alchemy: 'Giả Kim Thuật (Y)',
  quests: 'Nhật Ký Nhiệm Vụ (Q)',
  pets: 'Thú Nuôi & Thú Cưỡi (P)',
  job: 'Hệ Thống 3 Nghề (J)',
  bot: 'Auto-Bot SBot (Z)',
  endgame: 'Boss Radar & Phó Bản FGW',
  dev: 'Bảng Công Cụ DEV (F9)',
  f10: 'Siêu Thị VIP F10 & Magic Pop',
  reverse: 'Giấy Dịch Chuyển Ngược',
  settings: 'Cài Đặt & Lưu Save',
};

// ==================== ISOLATED FAST HUD LAYER ====================
// Subscribes to fast HUD ticks (~8Hz) WITHOUT re-rendering App or any open Modal!
const HudLayer: React.FC<{
  engine: GameEngine;
  devUnlocked: boolean;
  onOpenModal: (modal: string) => void;
}> = React.memo(({ engine, devUnlocked, onOpenModal }) => {
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    engine.onHudUpdate = (snap) => setHud(snap);
    engine.emitHud(false);
    return () => {
      if (engine.onHudUpdate) engine.onHudUpdate = null;
    };
  }, [engine]);

  if (!hud) return null;

  return (
    <>
      <ErrorBoundary scope="hud" title="HUD Giao Diện Chính">
        <GameHUD engine={engine} hud={hud} devUnlocked={devUnlocked} onOpenModal={onOpenModal} />
      </ErrorBoundary>

      {hud.player.pendingDeathResurrect && (
        <ErrorBoundary scope="modal" title="Hồi Sinh">
          <ResurrectModal engine={engine} hud={hud} />
        </ErrorBoundary>
      )}

      {/* SMOOTH 0.65s CALLIGRAPHY FADE TRANSITION OVERLAY WHEN CHANGING MAPS */}
      {hud.mapTransition && (
        <div
          style={{ opacity: hud.mapTransition.alpha }}
          className="fixed inset-0 z-[90] bg-[#0b0806] flex flex-col items-center justify-center pointer-events-none transition-opacity duration-100"
        >
          <div className="font-wuxia text-2xl sm:text-4xl font-black text-amber-300 tracking-wide drop-shadow-[0_2px_16px_rgba(251,191,36,0.65)] text-center px-4">
            {hud.mapTransition.title}
          </div>
          <div className="text-sm sm:text-base text-amber-100/85 mt-2 tracking-widest uppercase">
            — {hud.mapTransition.subtitle} —
          </div>
        </div>
      )}
    </>
  );
});

// ==================== ISOLATED EVENT-DRIVEN MODAL LAYER ====================
// ONLY re-renders when engine.onModalUpdate fires (modal-relevant data actually changed!) — ZERO idle tick re-renders!
const ModalLayer: React.FC<{
  engine: GameEngine;
  activeModal: string | null;
  activeNpc: NpcDef | null;
  devUnlocked: boolean;
  onCloseModal: () => void;
  onSwitchModal: (modal: string) => void;
  onImportSave: (save: SaveDataV1) => void;
  onDeleteDevSave: () => Promise<void>;
}> = React.memo(
  ({ engine, activeModal, activeNpc, devUnlocked, onCloseModal, onSwitchModal, onImportSave, onDeleteDevSave }) => {
    const [modalHud, setModalHud] = useState<HudSnapshot | null>(null);

    useEffect(() => {
      engine.onModalUpdate = (snap) => setModalHud(snap);
      engine.emitHud(true);
      return () => {
        if (engine.onModalUpdate) engine.onModalUpdate = null;
      };
    }, [engine]);

    // Refresh once right when opening a modal & clear any stale tooltip whenever modal changes
    useEffect(() => {
      hideTooltip();
      if (activeModal) {
        engine.emitHud(true);
      }
    }, [engine, activeModal]);

    // Only Boss Radar needs a slow 1-second timer tick for respawn countdowns
    useEffect(() => {
      if (activeModal !== 'endgame') return;
      const timer = window.setInterval(() => engine.emitHud(true), 1000);
      return () => window.clearInterval(timer);
    }, [engine, activeModal]);

    if (!activeModal || !modalHud) return null;

    const title = MODAL_TITLES[activeModal] || 'Bảng Chức Năng';

    return (
      <ErrorBoundary scope="modal" title={title} resetKey={`${activeModal}_${modalHud.uiVersion}`} onClose={onCloseModal}>
        {activeModal === 'map' && <WorldMapModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'char' && (
          <CharacterModal
            engine={engine}
            hud={modalHud}
            onClose={onCloseModal}
            onOpenInventory={() => onSwitchModal('inv')}
          />
        )}
        {activeModal === 'inv' && (
          <InventoryModal engine={engine} hud={modalHud} activeNpc={activeNpc} onClose={onCloseModal} />
        )}
        {activeModal === 'skills' && <SkillTreeModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'alchemy' && <AlchemyModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'quests' && <QuestModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'pets' && <PetModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'job' && <JobModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'bot' && <AutoBotModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'endgame' && <EndgameModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'dev' && devUnlocked && (
          <DevPanelModal engine={engine} hud={modalHud} onDeleteDevSave={onDeleteDevSave} onClose={onCloseModal} />
        )}
        {activeModal === 'f10' && <VipShopModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'reverse' && <ReverseScrollModal engine={engine} hud={modalHud} onClose={onCloseModal} />}
        {activeModal === 'settings' && (
          <SettingsModal
            engine={engine}
            devUnlocked={devUnlocked}
            onImportSave={onImportSave}
            onOpenDevPanel={() => onSwitchModal('dev')}
            onDeleteDevSave={onDeleteDevSave}
            onClose={onCloseModal}
          />
        )}
      </ErrorBoundary>
    );
  }
);

export default function App() {
  const [mainSave, setMainSave] = useState<SaveDataV1 | null>(null);
  const [devSave, setDevSave] = useState<SaveDataV1 | null>(null);
  const [checkingSave, setCheckingSave] = useState(true);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [activeNpc, setActiveNpc] = useState<NpcDef | null>(null);
  const [transferPortal, setTransferPortal] = useState<MapPortalDef | null>(null);
  const [transferErr, setTransferErr] = useState('');
  const [offlineSummary, setOfflineSummary] = useState<OfflineRewardSummary | null>(null);

  // DEV Lock: unlocked automatically ONLY with URL ?dev=1, otherwise requires password!
  const [devUnlocked, setDevUnlocked] = useState<boolean>(() => hasDevUrlParam());
  const [devAuthOpen, setDevAuthOpen] = useState(false);
  const [devPwdInput, setDevPwdInput] = useState('');
  const [devPwdErr, setDevPwdErr] = useState('');

  const devUnlockedRef = useRef(devUnlocked);
  devUnlockedRef.current = devUnlocked;

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    loadAllSaves().then(({ mainSave: ms, devSave: ds }) => {
      setMainSave(ms);
      setDevSave(ds);
      setCheckingSave(false);
    });
  }, []);

  const requestOpenModal = useCallback((target: string) => {
    setActiveNpc(null);
    if (target === 'dev' && !devUnlockedRef.current) {
      setDevPwdInput('');
      setDevPwdErr('');
      setDevAuthOpen(true);
      return;
    }
    setActiveModal((prev) => (prev === target ? null : target));
  }, []);

  const switchModalDirect = useCallback((target: string) => {
    setActiveNpc(null);
    if (target === 'dev' && !devUnlockedRef.current) {
      setDevPwdInput('');
      setDevPwdErr('');
      setDevAuthOpen(true);
      return;
    }
    setActiveModal(target);
  }, []);

  const closeActiveModal = useCallback(() => {
    setActiveModal(null);
    setActiveNpc(null);
  }, []);

  const handleDeleteDevSave = useCallback(async () => {
    await deleteDevSave();
    setDevSave(null);
  }, []);

  const bootEngine = useCallback((eng: GameEngine) => {
    // Only show HUD DEV shortcut button when DEV is explicitly unlocked (via ?dev=1 or password)
    eng.settings.showDevButton = devUnlockedRef.current;
    if (hasDevUrlParam() && typeof window !== 'undefined') {
      (window as unknown as { __sroDevEngine?: GameEngine }).__sroDevEngine = eng;
    }

    eng.onOfflineRewards = (summary) => setOfflineSummary(summary);
    eng.onOpenReverseScroll = () => {
      setActiveNpc(null);
      setActiveModal('reverse');
    };
    eng.onOpenTransferPortal = (portal) => {
      setTransferErr('');
      setTransferPortal(portal);
    };
    eng.onOpenNpc = (npc) => {
      setActiveNpc(npc);
      if (npc.role === 'teleport') setActiveModal('map');
      else if (npc.role === 'skill_master') setActiveModal('skills');
      else if (npc.role === 'quest') setActiveModal('quests');
      else if (npc.role === 'job_guild' || npc.role === 'thief_fence') setActiveModal('job');
      else if (npc.role === 'endgame') setActiveModal('endgame');
      else setActiveModal('inv');
    };
    eng.onShortcut = (key) => {
      if (key === 'escape') {
        setActiveModal(null);
        setActiveNpc(null);
        setDevAuthOpen(false);
        return;
      }
      const map: Record<string, string> = {
        m: 'map',
        i: 'inv',
        c: 'char',
        s: 'skills',
        y: 'alchemy',
        q: 'quests',
        p: 'pets',
        j: 'job',
        dev: 'dev',
        f10: 'f10',
      };
      const target = map[key];
      if (target) {
        if (target === 'dev' && !devUnlockedRef.current) {
          setDevPwdInput('');
          setDevPwdErr('');
          setDevAuthOpen(true);
          return;
        }
        setActiveNpc(null);
        setActiveModal((prev) => (prev === target ? null : target));
      }
    };
    setEngine(eng);
  }, []);

  useEffect(() => {
    if (!engine || !canvasRef.current) return;
    engine.mountCanvas(canvasRef.current);
    return () => {
      engine.unmount();
    };
  }, [engine]);

  const handleCreateNew = (params: {
    name: string;
    race: Race;
    starterWeapon: WeaponType;
    starterArmorClass: ArmorClass;
    difficulty: GameDifficulty;
  }) => {
    const player = createNewPlayer(params);
    const eng = new GameEngine(player);
    eng.saveNow();
    bootEngine(eng);
  };

  const handleContinue = (save: SaveDataV1) => {
    const eng = new GameEngine(save.player, save);
    bootEngine(eng);
  };

  const handleImportSave = useCallback(
    (save: SaveDataV1) => {
      if (engine) engine.unmount();
      const eng = new GameEngine(save.player, save);
      bootEngine(eng);
    },
    [engine, bootEngine]
  );

  const submitDevPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = devPwdInput.trim().toLowerCase();
    if (DEV_PASSWORDS.has(clean)) {
      devUnlockedRef.current = true;
      setDevUnlocked(true);
      setDevAuthOpen(false);
      setDevPwdInput('');
      setDevPwdErr('');
      if (engine) {
        engine.settings.showDevButton = true;
        engine.emitHud(true);
      }
      setActiveModal('dev');
    } else {
      setDevPwdErr('Sai mật khẩu DEV! (Gợi ý: dùng mật khẩu DEV hoặc mở URL kèm ?dev=1)');
    }
  };

  if (checkingSave) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0b0907] text-amber-300 font-bold">
        Đang tải dữ liệu Con Đường Tơ Lụa...
      </div>
    );
  }

  if (!engine) {
    return (
      <TitleScreen
        existingSave={mainSave}
        devSave={devSave}
        onContinue={handleContinue}
        onDeleteDevSave={handleDeleteDevSave}
        onCreateNew={handleCreateNew}
      />
    );
  }

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-[#0b0907] touch-none">
      <canvas ref={canvasRef} className="block w-full h-full touch-none" />

      <HudLayer engine={engine} devUnlocked={devUnlocked} onOpenModal={requestOpenModal} />

      <ModalLayer
        engine={engine}
        activeModal={activeModal}
        activeNpc={activeNpc}
        devUnlocked={devUnlocked}
        onCloseModal={closeActiveModal}
        onSwitchModal={switchModalDirect}
        onImportSave={handleImportSave}
        onDeleteDevSave={handleDeleteDevSave}
      />

      {/* DEV PASSWORD UNLOCK MODAL (ONLY SHOWN WHEN ?dev=1 IS NOT SET) */}
      {devAuthOpen && (
        <div className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-3">
          <form
            onSubmit={submitDevPassword}
            className="sro-panel rounded-xl max-w-sm w-full p-5 border-2 border-emerald-500/80 space-y-3"
          >
            <div className="text-center space-y-1">
              <div className="text-2xl">🔐</div>
              <h3 className="font-wuxia text-base font-extrabold text-emerald-300">MỞ KHÓA BẢNG CÔNG CỤ DEV</h3>
              <p className="text-[11px] text-stone-300">
                Nhập mật khẩu DEV (hoặc mở game kèm <code className="text-amber-300">?dev=1</code>). Mọi thay đổi DEV sẽ tự tách sang ô <b>SAVE TEST</b> riêng, không ghi đè Save Chính.
              </p>
            </div>
            <input
              type="password"
              autoFocus
              value={devPwdInput}
              onChange={(e) => {
                setDevPwdInput(e.target.value);
                setDevPwdErr('');
              }}
              placeholder="Nhập mật khẩu DEV..."
              className="w-full px-3 py-2 rounded-lg bg-[#120d09] border border-emerald-600/80 text-amber-100 text-sm focus:outline-none focus:border-emerald-400"
            />
            {devPwdErr && <div className="text-[11px] text-red-400 font-bold text-center">{devPwdErr}</div>}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="submit" className="sro-btn-gold py-2 rounded-lg text-xs font-extrabold cursor-pointer">
                🔓 Mở Khóa
              </button>
              <button
                type="button"
                onClick={() => setDevAuthOpen(false)}
                className="sro-btn py-2 rounded-lg text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INTER-REGION TRANSFER CONFIRMATION DIALOG (FERRY / MOUNTAIN PASS / TOMB GATE) */}
      {transferPortal && (
        <ErrorBoundary scope="modal" title="Chuyển Vùng" onClose={() => setTransferPortal(null)}>
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
            <div className="sro-panel rounded-xl max-w-md w-full p-5 border-2 border-amber-400 space-y-3.5 text-center shadow-[0_0_32px_rgba(251,191,36,0.3)]">
              <div className="text-4xl">
                {transferPortal.structureKind === 'ferry_dock'
                  ? '⛵'
                  : transferPortal.structureKind === 'tomb_gate'
                  ? '⛩️'
                  : '🚩'}
              </div>
              <h2 className="font-wuxia text-lg font-black text-amber-300">{transferPortal.name}</h2>
              <p className="text-xs text-amber-100/90 leading-relaxed">
                <b>{transferPortal.npcName}:</b> "{transferPortal.travelTitle}"
              </p>
              <div className="bg-black/45 p-2.5 rounded-lg border border-[#5a4525] text-xs space-y-1">
                <div>
                  Đích đến: <b className="text-sky-300">{transferPortal.arrivalBanner}</b>
                </div>
                <div>
                  Phí vận chuyển:{' '}
                  <b className="text-amber-300">
                    {transferPortal.costGold > 0 ? `${transferPortal.costGold.toLocaleString()} Vàng` : 'Miễn phí'}
                  </b>
                  {transferPortal.reqLevel > 1 && (
                    <span className={engine.player.level >= transferPortal.reqLevel ? 'text-emerald-300 ml-2' : 'text-red-400 ml-2 font-bold'}>
                      • Yêu cầu Lv.{transferPortal.reqLevel}+
                    </span>
                  )}
                </div>
                {engine.caravan && !engine.caravan.completed && !engine.caravan.failed && (
                  <div className="text-emerald-300 font-bold">
                    🐪 Đoàn Hàng ({engine.caravan.stars}★) & Bảo Tiêu AI sẽ được đưa qua cùng bạn!
                  </div>
                )}
              </div>
              {transferErr && <div className="text-xs font-bold text-red-400">{transferErr}</div>}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  onClick={() => {
                    const res = engine.executeMapTransfer(transferPortal.id);
                    if (res.ok) {
                      setTransferPortal(null);
                      setTransferErr('');
                    } else {
                      setTransferErr(res.msg);
                    }
                  }}
                  className="sro-btn-gold py-2 rounded-lg text-xs font-black cursor-pointer"
                >
                  ⛵ Xác Nhận Chuyển Vùng
                </button>
                <button
                  onClick={() => {
                    setTransferPortal(null);
                    setTransferErr('');
                  }}
                  className="sro-btn py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          </div>
        </ErrorBoundary>
      )}

      {offlineSummary && (
        <ErrorBoundary scope="modal" title="Chiến Lợi Phẩm Offline" onClose={() => setOfflineSummary(null)}>
          <OfflineRewardsModal summary={offlineSummary} onClose={() => setOfflineSummary(null)} />
        </ErrorBoundary>
      )}

      <ErrorBoundary scope="tooltip">
        <GameTooltipLayer />
      </ErrorBoundary>
    </div>
  );
}
