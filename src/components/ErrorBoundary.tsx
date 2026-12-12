import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ralat tidak dijangka telah berlaku.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let readableMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error) {
          readableMessage = `${parsed.error} (Operasi: ${parsed.operationType || '-'}, Laluan: ${parsed.path || '-'})`;
        }
      } catch {
        // Keep original string if not JSON
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-3 text-red-700 mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900">
                Ralat Sistem Pengurusan Disiplin
              </h2>
            </div>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Aplikasi menghadapi gangguan semasa memproses data pangkalan data atau paparan. Sila muat semula halaman atau cuba sebentar lagi.
            </p>
            <div className="bg-slate-100 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-700 break-words mb-6">
              {readableMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2544] text-white text-sm font-medium rounded-lg hover:bg-[#1A365D] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Semula Sistem
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
