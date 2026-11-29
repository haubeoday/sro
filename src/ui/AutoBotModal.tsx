import React from 'react';
import { getSkillDef } from '../engine/CombatSystem';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { skillIconBakery } from '../engine/SkillIconBakery';
import { bindSkillTooltip } from './GameTooltip';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

export const AutoBotModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player, autoBot } = hud;

  const updateBot = (patch: Partial<typeof autoBot>) => {
    Object.assign(engine.autoBot, patch);
    engine.emitHud();
  };

  const learnedSkills = Object.entries(player.skills)
    .filter(([, r]) => r > 0)
    .map(([id]) => getSkillDef(id))
    .filter((s): s is NonNullable<typeof s> => !!s && s.kind !== 'passive');

  const attackList = learnedSkills.filter((s) => s.kind === 'attack' || s.kind === 'aoe' || s.kind === 'nuke' || s.kind === 'debuff');
  const buffList = learnedSkills.filter((s) => s.kind === 'buff' || s.kind === 'summon');
  const imbueList = learnedSkills.filter((s) => s.kind === 'imbue');

  const toggleArr = (arr: string[], id: string) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-extrabold text-sky-300">🤖 CẤU HÌNH AUTO-BOT (CHUẨN SBOT / MBOT — Z)</h2>
            <button
              onClick={() => engine.toggleAutoBot()}
              className={`px-4 py-1 rounded font-extrabold text-xs cursor-pointer ${
                autoBot.enabled ? 'bg-red-700 text-white border border-red-300' : 'sro-btn-gold'
              }`}
            >
              {autoBot.enabled ? '⏹️ DỪNG BOT' : '▶️ BẮT ĐẦU TRAIN'}
            </button>
          </div>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* 1. Train Area & Potions */}
          <div className="sro-panel-light rounded-lg p-3 space-y-3">
            <div className="font-bold text-amber-300 text-sm">📍 Vùng Train & Tự Động Hồi Phục</div>
            <div className="flex items-center justify-between bg-black/40 p-2 rounded">
              <span>Tâm hiện tại: ({Math.round(autoBot.centerX)}, {Math.round(autoBot.centerY)})</span>
              <button
                onClick={() => updateBot({ centerX: player.x, centerY: player.y })}
                className="sro-btn-gold px-2.5 py-1 rounded font-bold cursor-pointer"
              >
                Đặt Tâm Tại Đây
              </button>
            </div>
            <div>
              <label className="flex justify-between">
                <span>Bán kính Vùng Train:</span>
                <b className="text-sky-300">{autoBot.radius} px</b>
              </label>
              <input
                type="range"
                min={200}
                max={1200}
                step={40}
                value={autoBot.radius}
                onChange={(e) => updateBot({ radius: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-2.5 py-2 text-[11px] text-amber-200/90 leading-snug">
              🧪 Cấu hình <b>Tự động bơm Máu (HP) / Mana (MP)</b> đã được gom gọn về một chỗ duy nhất tại <b>Bảng Nhân Vật [C]</b> (hiện tại: HP {autoBot.autoHpEnabled ? `≤ ${autoBot.hpPotThreshold}%` : 'Tắt'} • MP {autoBot.autoMpEnabled ? `≤ ${autoBot.mpPotThreshold}%` : 'Tắt'}).
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.useUniversalPill}
                  onChange={(e) => updateBot({ useUniversalPill: e.target.checked })}
                />
                <span>Tự dùng Thuốc Giải Độc (Universal Pill) khi dính trạng thái</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoZerkOnSpecial}
                  onChange={(e) => updateBot({ autoZerkOnSpecial: e.target.checked })}
                />
                <span>Tự bật Cuồng Nộ (Zerk) khi gặp Giant / Party / Boss Unique</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.offlineIdleEnabled}
                  onChange={(e) => updateBot({ offlineIdleEnabled: e.target.checked })}
                />
                <span>🌙 Bật Treo Máy Ngoại Tuyến (Nhận thưởng khi tắt game quay lại)</span>
              </label>
            </div>
          </div>

          {/* 2. Skills Rotation */}
          <div className="sro-panel-light rounded-lg p-3 space-y-3">
            <div className="font-bold text-amber-300 text-sm">⚔️ Rotation Chiêu Thức, Buff & Imbue</div>

            <div>
              <div className="text-[11px] text-amber-200 font-bold mb-1">Chiêu Tấn Công (Chọn để Auto đánh):</div>
              <div className="flex flex-wrap gap-1">
                {attackList.map((s) => {
                  const active = autoBot.attackSkills.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      {...bindSkillTooltip(s, player.skills[s.id] || 1)}
                      onClick={() => updateBot({ attackSkills: toggleArr(autoBot.attackSkills, s.id) })}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer border flex items-center gap-1.5 ${
                        active ? 'bg-amber-700/80 border-amber-300 text-white font-bold' : 'bg-black/40 border-[#4e3b20] text-stone-400'
                      }`}
                    >
                      <img src={skillIconBakery.getIconUrl(s.id, s.mastery, s.kind)} className="w-5 h-5 rounded-sm" alt={s.name} />
                      <span>{s.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-sky-200 font-bold mb-1">Chiêu Buff Tự Duy Trì:</div>
              <div className="flex flex-wrap gap-1">
                {buffList.map((s) => {
                  const active = autoBot.buffSkills.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      {...bindSkillTooltip(s, player.skills[s.id] || 1)}
                      onClick={() => updateBot({ buffSkills: toggleArr(autoBot.buffSkills, s.id) })}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer border flex items-center gap-1.5 ${
                        active ? 'bg-sky-700/80 border-sky-300 text-white font-bold' : 'bg-black/40 border-[#4e3b20] text-stone-400'
                      }`}
                    >
                      <img src={skillIconBakery.getIconUrl(s.id, s.mastery, s.kind)} className="w-5 h-5 rounded-sm" alt={s.name} />
                      <span>{s.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {imbueList.length > 0 && (
              <div>
                <div className="text-[11px] text-orange-300 font-bold mb-1">Tự Bật Imbue Nguyên Tố:</div>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    onClick={() => updateBot({ imbueSkill: null })}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer border ${
                      !autoBot.imbueSkill ? 'bg-stone-700 border-stone-300 text-white' : 'bg-black/40 border-[#4e3b20]'
                    }`}
                  >
                    Tắt
                  </button>
                  {imbueList.map((s) => (
                    <button
                      key={s.id}
                      {...bindSkillTooltip(s, player.skills[s.id] || 1)}
                      onClick={() => updateBot({ imbueSkill: s.id })}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer border flex items-center gap-1.5 ${
                        autoBot.imbueSkill === s.id ? 'bg-orange-700 border-orange-300 text-white font-bold' : 'bg-black/40 border-[#4e3b20]'
                      }`}
                    >
                      <img src={skillIconBakery.getIconUrl(s.id, s.mastery, s.kind)} className="w-5 h-5 rounded-sm" alt={s.name} />
                      <span>{s.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Loot Filter */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="font-bold text-amber-300 text-sm">🎒 Bộ Lọc Nhặt Đồ (Loot Filter)</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['gold', '💰 Vàng'],
                  ['elixir', '⚗️ Luyện Kim Dược (Elixir)'],
                  ['stones', '💎 Đá Giả Kim & Bột May Mắn'],
                  ['materials', '🌀 Đá Không Gian / Bùa Cổ'],
                  ['sealEquip', '✨ Đồ SOS / SOM / SUN'],
                  ['magicEquip', '🔵 Trang Bị Xanh (Magic)'],
                  ['normalEquip', '⚪ Trang Bị Thường (Trắng)'],
                  ['potions', '🧪 Bình Máu / MP'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoBot.lootFilter[key]}
                    onChange={(e) =>
                      updateBot({ lootFilter: { ...autoBot.lootFilter, [key]: e.target.checked } })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 4. Auto Town Loop */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="font-bold text-emerald-300 text-sm">🔄 Vòng Lặp Về Thành Tự Động (Auto Town Loop)</div>
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={autoBot.autoTownLoop.enabled}
                onChange={(e) =>
                  updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, enabled: e.target.checked } })
                }
              />
              <span>Kích hoạt Auto Town Loop (Chỉ về khi hết sạch bình hoặc đầy túi!)</span>
            </label>
            <div className="bg-black/35 rounded p-2 space-y-1.5 border border-[#4e3b20]">
              <div className="text-[11px] font-bold text-amber-200">Điều kiện kích hoạt Về Thành:</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoTownLoop.returnOnOutOfHpPot ?? true}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, returnOnOutOfHpPot: e.target.checked } })
                  }
                />
                <span>❤️ Về thành khi hết sạch bình HP trong túi (HP Pot = 0)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoTownLoop.returnOnOutOfMpPot ?? true}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, returnOnOutOfMpPot: e.target.checked } })
                  }
                />
                <span>💧 Về thành khi hết sạch bình MP trong túi (MP Pot = 0)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoTownLoop.returnOnFullInv}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, returnOnFullInv: e.target.checked } })
                  }
                />
                <span>🎒 Về thành bán đồ khi đầy túi đồ (100%)</span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoTownLoop.sellNormalEquip}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, sellNormalEquip: e.target.checked } })
                  }
                />
                <span>Bán đồ trắng rác</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBot.autoTownLoop.depositSeals}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, depositSeals: e.target.checked } })
                  }
                />
                <span>Cất SOS/SOM/SUN vào Kho</span>
              </label>
              <div>
                <span>Mua đủ Bình HP:</span>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={autoBot.autoTownLoop.targetHpPotCount}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, targetHpPotCount: Number(e.target.value) } })
                  }
                  className="w-full bg-black/50 border border-[#5a4525] rounded px-2 py-0.5 mt-0.5"
                />
              </div>
              <div>
                <span>Mua đủ Bình MP:</span>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={autoBot.autoTownLoop.targetMpPotCount}
                  onChange={(e) =>
                    updateBot({ autoTownLoop: { ...autoBot.autoTownLoop, targetMpPotCount: Number(e.target.value) } })
                  }
                  className="w-full bg-black/50 border border-[#5a4525] rounded px-2 py-0.5 mt-0.5"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
