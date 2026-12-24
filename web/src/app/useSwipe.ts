import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** A drag shorter than this is a slip of the hand, not a comparison. */
const SWIPE_COUNTS_PX = 60;

export const PANEL_W = 424; // side panel width + gutters (see --panel-w in styles.css)

// ---- swipe divider. Its position is a CSS variable on .app (read by the map clip, the handle and the
// BEFORE/AFTER tags), written from a ref inside requestAnimationFrame: dragging re-renders nothing in React.
// The committed value (pointer up, arrow keys) only feeds aria-valuenow.
export function useSwipe(appRef: RefObject<HTMLDivElement | null>, isMobile: boolean, selectedId: string | null) {
  const freeWidth = useCallback(() => window.innerWidth - (isMobile ? 0 : PANEL_W), [isMobile]);
  const swipeX = useRef(Math.round((window.innerWidth - (window.innerWidth <= 820 ? 0 : PANEL_W)) / 2));
  const swipeRaf = useRef(0);
  const swipeDragging = useRef(false);
  /** How far the handle travelled in the drag that is on, and how many real drags there were (the tutorial counts them). */
  const travelled = useRef(0);
  const [swipes, setSwipes] = useState(0);
  const handleRef = useRef<HTMLDivElement>(null);
  const pct = useCallback((x: number) => Math.max(0, Math.min(100, Math.round((x / freeWidth()) * 100))), [freeWidth]);
  const [swipePct, setSwipePct] = useState(() => pct(swipeX.current));
  const paintSwipe = useCallback(() => {
    swipeRaf.current = 0;
    appRef.current?.style.setProperty('--swipe-x', `${swipeX.current}px`);
    handleRef.current?.setAttribute('aria-valuenow', String(pct(swipeX.current)));
  }, [appRef, pct]);
  const moveSwipe = useCallback(
    (x: number, commit: boolean) => {
      // clamp to the visible map (not the window): past freeWidth the handle hides under the side panel
      const to = Math.max(0, Math.min(freeWidth(), Math.round(x)));
      travelled.current += Math.abs(to - swipeX.current);
      swipeX.current = to;
      if (!swipeRaf.current) swipeRaf.current = requestAnimationFrame(paintSwipe);
      if (commit) setSwipePct(pct(swipeX.current));
    },
    [paintSwipe, pct, freeWidth]
  );
  useLayoutEffect(() => {
    // (re)centre in the free part of the map whenever an investigation opens or the layout flips
    if (!selectedId) return;
    swipeX.current = Math.round(freeWidth() / 2);
    paintSwipe();
    setSwipePct(pct(swipeX.current));
  }, [selectedId, freeWidth, paintSwipe, pct]);
  useEffect(() => {
    // a narrower window or a rotated phone must not leave the divider under the side panel or off-screen
    if (!selectedId) return;
    const onResize = () => moveSwipe(swipeX.current, true);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [selectedId, moveSwipe]);
  useEffect(() => () => cancelAnimationFrame(swipeRaf.current), []);
  const onSwipeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    swipeDragging.current = true;
    travelled.current = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onSwipeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeDragging.current) moveSwipe(e.clientX, false);
  };
  const onSwipeUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!swipeDragging.current) return;
    swipeDragging.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    moveSwipe(swipeX.current, true);
    if (travelled.current > SWIPE_COUNTS_PX) setSwipes((n) => n + 1);
  };
  /** The arrow keys on the handle: a few presses count like a drag. */
  const onSwipeKey = (x: number) => {
    moveSwipe(x, true);
    if (travelled.current <= SWIPE_COUNTS_PX) return;
    travelled.current = 0;
    setSwipes((n) => n + 1);
  };

  /** The tutorial shows the gesture on the real handle: it moves, but nothing counts as the visitor's own drag. */
  const demoSwipe = useCallback((x: number) => {
    if (swipeDragging.current) return;
    moveSwipe(x, false);
    travelled.current = 0;
  }, [moveSwipe]);

  return { demoSwipe, freeWidth, swipeX, handleRef, swipePct, swipes, moveSwipe, onSwipeKey, onSwipeDown, onSwipeMove, onSwipeUp };
}
