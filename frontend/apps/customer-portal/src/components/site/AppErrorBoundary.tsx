import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Rào chắn lỗi cấp ứng dụng: bảo đảm mọi lỗi runtime ngoài ý muốn không làm trắng toàn bộ trang web.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[CustomerPortal] Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-mist px-6 py-16 text-ink">
        <div className="w-full max-w-md rounded-4xl border border-line bg-white p-8 text-center shadow-sm">
          <p className="text-[11px] font-bold tracking-[0.2em] text-muted uppercase">Mekong Auto</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink">
            Đã xảy ra sự cố hiển thị
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
            Trang web vừa gặp lỗi ngoài ý muốn trên thiết bị hiện tại. Bạn có thể tải lại trang hoặc
            quay về trang chủ để tiếp tục.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-ink px-6 text-[13px] font-bold text-white transition-colors hover:bg-ink-3"
            >
              Tải lại trang
            </button>
            <a
              href="/customer"
              className="inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-6 text-[13px] font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
            >
              Về trang chủ
            </a>
          </div>
        </div>
      </div>
    );
  }
}
