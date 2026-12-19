import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Hitilafu isiyotarajiwa imetokea.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center px-5 bg-[#F9F9F7] text-[#111827]">
          <div className="max-w-md w-full p-8 rounded-lg border border-[#E4E6E8] bg-white space-y-4">
            <h1 className="font-display text-2xl font-semibold">
              Kuna tatizo limetokea
            </h1>
            <p className="text-sm text-[#4B5563]">
              Tafadhali pakia upya ukurasa au wasiliana na msimamizi ikiwa tatizo
              litaendelea.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#142A49]"
            >
              Pakia Upya
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
