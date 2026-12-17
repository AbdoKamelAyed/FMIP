import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: unknown): State {
    return {
      hasError: true,
      message: err instanceof Error ? err.message : String(err),
    };
  }

  render() {
    if (this.state.hasError) {
      const isModuleError =
        this.state.message.includes('Failed to fetch dynamically imported module') ||
        this.state.message.includes('Importing a module script failed') ||
        this.state.message.includes('ChunkLoadError');

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#080D19] p-6">
          <div className="max-w-lg w-full border border-rose-500/40 bg-white dark:bg-[#0E1629] p-6 rounded-xl shadow-lg">
            <h2 className="text-base font-semibold text-rose-600 dark:text-rose-400">
              {isModuleError ? 'App Module Update Required' : 'Application Runtime Boundary'}
            </h2>
            <p className="mt-2 text-xs font-mono text-slate-600 dark:text-slate-300 break-words">
              {this.state.message}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-lg"
              >
                Reload Workspace
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg"
              >
                Reset View
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
