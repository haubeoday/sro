import React, { useState } from 'react';
import { UNIQUE_BOSS_TEMPLATES } from '../data/monstersAndBosses';
import { QUEST_LIST } from '../data/quests';
import { WORLD_ZONES } from '../data/worldMap';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { ArmorClass, EquipSlot, ItemRarity, WeaponType, WeatherType } from '../types/game';
import { ErrorBoundary } from './ErrorBoundary';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onDeleteDevSave?: () => Promise<void> | void;
  onClose: () => void;
}

const WEAPON_TYPES: { id: WeaponType; label: string }[] = [
  { id: 'sword', label: 'Kiếm (Sword)' },
  { id: 'blade', label: 'Đao (Blade)' },
  { id: 'spear', label: 'Thương (Spear)' },
  { id: 'glaive', label: 'Đại Đao (Glaive)' },
  { id: 'bow', label: 'Cung (Bow)' },
  { id: 'staff', label: 'Trượng Phép (Staff)' },
  { id: 'twohand', label: 'Đại Kiếm Tây Vực' },
  { id: 'dagger', label: 'Dao Găm (Dagger)' },
  { id: 'crossbow', label: 'Liên Nỏ (Crossbow)' },
  { id: 'warlock_rod', label: 'Gậy Nguyền' },
  { id: 'cleric_rod', label: 'Quyền Trượng' },
  { id: 'harp', label: 'Đàn Hạc (Harp)' },
];

