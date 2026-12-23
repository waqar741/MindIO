import { Component, type ReactNode } from "react";
/** Keeps the panel usable if a part of it fails. */
export class Crash extends Component<
  { children: ReactNode },
  { broken: boolean }
> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Tykdo’s panel stopped</h1>
        <p>
          Your conversations and automations are safe on this device. A running
          task carries on. Press Escape on its page to stop it.
        </p>
        <button className="primary" onClick={() => location.reload()}>
          Reopen the panel
        </button>
      </main>
    );
  }
}
