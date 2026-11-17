import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info?.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-4 text-[#202124]">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#FF6B1A]">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-extrabold text-slate-900">
                সাময়িক সমস্যা হয়েছে / Something went wrong
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                পেজটি লোড করতে সাময়িক ত্রুটি দেখা দিয়েছে। নিচের বাটনে ক্লিক করে পেজটি রিলোড করুন।
              </p>
            </div>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0f] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>পুনরায় লোড করুন (Reload)</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