export const DevPanelModal: React.FC<Props> = ({ engine, hud, onDeleteDevSave, onClose }) => {
  const { player, devCheats, timeOfDay } = hud;
  const [tab, setTab] = useState<'char' | 'loot' | 'world' | 'env'>('char');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Item Spawner state
  const [spawnDegree, setSpawnDegree] = useState(12);
  const [spawnSlot, setSpawnSlot] = useState<EquipSlot>('weapon');
  const [spawnWeapon, setSpawnWeapon] = useState<WeaponType>('sword');
  const [spawnArmor, setSpawnArmor] = useState<ArmorClass>('protector');
  const [spawnRarity, setSpawnRarity] = useState<ItemRarity>('sun');
  const [spawnPlus, setSpawnPlus] = useState(12);
  const [selectedBoss, setSelectedBoss] = useState(UNIQUE_BOSS_TEMPLATES[0].id);
  const [selectedQuestId, setSelectedQuestId] = useState('main_07');

  const toggleCheat = <K extends keyof typeof devCheats>(key: K, val: (typeof devCheats)[K]) => {
    engine.devSetCheat(key, val);
  };

  const safeHour = Number.isFinite(timeOfDay) ? Math.floor(((timeOfDay % 24) + 24) % 24) : 10;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 sm:p-3">
      <div className="sro-panel rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border-emerald-500/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-emerald-700/50 bg-[#101815] gap-2 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-emerald-300">
                🛠️ BẢNG CÔNG CỤ DEV TEST NHANH (F9 / Ctrl+Shift+D)
              </h2>
              <span className="px-2 py-0.5 rounded bg-emerald-500 text-black text-[10px] font-black uppercase">
                {hud.isDevSession ? 'SAVE TEST (RIÊNG)' : 'CHƯA CAN THIỆP'}
              </span>
            </div>
            <div className="text-[11px] text-emerald-100/70">
              {player.name} • Lv.{player.level} • {player.race === 'chinese' ? 'Châu Á (Max 360 Mastery)' : 'Châu Âu (Max 240 Mastery)'} • 💰 {player.gold.toLocaleString()}
              {' '}• Mọi thay đổi DEV tự lưu vào ô <b>SAVE TEST</b> riêng, không ghi đè Save Chính!
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                await engine.clearDevSave();
                await onDeleteDevSave?.();
                setNotice({ ok: true, text: '🗑️ Đã xóa sạch ô SAVE TEST (DEV)! Save Chính vẫn giữ nguyên.' });
              }}
              className="bg-red-950/90 hover:bg-red-900 border border-red-500 text-red-200 px-2.5 py-1 rounded text-xs font-bold cursor-pointer"
            >
              🗑️ Xóa save DEV
            </button>
            <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
              ✕ Đóng
            </button>
          </div>
        </div>

        {/* 4 Tabs */}
        <div className="flex gap-1.5 px-4 pt-3 pb-2 border-b border-[#5a4525]/60 flex-wrap bg-[#14100d]">
          {[
            { id: 'char', label: '⚔️ 1. Nhân Vật & Chiến Đấu' },
            { id: 'loot', label: '💰 2. Vàng, Trang Bị & Đập Đồ' },
            { id: 'world', label: '🗺️ 3. Bản Đồ & Triệu Hồi Boss' },
            { id: 'env', label: '🐾 4. Nghề, NV, Thú & Thời Tiết' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${tab === t.id ? 'sro-btn-gold' : 'sro-btn'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4 text-xs">
          {notice && (
            <div
              className={`p-2.5 rounded-lg border font-bold text-center ${
                notice.ok
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : 'bg-red-950/90 border-red-500 text-red-200'
              }`}
            >
              {notice.text}
            </div>
          )}
          <ErrorBoundary scope="modal" title="Tab Công Cụ DEV" resetKey={tab} onClose={() => setTab('char')}>
          {/* ==================== TAB 1: NHÂN VẬT & CHIẾN ĐẤU ==================== */}
          {tab === 'char' && (
            <div className="space-y-3">
              <div className="sro-panel-light rounded-lg p-3 space-y-2">
                <div className="font-bold text-amber-300 text-sm">📈 Tăng / Đặt Cấp Nhanh (Tự động mở quỹ Mastery)</div>
                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => engine.devSetLevel(player.level + 1)} className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer">+1 Cấp</button>
                  <button onClick={() => engine.devSetLevel(player.level + 10)} className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer">+10 Cấp</button>
                  {[20, 40, 60, 90, 120].map((lv) => (
                    <button key={lv} onClick={() => engine.devSetLevel(lv)} className="sro-btn px-3 py-1.5 rounded font-bold cursor-pointer">
                      Lv.{lv} {lv === 120 ? '(MAX)' : ''}
                    </button>
                  ))}
                  <button onClick={() => engine.devSetLevel(1)} className="bg-red-950/90 border border-red-500 text-red-200 px-3 py-1.5 rounded font-bold cursor-pointer">
                    Reset Lv.1
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
                  <div className="font-bold text-emerald-300 text-sm">⚡ Công Tắc Siêu Năng Lực Test</div>
                  <label className="flex items-center justify-between bg-black/40 p-2 rounded cursor-pointer">
                    <span className="font-bold text-amber-100">🛡️ Bất Tử (God Mode — 0 sát thương)</span>
                    <input
                      type="checkbox"
                      checked={devCheats.godMode}
                      onChange={(e) => toggleCheat('godMode', e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between bg-black/40 p-2 rounded cursor-pointer">
                    <span className="font-bold text-red-300">💀 Đánh 1 Phát Chết Quái (One-Hit Kill)</span>
                    <input
                      type="checkbox"
                      checked={devCheats.oneHitKill}
                      onChange={(e) => toggleCheat('oneHitKill', e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between bg-black/40 p-2 rounded cursor-pointer">
                    <span className="font-bold text-sky-300">♾️ Không Hồi Chiêu & 0 MP (Spam chưởng!)</span>
                    <input
                      type="checkbox"
                      checked={devCheats.noCooldown}
                      onChange={(e) => toggleCheat('noCooldown', e.target.checked)}
                    />
                  </label>
                </div>

                <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
                  <div className="font-bold text-sky-300 text-sm">🏃 Tốc Độ, Hồi Phục & Đổi Chủng Tộc</div>
                  <div className="flex items-center justify-between bg-black/40 p-2 rounded">
                    <span>Tốc độ di chuyển:</span>
                    <div className="flex gap-1">
                      {([1, 2, 4] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => toggleCheat('speedMult', m)}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${devCheats.speedMult === m ? 'bg-amber-500 text-black' : 'sro-btn'}`}
                        >
                          ×{m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => engine.devFullRestoreAndZerk()}
                    className="sro-btn-gold w-full py-2 rounded font-bold cursor-pointer"
                  >
                    ❤️ Hồi Đầy HP / MP + Đầy 5 Hạt Cuồng Nộ (Zerk)
                  </button>
                  <button
                    onClick={() => {
                      const res = engine.devSwitchRace();
                      setNotice({ ok: res.ok, text: res.msg });
                    }}
                    title="Đổi chủng tộc an toàn: KHÔNG xóa/thay trang bị, đồ không hợp chủng tộc tháo xuống túi đồ (chặn nếu túi đầy)"
                    className="sro-btn w-full py-2 rounded font-bold cursor-pointer border-sky-400 text-sky-200"
                  >
                    🔄 Đổi Chủng Tộc ({player.race === 'chinese' ? 'Châu Á → Châu Âu' : 'Châu Âu → Châu Á'}) — Giữ Nguyên Đồ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: VÀNG, TRANG BỊ & GIẢ KIM ==================== */}
          {tab === 'loot' && (
            <div className="space-y-3">
              <div className="sro-panel-light rounded-lg p-3 flex flex-wrap gap-2">
                <button onClick={() => engine.devAddGold(100000)} className="sro-btn-gold px-3 py-2 rounded font-bold cursor-pointer">
                  💰 +100,000 Vàng
                </button>
                <button onClick={() => engine.devAddGold(10000000)} className="sro-btn-gold px-3 py-2 rounded font-bold cursor-pointer">
                  💰 +10,000,000 Vàng
                </button>
                <button onClick={() => engine.devAddSilk(10000)} className="bg-sky-800 hover:bg-sky-700 border border-sky-300 text-white px-3 py-2 rounded font-extrabold cursor-pointer">
                  💎 +10,000 Silk (F10)
                </button>
                <button onClick={() => engine.devAddMagicPopCards(50)} className="bg-fuchsia-900 hover:bg-fuchsia-800 border border-fuchsia-300 text-white px-3 py-2 rounded font-extrabold cursor-pointer">
                  🎴 +50 Thẻ Magic Pop
                </button>
                <button onClick={() => engine.devGiveAlchemyPack()} className="sro-btn px-3 py-2 rounded font-bold cursor-pointer border-amber-400 text-amber-200">
                  ⚗️ Nhận Full Gói Đập Đồ (50 Elixir, 50 Bột, 20 Astral/Immortal, 10 Adv A/B)
                </button>
                <button onClick={() => engine.devMaxBagAndRepair()} className="sro-btn px-3 py-2 rounded font-bold cursor-pointer">
                  🎒 Mở Full 64 Ô Túi & Hồi 100% Độ Bền
                </button>
              </div>

              {/* Item Spawner */}
              <div className="sro-panel-light rounded-lg p-3 space-y-3">
                <div className="font-bold text-amber-300 text-sm">⚒️ Trình Tạo Trang Bị Nhanh (Item Spawner — Ngắm Hào Quang +15!)</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-stone-300 block mb-1">Bậc (Degree D1–D12):</label>
                    <select value={spawnDegree} onChange={(e) => setSpawnDegree(Number(e.target.value))} className="w-full bg-black/60 border border-[#6c5228] rounded p-1.5">
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>Bậc D{d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-stone-300 block mb-1">Loại trang bị:</label>
                    <select value={spawnSlot} onChange={(e) => setSpawnSlot(e.target.value as EquipSlot)} className="w-full bg-black/60 border border-[#6c5228] rounded p-1.5">
                      <option value="weapon">Vũ Khí (Weapon)</option>
                      <option value="shield">Khiên (Shield)</option>
                      <option value="chest">Áo Giáp (Chest)</option>
                      <option value="head">Mũ (Head)</option>
                      <option value="legs">Quần (Legs)</option>
                      <option value="ring1">Nhẫn (Ring)</option>
                      <option value="necklace">Dây Chuyền</option>
                    </select>
                  </div>
                  {spawnSlot === 'weapon' && (
                    <div>
                      <label className="text-stone-300 block mb-1">Dòng Vũ khí:</label>
                      <select value={spawnWeapon} onChange={(e) => setSpawnWeapon(e.target.value as WeaponType)} className="w-full bg-black/60 border border-[#6c5228] rounded p-1.5">
                        {WEAPON_TYPES.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
                      </select>
                    </div>
                  )}
                  {['head', 'chest', 'legs'].includes(spawnSlot) && (
                    <div>
                      <label className="text-stone-300 block mb-1">Dòng Giáp:</label>
                      <select value={spawnArmor} onChange={(e) => setSpawnArmor(e.target.value as ArmorClass)} className="w-full bg-black/60 border border-[#6c5228] rounded p-1.5">
                        <option value="armor">Giáp Nặng (Armor)</option>
                        <option value="protector">Giáp Nhẹ (Protector)</option>
                        <option value="garment">Giáp Vải (Garment)</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-stone-300 block mb-1">Độ hiếm (Seal):</label>
                    <select value={spawnRarity} onChange={(e) => setSpawnRarity(e.target.value as ItemRarity)} className="w-full bg-black/60 border border-[#6c5228] rounded p-1.5">
                      <option value="normal">Thường (Trắng)</option>
                      <option value="magic">Ma Thuật (Xanh)</option>
                      <option value="sos">Ấn Tinh Tú (SOS)</option>
                      <option value="som">Ấn Nguyệt Quang (SOM)</option>
                      <option value="sun">Ấn Thái Dương (SUN)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-stone-300 block mb-1">Độ cộng (+{spawnPlus}):</label>
                    <input type="range" min={0} max={15} value={spawnPlus} onChange={(e) => setSpawnPlus(Number(e.target.value))} className="w-full mt-1" />
                  </div>
                </div>
                <button
                  onClick={() =>
                    engine.devSpawnItem({
                      degree: spawnDegree,
                      slot: spawnSlot,
                      rarity: spawnRarity,
                      plus: spawnPlus,
                      weaponType: spawnSlot === 'weapon' ? spawnWeapon : undefined,
                      armorClass: ['head', 'chest', 'legs'].includes(spawnSlot) ? spawnArmor : undefined,
                    })
                  }
                  className="sro-btn-gold w-full py-2 rounded-lg font-extrabold text-sm cursor-pointer"
                >
                  ✨ Tạo Trang Bị Vào Túi Đồ Ngay!
                </button>
              </div>
            </div>
          )}

          {/* ==================== TAB 3: BẢN ĐỒ & TRIỆU HỒI BOSS ==================== */}
          {tab === 'world' && (
            <div className="space-y-3">
              {/* Summon Any of 10 Unique Bosses */}
              <div className="sro-panel-light rounded-lg p-3 space-y-2">
                <div className="font-bold text-red-400 text-sm">
                  👑 Triệu Hồi {UNIQUE_BOSS_TEMPLATES.length} Boss Unique Ngay Trước Mặt
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    value={selectedBoss}
                    onChange={(e) => setSelectedBoss(e.target.value)}
                    className="flex-1 min-w-[200px] bg-black/60 border border-red-700 rounded p-2 text-amber-100 font-bold"
                  >
                    {UNIQUE_BOSS_TEMPLATES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} — Lv.{b.level}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      engine.devSummonBoss(selectedBoss);
                      onClose();
                    }}
                    className="bg-red-800 hover:bg-red-700 border border-red-400 text-white px-4 py-2 rounded font-extrabold cursor-pointer"
                  >
                    🔥 Triệu Hồi Ngay!
                  </button>
                  <button
                    onClick={() => engine.devClearNearbyMobs()}
                    className="sro-btn px-3 py-2 rounded font-bold cursor-pointer"
                  >
                    💥 Diệt Sạch Quái Xung Quanh
                  </button>
                </div>
              </div>

              {/* Free Instant Teleport to All 6 Maps & Towns */}
              <div className="sro-panel-light rounded-lg p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sky-300 text-sm">🌀 Dịch Chuyển Tức Thì Miễn Phí (6 Bản Đồ Độc Lập 7000×7000)</div>
                  <button
                    onClick={() => engine.devUnlockAllMaps()}
                    className="sro-btn-gold px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                  >
                    🔓 Mở Khóa Cổng Dịch Chuyển 6 Vùng Đất
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {WORLD_ZONES.map((z) => (
                    <button
                      key={z.id}
                      onClick={() => {
                        engine.devTeleportZone(z.id);
                        onClose();
                      }}
                      className={`p-1.5 rounded text-left border cursor-pointer text-[11px] ${
                        z.isTown
                          ? 'bg-amber-950/70 border-amber-500 text-amber-200 font-bold'
                          : 'bg-black/45 border-[#5a4525] text-stone-200 hover:border-sky-400'
                      }`}
                    >
                      <div className="truncate">{z.shortName}</div>
                      <div className="text-[9px] text-stone-400">{z.isTown ? 'Thành' : `Lv.${z.minLevel}-${z.maxLevel}`}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 4: NGHỀ, NHIỆM VỤ, THÚ NUÔI & MÔI TRƯỜNG ==================== */}
          {tab === 'env' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    const res = engine.devCompleteActiveQuests();
                    setNotice({ ok: res.count > 0, text: res.msg });
                  }}
                  title="Đánh dấu đủ mục tiêu cho toàn bộ nhiệm vụ hiện đang ở trạng thái Đang làm (Active) — chưa trả thưởng, mở [Q] để bấm Trả Nhiệm Vụ"
                  className="sro-btn-gold py-2.5 px-3 rounded-lg font-bold cursor-pointer"
                >
                  📜 Đủ Mục Tiêu Các NV Đang Nhận (Chờ Trả ở [Q])
                </button>
                <button onClick={() => engine.devUpgradeHwanTitle()} className="sro-btn-gold py-2.5 px-3 rounded-lg font-bold cursor-pointer">
                  👑 Thăng Cấp Danh Hiệu Hwan Kế Tiếp (Bậc {player.hwanTitle}/5)
                </button>
                <button onClick={() => engine.devGiveTopPets()} className="sro-btn py-2.5 px-3 rounded-lg font-bold cursor-pointer border-amber-400 text-amber-200">
                  🐎 Tặng Full 4 Thú Nuôi Cấp Cao (Kỳ Lân • Voi • Tiểu Long • Phượng Hoàng)
                </button>
                <button onClick={() => engine.devMaxJobRank()} className="sro-btn py-2.5 px-3 rounded-lg font-bold cursor-pointer border-sky-400 text-sky-200">
                  🐪 Tăng Hạng Nghề Lên Cấp 7 + 50 Huy Chương + 200 Xu Đấu Trường
                </button>
              </div>

              {/* Direct Quest / Chapter Accept (Bypass sequential & level lock for testing!) */}
              <div className="sro-panel-light rounded-lg p-3 space-y-2 border-amber-500/60">
                <div className="font-bold text-amber-300 text-sm">
                  📖 Nhận Thẳng Nhiệm Vụ Theo Chương (Bỏ qua khóa tuần tự & cấp để test Boss/Chương)
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    value={selectedQuestId}
                    onChange={(e) => setSelectedQuestId(e.target.value)}
                    className="flex-1 min-w-[220px] bg-black/60 border border-[#6c5228] rounded p-2 text-amber-100 font-semibold"
                  >
                    {QUEST_LIST.map((q) => {
                      const st = player.quests[q.id]?.status;
                      const tag = st === 'active' ? ' [Đang làm]' : st === 'completed' ? ' [Xong - Chờ trả]' : st === 'turned_in' ? ' [Đã trả]' : '';
                      return (
                        <option key={q.id} value={q.id}>
                          {q.title} (Lv.{q.minLevel}+ • {q.targetName}){tag}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    onClick={() => {
                      const res = engine.devAcceptQuestDirect(selectedQuestId);
                      setNotice({ ok: res.ok, text: res.msg });
                    }}
                    className="sro-btn-gold px-4 py-2 rounded font-extrabold cursor-pointer"
                  >
                    📥 Nhận Thẳng NV Này
                  </button>
                </div>
              </div>

              <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
                <div className="font-bold text-amber-300 text-sm">🌅 Điều Khiển Ngày / Đêm (Hiện tại: {safeHour}h)</div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { h: 9, label: '☀️ Sáng Sớm (9h)' },
                    { h: 13, label: '🌤️ Trưa Nắng (13h)' },
                    { h: 16.5, label: '🌇 Hoàng Hôn (16h30)' },
                    { h: 22, label: '🌙 Ban Đêm Đèn Lồng (22h)' },
                  ].map((t) => (
                    <button key={t.h} onClick={() => engine.devSetTimeOfDay(t.h)} className="sro-btn px-3 py-1.5 rounded font-bold cursor-pointer">
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
                <div className="font-bold text-sky-300 text-sm">🌦️ Chuyển Thời Tiết Tức Thì (Ngắm Hiệu Ứng Vẽ Tay)</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      [null, '🔄 Theo Vùng Mặc Định'],
                      ['clear', '☀️ Quang Đãng (Hoa Đào)'],
                      ['rain', '🌧️ Mưa Rào'],
                      ['sandstorm', '🌪️ Bão Cát'],
                      ['snow', '❄️ Tuyết Rơi'],
                      ['purple_mist', '🌫️ Sương Tím'],
                    ] as [WeatherType | null, string][]
                  ).map(([w, label]) => (
                    <button
                      key={String(w)}
                      onClick={() => engine.devSetWeather(w)}
                      className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                        devCheats.weatherOverride === w ? 'sro-btn-gold' : 'sro-btn'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};
