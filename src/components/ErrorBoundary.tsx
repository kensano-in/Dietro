import { Component, type ReactNode } from 'react'

/** A crash in one screen shows a way out instead of a black page. */
export class ErrorBoundary extends Component<{ children: ReactNode; onClose?: () => void }, { error: string }> {
  override state = { error: '' }
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
  override render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="fixed inset-0 z-[70] grid place-content-center gap-3 bg-black p-6 text-center">
        <p className="font-bold">Something broke on this screen.</p>
        <p className="text-xs text-zinc-500">{this.state.error}</p>
        <button type="button" className="btn btn-primary" onClick={() => { if (this.props.onClose) { this.setState({ error: '' }); this.props.onClose() } else location.reload() }}>{this.props.onClose ? 'Close' : 'Reload'}</button>
      </div>
    )
  }
}
