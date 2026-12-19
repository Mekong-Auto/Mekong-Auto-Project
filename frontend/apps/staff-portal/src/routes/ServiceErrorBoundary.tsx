import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

interface ServiceErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface ServiceErrorBoundaryState {
  error: Error | null;
}

class ServiceErrorBoundaryInner extends Component<
  ServiceErrorBoundaryProps,
  ServiceErrorBoundaryState
> {
  state: ServiceErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ServiceErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: ServiceErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ServiceErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto my-8 max-w-xl rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-wider text-red-600 uppercase">
          Lỗi hiển thị phân hệ Xưởng dịch vụ
        </p>
        <h2 className="mt-2 text-lg font-bold text-slate-900">
          Không thể tải màn hình này
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Dữ liệu phản hồi từ dịch vụ xưởng tạm thời gặp sự cố hoặc không đúng định dạng.
          Bạn có thể thử tải lại trang hoặc chuyển sang mục khác.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Thử lại
          </button>
          <Link
            to="/staff"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Về trang tổng quan
          </Link>
        </div>
      </div>
    );
  }
}

export function ServiceErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  return (
    <ServiceErrorBoundaryInner resetKey={`${pathname}${search}`}>
      {children}
    </ServiceErrorBoundaryInner>
  );
}
