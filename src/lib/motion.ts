import { useEffect, useLayoutEffect, useRef } from "react";

export const canMove = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(.2, .9, .25, 1)";

/**
 * Chrome sometimes stops sending taps to an element once a transform animation on it ends, until it is
 * painted again. A change of opacity too small to see makes sure that happens.
 */
function slide(el: HTMLElement, frames: Keyframe[], duration: number) {
  el.animate(frames, { duration, easing: EASE }).onfinish = () => {
    el.style.opacity = "0.999";
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = ""; }));
  };
}

/**
 * Animates list items marked data-flip="id" from their old place to the new one, and
 * brings new ones in. A change of resetKey (another group, a search) redraws without motion.
 */
export function useFlip<T extends HTMLElement>(resetKey: string, flash = false) {
  const ref = useRef<T>(null);
  const last = useRef<{ key: string; width: number; tops: Map<string, number> } | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) { last.current = null; return; }
    const before = last.current?.key === resetKey ? last.current : null;
    const width = box.offsetWidth;
    // Hidden behind another phone tab: remember who was here, so new rows still show up as new.
    if (!width && before) return;
    const items = [...box.querySelectorAll<HTMLElement>("[data-flip]")];
    last.current = { key: resetKey, width, tops: new Map(items.map((el) => [el.dataset.flip!, el.offsetTop])) };
    if (!before || !canMove()) return;
    for (const el of items) {
      const from = before.tops.get(el.dataset.flip!), to = el.offsetTop;
      if (from === undefined) {
        slide(el, [{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "none" }], 420);
        if (flash) el.animate([{ backgroundColor: "#ffb71b99" }, { backgroundColor: "#ffb71b00" }], { duration: 1600, easing: "ease-in" });
      } else if (from !== to && before.width === width) {
        slide(el, [{ transform: `translateY(${from - to}px)` }, { transform: "none" }], 480);
      }
    }
  });
  return ref;
}

/** Rolls the shown number from its old value to the new one. */
export function useCountUp(value: number, format: (n: number) => string) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    const el = ref.current!;
    const from = shown.current;
    const finish = () => { shown.current = value; el.textContent = format(value); };
    if (from === value || !canMove()) return finish();
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 700);
      if (t === 1) return finish();
      shown.current = Math.round((from + (value - from) * (1 - (1 - t) ** 4)) / 100) * 100;
      el.textContent = format(shown.current);
      frame = requestAnimationFrame(tick);
    };
    el.textContent = format(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, format]);
  return ref;
}

/** Adds the class "seen" once the element is on screen. With live, it comes off again when it leaves. */
export function useSeen<T extends HTMLElement>(live = false) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current!;
    const watch = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting) el.classList.add("seen");
      else if (live) el.classList.remove("seen");
      if (entry!.isIntersecting && !live) watch.disconnect();
    }, { threshold: 0.15 });
    watch.observe(el);
    return () => watch.disconnect();
  }, [live]);
  return ref;
}
