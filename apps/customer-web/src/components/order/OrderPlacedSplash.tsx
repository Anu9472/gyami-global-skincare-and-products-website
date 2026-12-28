import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const HOLD_MS = 1500;
const HANDOFF_MS = 480;
const PETAL_COLOURS = ['#f8dfa0', '#d7a73e', '#fff3d6', '#c98bd6'];

export function OrderTick({ className = '' }: { className?: string }) {
  return <div className={`order-tick ${className}`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5.5 12.6l4.3 4.3 8.7-9.4" pathLength={1} /></svg></div>;
}

/** Gift bag with sparkles. The tick sits over it as its own element, so it can fly to the page header. */
function OrderBag() {
  return <svg className="order-bag" viewBox="0 0 240 216" focusable="false">
    <defs>
      <linearGradient id="order-bag-front" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7d3390" /><stop offset="1" stopColor="#4a0c55" /></linearGradient>
      <linearGradient id="order-bag-gold" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#eccb7c" /><stop offset="1" stopColor="#c08a2c" /></linearGradient>
    </defs>
    <ellipse className="order-bag__shadow" cx="126" cy="200" rx="90" ry="9" />
    <g className="order-bag__body">
      <path className="order-bag__handle order-bag__handle--back" d="M106 66V44a23 23 0 0 1 46 0v22" />
      <path d="M170 60l11 4 10-3 11 139h-24z" fill="#33053c" />
      <path d="M181 64l10-3 11 139-13-17z" fill="#44094f" />
      <path d="M67 60h103l8 140H57a4 4 0 0 1-4-4l9-131a5 5 0 0 1 5-5z" fill="url(#order-bag-front)" />
      <circle cx="91" cy="75" r="4.5" fill="#26002f" /><circle cx="137" cy="75" r="4.5" fill="#26002f" />
      <path className="order-bag__handle" d="M91 75V42a23 23 0 0 1 46 0v33" />
    </g>
    <g fill="url(#order-bag-gold)">
      <path className="order-bag__spark" d="M30 128l4 9 10 1-7.5 6.5 2.3 9.8L30 149l-8.8 5.3 2.3-9.8L16 138l10-1z" />
      <path className="order-bag__spark" d="M218 126l2.8 6.200 6.8.7-5.100 4.5 1.5 6.7-6-3.5-6 3.5 1.5-6.7-5.100-4.5 6.8-.7z" />
      <path className="order-bag__spark" d="M14 98c4-3 9 1 13 8-8-1-15-4-13-8z" />
      <path className="order-bag__spark" d="M232 107c-1-5-8-4-15 2 8 3 15 2 15-2z" />
      <circle className="order-bag__spark" cx="32" cy="76" r="4" />
      <circle className="order-bag__spark" cx="214" cy="78" r="4" />
      <circle className="order-bag__spark" cx="9" cy="118" r="2.5" />
      <circle className="order-bag__spark" cx="230" cy="92" r="2.5" />
    </g>
  </svg>;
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
  /** The order header whose tick the splash hands over to. */
  headerRef: RefObject<HTMLElement | null>;
  onReveal: () => void;
  onDone: () => void;
}

/**
 * Full-screen "Order placed" moment. It fades into the page while its tick
 * flies to the tick in the order header.
 * A tap or a key press skips ahead. The page behind it carries the same
 * message, so assistive technology ignores this layer.
 */
export function OrderPlacedSplash({ headerRef, onReveal, onDone }: OrderPlacedSplashProps) {
  const tickRef = useRef<HTMLDivElement>(null);
  const [handoff, setHandoff] = useState<CSSProperties | null>(null);
  const leaving = handoff !== null;

  const leave = useCallback(() => {
    const target = headerRef.current?.querySelector('.order-tick')?.getBoundingClientRect();
    const tick = tickRef.current?.getBoundingClientRect();
    const style: Record<string, string> = {};
    if (target && tick && tick.width > 0) {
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
        <OrderBag />
        <div className="order-splash__tick" ref={tickRef}><OrderTick /></div>
      </div>
      <div className="order-splash__copy"><strong>Order placed</strong><span>Your order has been placed successfully.</span></div>
    </div>,
    document.body,
  );
}
