import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('FitStreak ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--fs-canvas)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--fs-surface)] border border-[var(--fs-border)] rounded-2xl p-8 text-center shadow-lg">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-semibold text-[var(--fs-ink)] mb-2">Something went wrong</h1>
            <p className="text-sm text-[var(--fs-muted)] mb-6 leading-relaxed">
              Your saved activity data remains safe in your browser. Reload to continue tracking.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="fs-btn-accent inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload FitStreak
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
