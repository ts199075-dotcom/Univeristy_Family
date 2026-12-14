import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'حدث خطأ غير متوقع' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendlyMsg = `تعذر إتمام العملية (${parsed.operationType || 'read'}): ${parsed.error}`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] flex items-center justify-center p-6 transition-colors duration-200"
        >
          <div className="max-w-lg w-full bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-3xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-[#6D1D3A] dark:text-rose-300 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-2">
              حدث عطل مؤقت في الصفحة
            </h1>
            <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed mb-6 break-words">
              {friendlyMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة تحميل المنصة</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
