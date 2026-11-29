import React, { useRef, useState } from 'react';
import { DIFFICULTY_CONFIG } from '../data/monstersAndBosses';
import { audioSys } from '../engine/AudioSynthesizer';
import { GameEngine } from '../engine/GameEngine';
import { exportSaveToJsonFile, parseImportedSave } from '../engine/SaveManager';
import { GameDifficulty, GraphicsQuality, OfflineRewardSummary, SaveDataV1 } from '../types/game';

interface Props {
  engine: GameEngine;
  devUnlocked?: boolean;
  onImportSave: (save: SaveDataV1) => void;
  onOpenDevPanel: () => void;
  onDeleteDevSave?: () => Promise<void> | void;
  onClose: () => void;
}

const QUALITY_OPTIONS: { id: GraphicsQuality; label: string; desc: string }[] = [
  { id: 'low', label: '🪶 Nhẹ (Mobile / Máy yếu)', desc: 'Tối đa 80 hạt VFX, DPR 1.0x, giảm mật độ cây/thời tiết để ưu tiên 60 FPS tuyệt đối.' },
  { id: 'medium', label: '⚖️ Cân bằng (Mặc định)', desc: 'Tối đa 160 hạt VFX, DPR 1.5x, đầy đủ tranh vẽ tay, vân giấy & ánh sáng đèn lồng.' },
  { id: 'high', label: '🎨 Đẹp tối đa (PC)', desc: 'Tối đa 260 hạt VFX, hoa đào bay, bụi nắng hoàng hôn & đầy đủ chi tiết hội họa cổ trang.' },
];

