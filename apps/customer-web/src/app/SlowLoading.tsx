import { useEffect, useState } from 'react';
import { LoadingState } from '../components/ui/AsyncState';

/** Page loader that offers a reload if loading takes unusually long. */
export function SlowLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10_000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="page shell">
      <LoadingState label="Loading page" />
      {slow && (
        <p className="app-recovery-slow">
          Taking longer than usual. <button className="button button--secondary" type="button" onClick={() => window.location.reload()}>Reload</button>
        </p>
      )}
    </div>
  );
}
