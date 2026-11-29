import React from 'react';
import { DIFFICULTY_CONFIG } from '../data/monstersAndBosses';
import { HWAN_TITLES } from '../data/quests';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
  onOpenInventory?: () => void;
}

const JOB_META: Record<string, { label: string; color: string; icon: string }> = {
  none: { label: 'Chưa gia nhập nghề', color: '#a8a29e', icon: '🧭' },
  trader: { label: 'Thương Nhân (Trader)', color: '#fbbf24', icon: '🐪' },
  hunter: { label: 'Bảo Tiêu (Hunter)', color: '#38bdf8', icon: '🛡️' },
  thief: { label: 'Đạo Tặc (Thief)', color: '#f87171', icon: '🗡️' },
};

export const CharacterModal: React.FC<Props> = ({ engine, hud, onClose, onOpenInventory }) => {
  const { player, stats, autoBot } = hud;
  const hwan = HWAN_TITLES[player.hwanTitle] || HWAN_TITLES[0];
  const diffCfg = DIFFICULTY_CONFIG[player.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;
  const jobInfo = JOB_META[player.job] || JOB_META.none;
  const expPct = Math.min(100, Math.max(0, (player.exp / Math.max(1, player.expToNext)) * 100));

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-wuxia text-lg font-extrabold text-amber-300">
              👤 THÔNG TIN NHÂN VẬT (C)
            </h2>
            <span className="text-xs px-2 py-0.5 rounded bg-black/50 border border-amber-600/50 text-amber-200 font-bold">
              {player.name} • Lv.{player.level}
            </span>
            <span
              className="text-xs px-2 py-0.5 rounded bg-black/50 border border-amber-600/50 font-bold"
              style={{ color: diffCfg.color }}
              title={diffCfg.desc}
            >
              {diffCfg.icon} Độ khó: {diffCfg.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenInventory && (
              <button
                onClick={onOpenInventory}
                className="sro-btn-gold px-2.5 py-1 rounded text-xs font-bold cursor-pointer"
              >
                🎒 Trang Bị & Túi [I]
              </button>
            )}
            <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
              ✕ Đóng
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* Identity Banner + EXP Bar */}
          <div className="sro-panel-light rounded-xl p-3.5 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-[#5a4525]/60">
                <div className="text-[10px] text-stone-400">Chủng tộc</div>
                <div className="font-bold text-amber-200">
                  {player.race === 'chinese' ? '🐉 Châu Á (Chinese)' : '🦁 Châu Âu (European)'}
                </div>
              </div>
              <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-[#5a4525]/60">
                <div className="text-[10px] text-stone-400">Danh hiệu Hwan</div>
                <div className="font-bold truncate" style={{ color: hwan.color }}>
                  👑 {hwan.name}
                </div>
              </div>
              <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-[#5a4525]/60">
                <div className="text-[10px] text-stone-400">Nghề nghiệp (Job)</div>
                <div className="font-bold truncate" style={{ color: jobInfo.color }}>
                  {jobInfo.icon} {jobInfo.label}
                </div>
              </div>
              <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-[#5a4525]/60">
                <div className="text-[10px] text-stone-400">Cấp Nghề & Quái hạ</div>
                <div className="font-bold text-emerald-300">
                  {player.job !== 'none' ? `Hạng ${player.jobLevel}` : '—'} • ⚔️ {player.totalKills.toLocaleString()}
                </div>
              </div>
            </div>

            {/* EXP Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-bold text-emerald-300">Kinh nghiệm (EXP) — Cấp {player.level} / 120</span>
                <span className="text-amber-100/90 font-semibold">
                  {player.exp.toLocaleString()} / {player.expToNext.toLocaleString()} ({expPct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-3 bg-black/80 rounded border border-emerald-700/70 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-green-300 transition-all duration-150"
                  style={{ width: `${expPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 2-Column Core Layout: Left = STR/INT Allocation + Mastery | Right = Full Combat Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Left: Potential Points (STR & INT with Base + Bonus breakdown) */}
            <div className="space-y-3">
              <div className="sro-panel-light rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#5a4525]/70 pb-2">
                  <span className="font-wuxia font-bold text-amber-200 text-sm">⚡ Phân Bổ Điểm Tiềm Năng</span>
                  <span className="px-2.5 py-0.5 rounded bg-amber-950/90 border border-amber-400/70 text-amber-300 font-black text-sm">
                    Còn: {player.statPoints}
                  </span>
                </div>

                {/* STR */}
                <div className="bg-black/40 p-2.5 rounded-lg border border-red-900/50 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-red-400 text-sm">
                        STR (Sức mạnh): {player.str}
                        {stats.bonusStr > 0 && (
                          <span className="text-emerald-300 ml-1 font-bold">+{stats.bonusStr}</span>
                        )}
                        <span className="text-stone-400 text-xs font-normal ml-1.5">
                          = {player.str + stats.bonusStr}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-300">
                        Tăng HP tối đa, Công/Thủ Vật lý & Cân bằng Vật lý.
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {[1, 5, 10].map((n) => (
                        <button
                          key={n}
                          disabled={player.statPoints < 1}
                          onClick={() => engine.allocateStat('str', n)}
                          className="sro-btn px-2 py-1 rounded text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          +{n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* INT */}
                <div className="bg-black/40 p-2.5 rounded-lg border border-sky-900/50 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sky-400 text-sm">
                        INT (Trí tuệ): {player.int}
                        {stats.bonusInt > 0 && (
                          <span className="text-emerald-300 ml-1 font-bold">+{stats.bonusInt}</span>
                        )}
                        <span className="text-stone-400 text-xs font-normal ml-1.5">
                          = {player.int + stats.bonusInt}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-300">
                        Tăng MP tối đa, Công/Thủ Phép thuật & Cân bằng Phép.
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {[1, 5, 10].map((n) => (
                        <button
                          key={n}
                          disabled={player.statPoints < 1}
                          onClick={() => engine.allocateStat('int', n)}
                          className="sro-btn px-2 py-1 rounded text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          +{n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mastery Budget Info (SP-Free) */}
              <div className="sro-panel-light rounded-xl p-3 text-xs space-y-1.5">
                <div className="font-bold text-amber-300">📖 Quỹ Điểm Bảng Kỹ Năng (Mastery)</div>
                <div className="flex justify-between">
                  <span>
                    Đã phân bổ: <b className="text-amber-200">{stats.currentMasterySum} / {stats.maxMasterySum}</b>
                  </span>
                  <span className="text-emerald-300 font-bold">
                    Còn lại: {Math.max(0, stats.maxMasterySum - stats.currentMasterySum)}
                  </span>
                </div>
                <div className="text-[11px] text-stone-300">
                  {player.race === 'chinese'
                    ? 'Châu Á: Quỹ = Cấp × 3 (Tối đa 360 ở Lv.120 — full 3 bảng 120/120).'
                    : 'Châu Âu: Quỹ = Cấp × 2 (Tối đa 240 ở Lv.120 — full 2 bảng 120/120).'}
                </div>
              </div>

              {/* SINGLE UNIFIED SOURCE OF TRUTH FOR AUTO-POTION (C5) */}
              <div data-char-autopot="true" className="sro-panel-light rounded-xl p-3.5 text-xs space-y-2.5 border-emerald-500/50">
                <div className="flex items-center justify-between border-b border-[#5a4525]/70 pb-1.5">
                  <span className="font-wuxia font-bold text-emerald-300 text-sm">🧪 Tự Động Bơm Máu / Mana</span>
                  <span className="text-[10px] text-stone-400">Tự lưu Save</span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-red-300">
                      <input
                        data-autopot-hp-toggle="true"
                        type="checkbox"
                        checked={autoBot.autoHpEnabled}
                        onChange={(e) => engine.setAutoPotionSettings({ autoHpEnabled: e.target.checked })}
                      />
                      <span>❤️ Tự uống Bình HP khi dưới:</span>
                    </label>
                    <span data-autopot-hp-val="true" className="font-black text-red-200">{autoBot.hpPotThreshold}%</span>
                  </div>
                  <input
                    data-autopot-hp-range="true"
                    type="range"
                    min={10}
                    max={95}
                    step={5}
                    disabled={!autoBot.autoHpEnabled}
                    value={autoBot.hpPotThreshold}
                    onChange={(e) => engine.setAutoPotionSettings({ hpPotThreshold: Number(e.target.value) })}
                    className="w-full accent-red-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-sky-300">
                      <input
                        data-autopot-mp-toggle="true"
                        type="checkbox"
                        checked={autoBot.autoMpEnabled}
                        onChange={(e) => engine.setAutoPotionSettings({ autoMpEnabled: e.target.checked })}
                      />
                      <span>💧 Tự uống Bình MP khi dưới:</span>
                    </label>
                    <span data-autopot-mp-val="true" className="font-black text-sky-200">{autoBot.mpPotThreshold}%</span>
                  </div>
                  <input
                    data-autopot-mp-range="true"
                    type="range"
                    min={10}
                    max={95}
                    step={5}
                    disabled={!autoBot.autoMpEnabled}
                    value={autoBot.mpPotThreshold}
                    onChange={(e) => engine.setAutoPotionSettings({ mpPotThreshold: Number(e.target.value) })}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Right: Detailed Combat Stats */}
            <div className="sro-panel-light rounded-xl p-3.5 space-y-2">
              <div className="font-wuxia font-bold text-amber-300 text-sm border-b border-[#5a4525]/70 pb-1.5">
                ⚔️ Bảng Chỉ Số Chiến Đấu Chi Tiết
              </div>
              <div className="grid grid-cols-1 gap-y-1.5 text-xs">
                <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                  <span className="text-stone-300">❤️ Sinh Lực (HP Tối đa)</span>
                  <b className="text-red-300">{Math.round(player.hp).toLocaleString()} / {stats.maxHp.toLocaleString()}</b>
                </div>
                <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                  <span className="text-stone-300">💧 Nội Lực (MP Tối đa)</span>
                  <b className="text-sky-300">{Math.round(player.mp).toLocaleString()} / {stats.maxMp.toLocaleString()}</b>
                </div>
                <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                  <span className="text-stone-300">⚔️ Công Vật Lý</span>
                  <b className="text-amber-200">{stats.phyAtkMin.toLocaleString()} ~ {stats.phyAtkMax.toLocaleString()}</b>
                </div>
                <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                  <span className="text-stone-300">🔮 Công Phép Thuật</span>
                  <b className="text-purple-300">{stats.magAtkMin.toLocaleString()} ~ {stats.magAtkMax.toLocaleString()}</b>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">🛡️ Thủ Vật Lý</span>
                    <b className="text-amber-100">{stats.phyDef}</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">✨ Thủ Phép</span>
                    <b className="text-sky-200">{stats.magDef}</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">⚖️ Cân bằng VL</span>
                    <b className="text-amber-200">{Math.round(stats.phyBalance * 100)}%</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">⚖️ Cân bằng Phép</span>
                    <b className="text-sky-200">{Math.round(stats.magBalance * 100)}%</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">💥 Chí Mạng</span>
                    <b className="text-yellow-300">{stats.critRate}% (×{stats.critDmgMult.toFixed(2)})</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">🔰 Đỡ Đòn (Block)</span>
                    <b className="text-blue-300">{stats.blockRate}%</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">💨 Né Tránh (Parry)</span>
                    <b className="text-emerald-300">{stats.parryRate}%</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">🏃 Tốc Chạy</span>
                    <b className="text-stone-100">{stats.moveSpeed} px/s</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">🍀 May mắn Giả Kim</span>
                    <b className="text-emerald-300">+{stats.alchemyLucky}%</b>
                  </div>
                  <div className="flex justify-between bg-black/35 px-2.5 py-1 rounded">
                    <span className="text-stone-300">🔥 Kháng Trạng Thái</span>
                    <b className="text-orange-300">{stats.statusResistPct}%</b>
                  </div>
                </div>
                {stats.snowShieldPct > 0 && (
                  <div className="flex justify-between bg-cyan-950/50 border border-cyan-700/60 px-2.5 py-1 rounded">
                    <span className="text-cyan-200">❄️ Tuyết Thuẫn Đang Bật</span>
                    <b className="text-cyan-300">Hấp thụ {stats.snowShieldPct}% bằng MP</b>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