export const SettingsModal: React.FC<Props> = ({ engine, devUnlocked = false, onImportSave, onOpenDevPanel, onDeleteDevSave, onClose }) => {
  const [bgm, setBgm] = useState(engine.settings.bgmVolume);
  const [sfx, setSfx] = useState(engine.settings.sfxVolume);
  const [muted, setMuted] = useState(engine.settings.muted);
  const [forceMobile, setForceMobile] = useState(engine.settings.forceMobileUI);
  const [quality, setQuality] = useState<GraphicsQuality>(engine.settings.graphicsQuality);
  const [showFps, setShowFps] = useState(engine.settings.showFps);
  const [showDevBtn, setShowDevBtn] = useState(engine.settings.showDevButton);
  const [cameraZoom, setCameraZoom] = useState<number | null>(engine.settings.cameraZoom);
  const [difficulty, setDifficulty] = useState<GameDifficulty>(engine.player.difficulty || 'normal');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const applyAudio = (b: number, s: number, m: boolean) => {
    setBgm(b);
    setSfx(s);
    setMuted(m);
    engine.settings.bgmVolume = b;
    engine.settings.sfxVolume = s;
    engine.settings.muted = m;
    audioSys.bgmVolume = b;
    audioSys.sfxVolume = s;
    audioSys.muted = m;
    audioSys.applyVolumes();
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedSave(String(reader.result || ''));
      if (parsed) {
        onImportSave(parsed);
        onClose();
      } else {
        setMsg('File Save .json không hợp lệ!');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#7a5d2e]">
          <h2 className="text-lg font-extrabold text-amber-300">⚙️ CÀI ĐẶT ĐỒ HỌA, ÂM THANH & LƯU SAVE</h2>
          <button onClick={onClose} className="sro-btn px-3 py-1 rounded text-sm font-bold cursor-pointer">
            ✕ Đóng
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Difficulty Selector (Dễ / Thường / Khó) */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <span className="font-bold text-amber-300 text-sm">⚔️ Độ Khó Hành Trình</span>
              <span className="text-[11px] font-bold" style={{ color: DIFFICULTY_CONFIG[difficulty].color }}>
                Đang chọn: {DIFFICULTY_CONFIG[difficulty].icon} {DIFFICULTY_CONFIG[difficulty].label}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['easy', 'normal', 'hard'] as GameDifficulty[]).map((dKey) => {
                const cfg = DIFFICULTY_CONFIG[dKey];
                const active = difficulty === dKey;
                return (
                  <button
                    key={dKey}
                    onClick={() => {
                      setDifficulty(dKey);
                      engine.setDifficulty(dKey);
                      setMsg(`Đã chuyển Độ khó sang: ${cfg.icon} ${cfg.label} (${cfg.desc})`);
                    }}
                    className={`text-left p-2.5 rounded-lg border cursor-pointer transition ${
                      active
                        ? 'bg-amber-950/80 border-amber-400 text-amber-100'
                        : 'bg-black/40 border-[#523f22] text-stone-300 hover:border-amber-600'
                    }`}
                  >
                    <div className="font-bold text-xs" style={{ color: active ? cfg.color : undefined }}>
                      {cfg.icon} {cfg.label}
                    </div>
                    <div className="text-[10px] text-stone-300 mt-0.5">{cfg.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Graphics Quality Presets & FPS Counter */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300 text-sm">🎨 Cấu Hình Đồ Họa (Hand-Painted Wuxia 60 FPS)</span>
              <label className="flex items-center gap-1.5 cursor-pointer text-emerald-300 font-bold">
                <input
                  type="checkbox"
                  checked={showFps}
                  onChange={(e) => {
                    setShowFps(e.target.checked);
                    engine.settings.showFps = e.target.checked;
                    engine.emitHud();
                  }}
                />
                <span>Hiển thị FPS</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setQuality(opt.id);
                    engine.setGraphicsQuality(opt.id);
                    setMsg(`Đã chuyển mức đồ họa sang: ${opt.label}`);
                  }}
                  className={`text-left p-2.5 rounded-lg border cursor-pointer transition ${
                    quality === opt.id
                      ? 'bg-amber-950/80 border-amber-400 text-amber-100'
                      : 'bg-black/40 border-[#523f22] text-stone-300 hover:border-amber-600'
                  }`}
                >
                  <div className="font-bold text-xs">{opt.label}</div>
                  <div className="text-[10px] text-stone-400 mt-1">{opt.desc}</div>
                </button>
              ))}
            </div>
            {/* Camera Zoom Control (0.6x - 1.2x + Auto Mobile Zoom-out!) */}
            <div className="bg-black/40 rounded-lg p-2.5 border border-[#523f22] space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-amber-200">
                  📷 Độ Thu Phóng Camera:{' '}
                  <b className="text-sky-300">
                    {cameraZoom === null
                      ? `Tự động (${engine.getEffectiveCameraZoom().toFixed(2)}×)`
                      : `${cameraZoom.toFixed(2)}×`}
                  </b>
                </span>
                <button
                  onClick={() => {
                    setCameraZoom(null);
                    engine.setCameraZoom(null);
                    setMsg('Đã đặt Độ Thu Phóng Camera về Tự động theo màn hình!');
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    cameraZoom === null ? 'sro-btn-gold' : 'sro-btn'
                  }`}
                >
                  ✨ Tự động (Mobile 0.72×–0.78× / PC 1.0×)
                </button>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.2}
                step={0.04}
                value={cameraZoom ?? engine.getEffectiveCameraZoom()}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCameraZoom(val);
                  engine.setCameraZoom(val);
                }}
                className="w-full accent-amber-400"
              />
              <div className="flex justify-between text-[10px] text-stone-400">
                <span>0.6× (Góc nhìn siêu rộng)</span>
                <span>0.8× (Vừa điện thoại)</span>
                <span>1.0× (Chuẩn PC)</span>
                <span>1.2× (Cận cảnh)</span>
              </div>
            </div>
          </div>

          {/* Audio */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="font-bold text-amber-300 text-sm">🔊 Âm Thanh Offline (Web Audio API)</div>
            <div>
              <label className="flex justify-between"><span>Nhạc nền cổ phong (BGM):</span><b>{Math.round(bgm * 100)}%</b></label>
              <input type="range" min={0} max={1} step={0.05} value={bgm} onChange={(e) => applyAudio(Number(e.target.value), sfx, muted)} className="w-full" />
            </div>
            <div>
              <label className="flex justify-between"><span>Hiệu ứng chiến đấu (SFX):</span><b>{Math.round(sfx * 100)}%</b></label>
              <input type="range" min={0} max={1} step={0.05} value={sfx} onChange={(e) => applyAudio(bgm, Number(e.target.value), muted)} className="w-full" />
            </div>
            <div className="flex gap-3 pt-1 flex-wrap">
              <button onClick={() => applyAudio(bgm, sfx, !muted)} className="sro-btn px-3 py-1 rounded font-bold cursor-pointer">
                {muted ? '🔊 Bật Tiếng' : '🔇 Tắt Toàn Bộ Tiếng'}
              </button>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceMobile}
                  onChange={(e) => {
                    setForceMobile(e.target.checked);
                    engine.settings.forceMobileUI = e.target.checked;
                    engine.emitHud();
                  }}
                />
                <span>📱 Hiển thị Joystick & Nút cảm ứng Mobile</span>
              </label>
            </div>
          </div>

          {/* Dev Tools Quick Access (Locked behind Password or ?dev=1) */}
          <div className="sro-panel-light rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 border-emerald-600/60">
            <div>
              <div className="font-bold text-emerald-300 text-sm">
                {devUnlocked ? '🛠️ Bảng Công Cụ Dev Test Nhanh (Đã Mở Khóa)' : '🔒 Chế Độ DEV Đang Khóa (Cần Mật Khẩu hoặc ?dev=1)'}
              </div>
              {devUnlocked ? (
                <label className="flex items-center gap-2 cursor-pointer mt-1 text-stone-200">
                  <input
                    type="checkbox"
                    checked={showDevBtn}
                    onChange={(e) => {
                      setShowDevBtn(e.target.checked);
                      engine.settings.showDevButton = e.target.checked;
                      engine.emitHud();
                    }}
                  />
                  <span>Hiện nút 🛠️ Dev nổi trên màn hình</span>
                </label>
              ) : (
                <div className="text-[11px] text-stone-400 mt-0.5">
                  Chỉ dành cho kiểm thử — mọi thay đổi DEV sẽ lưu sang ô <b>SAVE TEST</b> riêng, không ghi đè Save Chính.
                </div>
              )}
            </div>
            <button
              onClick={() => {
                onClose();
                onOpenDevPanel();
              }}
              className="sro-btn-gold px-4 py-2 rounded font-bold cursor-pointer"
            >
              {devUnlocked ? '🛠️ Mở Dev Tools' : '🔐 Mở Khóa DEV'}
            </button>
          </div>

          {/* Offline Save / Export / Import */}
          <div className="sro-panel-light rounded-lg p-3 space-y-2">
            <div className="font-bold text-emerald-300 text-sm">
              💾 Lưu Trữ 100% Offline (IndexedDB + localStorage) {engine.isDevSession ? '— 🧪 Đang ở ô SAVE TEST' : '— Save Chính'}
            </div>
            <p className="text-stone-300">Game tự động lưu mỗi 30 giây và sau mỗi mốc quan trọng (Lên cấp, Đập đồ, Trả nhiệm vụ, Vào thành).</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={async () => {
                  await engine.saveNow();
                  setMsg(
                    engine.isDevSession
                      ? '✅ Đã lưu vào ô SAVE TEST (DEV) riêng — Save Chính không bị ảnh hưởng!'
                      : '✅ Đã lưu tiến trình vào Save Chính (IndexedDB) thành công!'
                  );
                }}
                className="sro-btn-gold px-3 py-1.5 rounded font-bold cursor-pointer"
              >
                💾 Lưu Ngay
              </button>
              <button
                onClick={() => {
                  exportSaveToJsonFile(engine.buildSavePayload());
                  setMsg('📤 Đã xuất file Save (.json) về máy!');
                }}
                className="sro-btn px-3 py-1.5 rounded font-bold cursor-pointer"
              >
                📤 Xuất File Save (.json)
              </button>
              <button onClick={() => fileRef.current?.click()} className="sro-btn px-3 py-1.5 rounded font-bold cursor-pointer">
                📂 Nhập File Save (.json)
              </button>
              <button
                onClick={async () => {
                  await engine.clearDevSave();
                  await onDeleteDevSave?.();
                  setMsg('🗑️ Đã xóa sạch ô SAVE TEST (DEV)! Bản lưu chính vẫn an toàn.');
                }}
                className="bg-red-950/90 hover:bg-red-900 border border-red-500 text-red-200 px-3 py-1.5 rounded font-bold cursor-pointer"
              >
                🗑️ Xóa save DEV
              </button>
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
            </div>
          </div>

          {/* Controls & Custom Sprite Manifest */}
          <div className="sro-panel-light rounded-lg p-3 space-y-1.5">
            <div className="font-bold text-amber-300 text-sm">⌨️ Phím Tắt PC & Thay Sprite Tùy Chỉnh</div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-stone-200">
              <div>• <b>WASD / Mũi tên / Chuột trái:</b> Di chuyển & Chọn mục tiêu</div>
              <div>• <b>Phím 1–0 / F1–F4:</b> Chiêu thức & Đổi thanh phím tắt</div>
              <div>• <b>Space:</b> Nhặt đồ gần nhất</div>
              <div>• <b>Tab:</b> Hóa Cuồng Nộ (Zerk)</div>
              <div>• <b>Z:</b> Bật / Tắt Auto-Bot SBot</div>
              <div>• <b>M / I / C / S / Y:</b> Bản đồ / Túi / Nhân vật / Kỹ năng / Giả kim</div>
              <div>• <b>Q / P / J:</b> Nhiệm vụ / Thú nuôi / 3 Nghề nghiệp</div>
              <div>• <b>Custom PNG:</b> Đặt ảnh vào <code>public/sprites/</code> & khai báo trong <code>manifest.json</code></div>
            </div>
          </div>

          {msg && <div className="text-center font-bold text-emerald-300">{msg}</div>}
        </div>
      </div>
    </div>
  );
};

export const OfflineRewardsModal: React.FC<{ summary: OfflineRewardSummary; onClose: () => void }> = ({ summary, onClose }) => {
  const mins = Math.floor(summary.elapsedSeconds / 60);
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3">
      <div className="sro-panel rounded-xl max-w-md w-full p-5 space-y-4 text-center">
        <h2 className="text-xl font-extrabold text-amber-300">🌙 CHIẾN LỢI PHẨM TREO MÁY NGOẠI TUYẾN</h2>
        <p className="text-xs text-stone-300">
          Bạn đã vắng mặt <b>{mins} phút</b> tại <b>{summary.zoneName}</b>. Auto-Bot đã tiêu diệt ước tính{' '}
          <b className="text-amber-200">{summary.killsEstimated} quái vật</b>!
        </p>
        <div className="sro-panel-light rounded-lg p-3 space-y-1 text-sm">
          <div className="text-emerald-300 font-bold">+{summary.expGained.toLocaleString()} EXP</div>
          <div className="text-amber-300 font-bold">+{summary.goldGained.toLocaleString()} Vàng</div>
          {summary.itemsFound.length > 0 && (
            <div className="pt-2 border-t border-[#5a4525] text-xs text-sky-300">
              Vật phẩm nhặt được: {summary.itemsFound.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ''}${i.name}`).join(', ')}
            </div>
          )}
        </div>
        <button onClick={onClose} className="sro-btn-gold w-full py-2.5 rounded-lg font-extrabold cursor-pointer">
          🎁 Nhận & Tiếp Tục Cày Cuốc
        </button>
      </div>
    </div>
  );
};
