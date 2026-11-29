import React from 'react';

interface Props {
  scope?: 'app' | 'modal' | 'hud' | 'tooltip';
  title?: string;
  resetKey?: string | number | null;
  onClose?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    const msg = error instanceof Error ? error.message : String(error || 'Lỗi hiển thị không xác định');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary:${this.props.scope || 'modal'}:${this.props.title || ''}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const scope = this.props.scope || 'modal';

    // Tooltip errors silently degrade without ever touching the game
    if (scope === 'tooltip') {
      return null;
    }

    // Compact non-blocking bar if HUD encounters a transient render error
    if (scope === 'hud') {
      return (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 sro-panel rounded-lg px-3 py-2 flex items-center gap-2 text-xs border-red-500">
          <span className="text-red-300 font-bold">⚠️ Lỗi HUD: {this.state.errorMessage}</span>
          <button onClick={this.handleRetry} className="sro-btn-gold px-2 py-0.5 rounded font-bold cursor-pointer">
            🔄 Khôi phục HUD
          </button>
        </div>
      );
    }

    // Isolated modal / tab fallback — game canvas & save keep running uninterrupted!
    if (scope === 'modal') {
      return (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="sro-panel rounded-xl max-w-md w-full p-5 border-2 border-red-500/80 space-y-3 text-center">
            <div className="text-3xl">⚠️</div>
            <h3 className="font-wuxia text-base font-extrabold text-red-300">
              {this.props.title ? `Lỗi hiển thị tại ${this.props.title}` : 'Bảng này gặp sự cố hiển thị'}
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              Trò chơi và bản lưu vẫn đang hoạt động an toàn. Chỉ riêng bảng này được cách ly để không làm sập game.
            </p>
            <div className="bg-black/60 border border-red-900/70 rounded p-2 text-[11px] text-red-200 font-mono break-all">
              {this.state.errorMessage}
            </div>
            <div className="flex justify-center gap-2 pt-1">
              <button onClick={this.handleRetry} className="sro-btn-gold px-4 py-1.5 rounded text-xs font-bold cursor-pointer">
                🔄 Thử Lại
              </button>
              {this.props.onClose && (
                <button onClick={this.props.onClose} className="sro-btn px-4 py-1.5 rounded text-xs font-bold cursor-pointer">
                  ✕ Đóng Bảng
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    // Root fallback — never a blank white screen
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#120d0a] p-4 text-amber-100">
        <div className="sro-panel rounded-xl max-w-md w-full p-6 border-2 border-red-500/80 space-y-3 text-center">
          <div className="text-4xl">🛡️</div>
          <h2 className="font-wuxia text-lg font-extrabold text-amber-300">
            Phát Hiện Sự Cố Giao Diện
          </h2>
          <p className="text-xs text-stone-300">
            Dữ liệu nhân vật của bạn đã được lưu an toàn trong IndexedDB. Nhấn bên dưới để khôi phục ngay mà không mất tiến trình.
          </p>
          <div className="bg-black/60 border border-red-900/70 rounded p-2 text-[11px] text-red-200 font-mono break-all">
            {this.state.errorMessage}
          </div>
          <div className="flex justify-center gap-2 pt-1">
            <button onClick={this.handleRetry} className="sro-btn-gold px-4 py-2 rounded text-xs font-bold cursor-pointer">
              🔄 Khôi Phục Giao Diện
            </button>
            <button onClick={() => window.location.reload()} className="sro-btn px-4 py-2 rounded text-xs font-bold cursor-pointer">
              ↻ Tải Lại Trang
            </button>
          </div>
        </div>
      </div>
    );
  }
}
