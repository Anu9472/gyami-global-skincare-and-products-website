import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const HOLD_MS = 1500;
const HANDOFF_MS = 560;
const GOLDEN_ANGLE = 137.508;
const PETAL_COLOURS = ['#f8dfa0', '#d7a73e', '#fff3d6', '#c98bd6'];

export function OrderTick({ className = '' }: { className?: string }) {
  return <div className={`order-tick ${className}`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5.5 12.6l4.3 4.3 8.7-9.4" pathLength={1} /></svg></div>;
}

/** Petals thrown outwards from the tick. Positions are fixed, so every order gets the same burst. */
function PetalBurst() {
  return <>{Array.from({ length: 34 }, (_, index) => {
    const angle = (index * GOLDEN_ANGLE * Math.PI) / 180;
    const reach = 110 + ((index * 53) % 170);
    const style = {
      '--x': `${Math.round(Math.cos(angle) * reach)}px`,
      '--y': `${Math.round(Math.sin(angle) * reach)}px`,
      '--turn': `${180 + ((index * 97) % 420)}deg`,
      '--size': `${6 + (index % 4) * 2}px`,
      '--delay': `${(index % 5) * 25}ms`,
      background: PETAL_COLOURS[index % PETAL_COLOURS.length],
    } as CSSProperties;
    return <i key={index} style={style} />;
  })}</>;
}

/** A light fall of petals over the order header once the page is showing. */
export function PetalFall() {
  return <div className="petal-fall" aria-hidden="true">{Array.from({ length: 16 }, (_, index) => {
    const style = {
      left: `${(index * 61 + 4) % 100}%`,
      '--drift': `${((index * 37) % 60) - 30}px`,
      '--turn': `${200 + ((index * 83) % 320)}deg`,
      '--size': `${6 + (index % 3) * 2}px`,
      '--delay': `${(index * 110) % 900}ms`,
      background: PETAL_COLOURS[index % PETAL_COLOURS.length],
    } as CSSProperties;
    return <i key={index} style={style} />;
  })}</div>;
}

interface OrderPlacedSplashProps {
  /** The order header that the splash shrinks into. */
  headerRef: RefObject<HTMLElement | null>;
  onReveal: () => void;
  onDone: () => void;
}

/**
 * Full-screen "Order placed" moment that closes down onto the order header.
 * A tap or a key press skips ahead. The page behind it carries the same
 * message, so assistive technology ignores this layer.
 */
export function OrderPlacedSplash({ headerRef, onReveal, onDone }: OrderPlacedSplashProps) {
  const tickRef = useRef<HTMLDivElement>(null);
  const [handoff, setHandoff] = useState<CSSProperties | null>(null);
  const leaving = handoff !== null;

  const leave = useCallback(() => {
    const header = headerRef.current?.getBoundingClientRect();
    const target = headerRef.current?.querySelector('.order-tick')?.getBoundingClientRect();
    const tick = tickRef.current?.getBoundingClientRect();
    const style: Record<string, string> = {};
    if (header && target && tick && tick.width > 0) {
      style['--clip'] = `inset(${header.top}px ${window.innerWidth - header.right}px ${window.innerHeight - header.bottom}px ${header.left}px round 16px 16px 0 0)`;
      style['--tick-x'] = `${target.left + target.width / 2 - tick.left - tick.width / 2}px`;
      style['--tick-y'] = `${target.top + target.height / 2 - tick.top - tick.height / 2}px`;
      style['--tick-scale'] = String(target.width / tick.width);
    }
    setHandoff((current) => current ?? style);
  }, [headerRef]);

  useEffect(() => {
    if (leaving) return;
    const timer = setTimeout(leave, HOLD_MS);
    window.addEventListener('keydown', leave);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', leave); };
  }, [leave, leaving]);

  useEffect(() => {
    if (!leaving) return;
    onReveal();
    const timer = setTimeout(onDone, HANDOFF_MS);
    return () => clearTimeout(timer);
  }, [leaving, onReveal, onDone]);

  return createPortal(
    <div className={`order-splash${leaving ? ' is-leaving' : ''}`} style={handoff ?? undefined} aria-hidden="true" onClick={leave}>
      <div className="order-splash__stage">
        <div className="order-splash__burst"><span /><span /><PetalBurst /></div>
        <div className="order-splash__tick" ref={tickRef}><OrderTick /></div>
      </div>
      <div className="order-splash__copy"><strong>Order placed</strong><span>We are getting it ready for you.</span></div>
    </div>,
    document.body,
  );
}
