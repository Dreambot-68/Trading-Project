import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  label?: string;
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-bear-500/35 bg-obsidian-900 px-6 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-bear-500/40 bg-bear-500/12 text-bear-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold tracking-wide text-[#EDF1F7]">
              {this.props.label ? `${this.props.label} Interrupted` : 'Module Interrupted'}
            </h3>
            <p className="max-w-md font-mono text-xs text-[#8D9BB0]">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-obsidian-600 bg-obsidian-800 px-3 py-1.5 text-xs font-medium text-[#EDF1F7] transition hover:border-gold-500/50 hover:bg-obsidian-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reload Module
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
