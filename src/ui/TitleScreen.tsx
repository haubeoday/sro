import React, { useRef, useState } from 'react';
import { DIFFICULTY_CONFIG } from '../data/monstersAndBosses';
import { ArmorClass, GameDifficulty, Race, SaveDataV1, WeaponType } from '../types/game';
import { parseImportedSave } from '../engine/SaveManager';

interface Props {
  existingSave: SaveDataV1 | null;
  devSave: SaveDataV1 | null;
  onContinue: (save: SaveDataV1) => void;
  onDeleteDevSave: () => Promise<void> | void;
  onCreateNew: (params: {
    name: string;
    race: Race;
    starterWeapon: WeaponType;
    starterArmorClass: ArmorClass;
    difficulty: GameDifficulty;
  }) => void;
}

const ARMOR_OPTIONS: { id: ArmorClass; label: string; icon: string; desc: string }[] = [
  { id: 'armor', label: 'Giáp Nặng (Armor)', icon: '🛡️', desc: 'Thủ Vật lý cao nhất' },
  { id: 'protector', label: 'Giáp Nhẹ (Protector)', icon: '🥋', desc: 'Cân bằng Thủ Lý/Phép, +10% Tốc' },
  { id: 'garment', label: 'Giáp Vải (Garment)', icon: '👘', desc: 'Thủ Phép cao nhất, +20% Tốc, -20% MP' },
];

interface StarterWeaponOption {
  label: string;
  weapon: WeaponType;
  icon: string;
  tag: string;
}

const CN_WEAPONS: StarterWeaponOption[] = [
  { label: 'Kiếm + Khiên', weapon: 'sword', icon: '⚔️', tag: 'Vũ khí 1 tay + Khiên D1' },
  { label: 'Đao + Khiên', weapon: 'blade', icon: '🗡️', tag: 'Vũ khí 1 tay + Khiên D1' },
  { label: 'Thương', weapon: 'spear', icon: '🔱', tag: 'Vũ khí 2 tay D1' },
  { label: 'Đại Đao', weapon: 'glaive', icon: '🪓', tag: 'Vũ khí 2 tay D1' },
  { label: 'Cung', weapon: 'bow', icon: '🏹', tag: 'Vũ khí tầm xa D1' },
];

const EU_WEAPONS: StarterWeaponOption[] = [
  { label: 'Kiếm 2 Tay / Khiên', weapon: 'twohand', icon: '⚔️', tag: 'Đại Kiếm Tây Vực D1' },
  { label: 'Dao Găm / Nỏ', weapon: 'dagger', icon: '🗡️', tag: 'Song Dao Găm D1' },
  { label: 'Quyền Trượng Pháp Sư', weapon: 'staff', icon: '🪄', tag: 'Trượng Phép D1' },
  { label: 'Trượng Thuật Sĩ', weapon: 'warlock_rod', icon: '🔮', tag: 'Gậy Nguyền D1' },
  { label: 'Trượng Mục Sư', weapon: 'cleric_rod', icon: '✝️', tag: 'Quyền Trượng Thánh D1' },
  { label: 'Đàn Hạc', weapon: 'harp', icon: '🎵', tag: 'Đàn Hạc D1' },
];

