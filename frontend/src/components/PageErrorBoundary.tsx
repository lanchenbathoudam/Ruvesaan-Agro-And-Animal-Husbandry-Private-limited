import React from 'react'

interface State { failed: boolean }

/**
 * Phase 4.3: a lazy page file can fail to load (weak signal, or an open tab after
 * a new release removed the old files). Without this the screen goes blank.
 */
export class PageErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidUpdate(prev: { children: React.ReactNode }) {
    // Navigating to another page gives it a fresh chance to load.
    if (this.state.failed && prev.children !== this.props.children) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="glass rounded-3xl p-6 max-w-md space-y-3">
        <h2 className="text-base font-bold text-neutral-900 dark:text-white">This page could not load</h2>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">
          Check your internet connection, or the app may have been updated. Reload to try again.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
        >
          Reload
        </button>
      </div>
    )
  }
}

export default PageErrorBoundary
