import { Component, type ReactNode } from 'react';

declare global {
  interface Window {
    __ttRepair?: () => void;
  }
}

/** Shows what went wrong, with a way out, instead of a blank screen. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Tide & Tackle crashed', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const details = `${error.message}\n${(error.stack ?? '').split('\n').slice(0, 6).join('\n')}`;
    return (
      <div className="crash">
        <h1>Something went wrong</h1>
        <p>The app hit an error on this screen. Your spots and catches are safe on this phone.</p>
        <pre className="crash-details">{details}</pre>
        <div className="crash-actions">
          <button className="btn primary" onClick={() => { location.hash = '#/spots'; location.reload(); }}>Go to Spots</button>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
          <button className="btn" onClick={() => void navigator.clipboard?.writeText(details)}>Copy error</button>
          <button className="btn" onClick={() => (window.__ttRepair ? window.__ttRepair() : location.reload())}>Repair app</button>
        </div>
        <p className="muted small">If it keeps happening, tap Copy error and send it on so it can be fixed.</p>
      </div>
    );
  }
}