export const TitleScreen: React.FC<Props> = ({ existingSave, devSave, onContinue, onDeleteDevSave, onCreateNew }) => {
  const [name, setName] = useState('Long Kiếm Khách');
  const [race, setRace] = useState<Race>('chinese');
  const [weaponIdx, setWeaponIdx] = useState(0);
  const [armorClass, setArmorClass] = useState<ArmorClass>('protector');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('normal');
  const [importErr, setImportErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const weapons = race === 'chinese' ? CN_WEAPONS : EU_WEAPONS;
  const current = weapons[weaponIdx] || weapons[0];

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedSave(String(reader.result || ''));
      if (parsed) {
        onContinue(parsed);
      } else {
        setImportErr('File Save .json không hợp lệ!');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      data-title-scroll="true"
      className="fixed inset-0 w-full h-full overflow-y-auto overflow-x-hidden sro-scroll-page bg-[radial-gradient(ellipse_at_top,_#2d1f12_0%,_#110c08_60%,_#070504_100%)] px-3 pt-4 pb-12 sm:p-6"
    >
      <div className="min-h-full flex items-start sm:items-center justify-center">
        <div className="sro-panel rounded-xl max-w-3xl w-full p-4 sm:p-6 md:p-8 space-y-5">
        {/* Header */}
        <div className="text-center border-b border-[#7a5d2e]/60 pb-5">
          <div className="text-xs tracking-[0.35em] text-amber-400/90 uppercase font-semibold">
            Silkroad Online Inspired • 2D Action RPG Offline
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold mt-2 bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 bg-clip-text text-transparent drop-shadow">
            CON ĐƯỜNG TƠ LỤA
          </h1>
          <p className="text-sm text-amber-100/75 mt-2">
            Thế giới mở Lv 1 → 120 • 7 Bảng Kỹ Năng Châu Á & 6 Lớp Châu Âu • Đập Đồ +15 • 10 Boss Unique • Thương/Tiêu/Đạo • Auto-Bot SBot
          </p>
        </div>

        {/* Continue Existing Main Save */}
        {existingSave && (
          <div className="sro-panel-light rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-amber-500/60">
            <div>
              <div className="text-xs text-amber-300 uppercase font-bold">💾 Bản Lưu Chính (Offline — Không bị DEV ghi đè)</div>
              <div className="text-lg font-bold text-amber-100">
                {existingSave.player.name} — Cấp {existingSave.player.level}{' '}
                <span className="text-xs text-amber-300/80">
                  ({existingSave.player.race === 'chinese' ? 'Châu Á' : 'Châu Âu'} • {existingSave.player.gold.toLocaleString()} Vàng)
                </span>
              </div>
            </div>
            <button
              onClick={() => onContinue(existingSave)}
              className="sro-btn-gold px-6 py-2.5 rounded-lg font-bold text-sm cursor-pointer w-full sm:w-auto"
            >
              ▶ Tiếp Tục Hành Trình
            </button>
          </div>
        )}

        {/* Separate DEV Save Slot ("SAVE TEST") + Delete DEV Save Button */}
        {devSave && (
          <div className="sro-panel-light rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-emerald-500/70 bg-emerald-950/25">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-emerald-500 text-black text-[10px] font-black uppercase tracking-wider">
                  SAVE TEST
                </span>
                <span className="text-xs text-emerald-300 uppercase font-bold">Bản Lưu DEV Riêng (Đã dùng công cụ DEV)</span>
              </div>
              <div className="text-base font-bold text-emerald-100 mt-1">
                {devSave.player.name} — Cấp {devSave.player.level}{' '}
                <span className="text-xs text-emerald-300/80">
                  ({devSave.player.race === 'chinese' ? 'Châu Á' : 'Châu Âu'} • {devSave.player.gold.toLocaleString()} Vàng • 💎 {(devSave.player.silk || 0).toLocaleString()} Silk)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                onClick={() => onContinue({ ...devSave, isDevSave: true })}
                className="sro-btn border-emerald-400 text-emerald-200 px-4 py-2 rounded-lg font-bold text-xs cursor-pointer flex-1 sm:flex-none"
              >
                🧪 Tiếp Tục Save DEV
              </button>
              <button
                onClick={() => onDeleteDevSave()}
                className="bg-red-950/90 hover:bg-red-900 border border-red-500 text-red-200 px-3 py-2 rounded-lg font-bold text-xs cursor-pointer"
              >
                🗑️ Xóa save DEV
              </button>
            </div>
          </div>
        )}

        {/* New Character Creation */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-amber-300 mb-1.5 font-semibold">
                Tên Hiệp Khách
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={22}
                placeholder="Nhập tên nhân vật..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#120d09] border border-[#8a6a34] text-amber-50 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-amber-300 mb-1.5 font-semibold">
                Chọn Chủng Tộc
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setRace('chinese'); setWeaponIdx(0); }}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-bold cursor-pointer transition ${
                    race === 'chinese'
                      ? 'bg-amber-900/60 border-amber-400 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                      : 'bg-[#17120d] border-[#5c4727] text-amber-200/70'
                  }`}
                >
                  🐉 Châu Á (Chinese)
                </button>
                <button
                  onClick={() => { setRace('european'); setWeaponIdx(0); }}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-bold cursor-pointer transition ${
                    race === 'european'
                      ? 'bg-blue-950/70 border-sky-400 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.3)]'
                      : 'bg-[#17120d] border-[#5c4727] text-amber-200/70'
                  }`}
                >
                  ⚜️ Châu Âu (European)
                </button>
              </div>
            </div>
          </div>

          {/* Starter Weapon Selection ONLY (Zero pre-allocated skills!) */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-amber-300 mb-2 font-semibold">
              Chọn Vũ Khí Khởi Đầu Tân Thủ (Bậc D1) — Vào game tự do mở [S] chọn đường build từ Lv 0
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {weapons.map((w, idx) => (
                <button
                  key={w.label}
                  onClick={() => setWeaponIdx(idx)}
                  className={`text-left p-2.5 sm:p-3 rounded-lg border cursor-pointer transition flex items-start gap-2 ${
                    weaponIdx === idx
                      ? 'bg-amber-950/75 border-amber-400 text-amber-50 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                      : 'bg-[#15100c] border-[#4e3b20] text-amber-100/80 hover:border-amber-600'
                  }`}
                >
                  <span className="text-lg sm:text-xl shrink-0 leading-none mt-0.5">{w.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs sm:text-sm leading-snug break-words">{w.label}</div>
                    <div className="text-[10px] sm:text-[11px] text-amber-200/70 leading-snug break-words mt-0.5">{w.tag}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Starter Armor Class Selection (Full 6-piece D1 Armor + 4-piece D1 Accessories!) */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-amber-300 mb-2 font-semibold">
              Chọn Loại Giáp Khởi Đầu (Full Bộ D1: Vũ khí + 6 Giáp + 4 Trang sức)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {ARMOR_OPTIONS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setArmorClass(a.id)}
                  className={`text-left p-2.5 rounded-lg border cursor-pointer transition flex items-start gap-2 ${
                    armorClass === a.id
                      ? 'bg-amber-950/75 border-amber-400 text-amber-50 shadow-[0_0_10px_rgba(251,191,36,0.22)]'
                      : 'bg-[#15100c] border-[#4e3b20] text-amber-100/80 hover:border-amber-600'
                  }`}
                >
                  <span className="text-lg shrink-0 leading-none mt-0.5">{a.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs leading-snug break-words">{a.label}</div>
                    <div className="text-[10px] text-amber-200/70 leading-snug break-words mt-0.5">{a.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty Selection (Dễ / Thường / Khó) */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-amber-300 mb-2 font-semibold">
              Chọn Độ Khó Hành Trình (Có thể đổi lại trong Cài Đặt)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['easy', 'normal', 'hard'] as GameDifficulty[]).map((dKey) => {
                const cfg = DIFFICULTY_CONFIG[dKey];
                const selected = difficulty === dKey;
                return (
                  <button
                    key={dKey}
                    onClick={() => setDifficulty(dKey)}
                    className={`text-left p-2.5 rounded-lg border cursor-pointer transition flex items-start gap-2 ${
                      selected
                        ? 'bg-amber-950/75 border-amber-400 text-amber-50 shadow-[0_0_10px_rgba(251,191,36,0.22)]'
                        : 'bg-[#15100c] border-[#4e3b20] text-amber-100/80 hover:border-amber-600'
                    }`}
                  >
                    <span className="text-lg shrink-0 leading-none mt-0.5">{cfg.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs leading-snug break-words" style={{ color: selected ? cfg.color : undefined }}>
                        {cfg.label}
                      </div>
                      <div className="text-[10px] text-amber-200/70 leading-snug break-words mt-0.5">{cfg.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() =>
                onCreateNew({
                  name,
                  race,
                  starterWeapon: current.weapon,
                  starterArmorClass: armorClass,
                  difficulty,
                })
              }
              className="sro-btn-gold flex-1 py-3 rounded-lg font-extrabold text-sm sm:text-base cursor-pointer tracking-wide"
            >
              ⚔️ TẠO NHÂN VẬT & BẮT ĐẦU PHIÊU LƯU
            </button>

            <button
              onClick={() => fileRef.current?.click()}
              className="sro-btn px-4 py-3 rounded-lg font-semibold text-sm cursor-pointer"
            >
              📂 Nhập File Save (.json)
            </button>
            <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
          </div>
          {importErr && <div className="text-red-400 text-xs text-center">{importErr}</div>}
        </div>
        </div>
      </div>
    </div>
  );
};
