import { Component, type ReactNode } from 'react';
import { resetSiteData } from './chunkRecovery';

interface State { failed: boolean }

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-recovery" role="alert">
        <strong>GYAMI Global</strong>
        <h1>This page didn’t load properly</h1>
        <p>Please reload. If it still doesn’t open, reset the saved site data on this device.</p>
        <div className="app-recovery-actions">
          <button className="button button--primary" type="button" onClick={() => window.location.reload()}>Reload</button>
          <button className="button button--secondary" type="button" onClick={resetSiteData}>Reset site data</button>
        </div>
      </div>
    );
  }
}
