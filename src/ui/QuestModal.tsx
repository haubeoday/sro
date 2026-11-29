import React, { useState } from 'react';
import { QUEST_LIST } from '../data/quests';
import { GameEngine, HudSnapshot } from '../engine/GameEngine';
import { QuestCategory } from '../types/game';

interface Props {
  engine: GameEngine;
  hud: HudSnapshot;
  onClose: () => void;
}

const CATS: { id: QuestCategory; label: string }[] = [
  { id: 'main', label: '📖 Cốt Truyện (25 Chương)' },
  { id: 'inventory', label: '🎒 Mở Túi Đồ (+32 Ô)' },
  { id: 'hwan', label: '👑 Danh Hiệu Hwan' },
  { id: 'repeatable', label: '🔁 Cày Cuốc Lặp Lại' },
  { id: 'fgw', label: '🧧 Bộ Bùa Cổ FGW' },
];

export const QuestModal: React.FC<Props> = ({ engine, hud, onClose }) => {
  const { player } = hud;
  const [cat, setCat] = useState<QuestCategory>('main');

  const quests = QUEST_LIST.filter((q) => q.category === cat);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <h2 className="text-lg font-extrabold text-amber-300">📜 NHẬT KÝ NHIỆM VỤ (Q)</h2>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="flex gap-1.5 px-4 pt-3 pb-2 border-b border-[#5a4525]/60 flex-wrap">
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${cat === c.id ? 'sro-btn-gold' : 'sro-btn'}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {quests.map((q) => {
            const prog = player.quests[q.id];
            const prereqDone = !q.prereqQuestId || player.quests[q.prereqQuestId]?.status === 'turned_in';
            const canAccept = !prog && player.level >= q.minLevel && prereqDone;
            const isComplete = prog && (prog.status === 'completed' || prog.progress >= q.requiredCount) && prog.status !== 'turned_in';
            const isTurnedIn = prog?.status === 'turned_in';

            return (
              <div
                key={q.id}
                className={`sro-panel-light rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isTurnedIn ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-amber-200">{q.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-amber-300">Lv.{q.minLevel}+</span>
                    {isTurnedIn && <span className="text-[10px] text-emerald-400 font-bold">✅ ĐÃ TRẢ & NHẬN THƯỞNG</span>}
                    {isComplete && <span className="text-[10px] text-amber-300 font-bold">📌 ĐỦ MỤC TIÊU — CHƯA TRẢ</span>}
                  </div>
                  <p className="text-xs text-stone-300">{q.description}</p>
                  <div className="text-[11px] text-sky-300">
                    Mục tiêu: <b>{q.targetName}</b> — Tiến độ:{' '}
                    <b>{prog ? `${Math.min(prog.progress, q.requiredCount)}/${q.requiredCount}` : `0/${q.requiredCount}`}</b>
                  </div>
                  <div className="text-[11px] text-amber-300/90">
                    Phần thưởng: +{q.rewards.exp.toLocaleString()} EXP • +{q.rewards.gold.toLocaleString()} Vàng
                    {q.rewards.invSlots ? ` • +${q.rewards.invSlots} Ô Túi` : ''}
                    {q.rewards.itemRarity ? ` • Vũ Khí [${q.rewards.itemRarity.toUpperCase()}]` : ''}
                    {q.rewards.hwanTitle ? ` • Danh Hiệu Hwan Bậc ${q.rewards.hwanTitle}` : ''}
                  </div>
                </div>

                <div className="flex gap-2 shrink-0">
                  {canAccept && (
                    <button onClick={() => engine.acceptQuest(q.id)} className="sro-btn-gold px-3 py-1.5 rounded text-xs font-bold cursor-pointer">
                      Nhận Nhiệm Vụ
                    </button>
                  )}
                  {prog && prog.status === 'active' && !isComplete && (
                    <button
                      onClick={() => {
                        engine.navigateToZone(q.targetZoneId);
                        onClose();
                      }}
                      className="sro-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                    >
                      🧭 Tự Dẫn Đường
                    </button>
                  )}
                  {isComplete && (
                    <button onClick={() => engine.turnInQuest(q.id)} className="sro-btn-gold px-3 py-1.5 rounded text-xs font-bold cursor-pointer animate-pulse">
                      🎁 Trả Nhiệm Vụ
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
