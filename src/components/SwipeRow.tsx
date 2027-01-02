import { useRef, type PointerEvent, type ReactNode } from "react";
import { canMove } from "../lib/motion";

interface Props { id: string; locked: boolean; onDelete: () => void; children: ReactNode }

/**
 * Swipe left on a touch screen to delete. It is a shortcut only: every row also has a
 * delete button, in the row or in its form, for mouse, keyboard and screen readers.
 */
export function SwipeRow({ id, locked, onDelete, children }: Props) {
  const row = useRef<HTMLLIElement>(null);
  const slide = useRef<HTMLDivElement>(null);
  const drag = useRef({ id: -1, x: 0, y: 0, dx: 0, on: false, swiped: false });

  const down = (e: PointerEvent) => {
    if (locked || e.pointerType === "mouse" || !e.isPrimary) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, swiped: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (dx > -10 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.on = d.swiped = true;
      row.current!.setPointerCapture(e.pointerId);
      row.current!.classList.add("swiping");
    }
    d.dx = Math.min(0, dx);
    slide.current!.style.transform = `translateX(${d.dx}px)`;
    row.current!.classList.toggle("armed", -d.dx > row.current!.offsetWidth * 0.35);
  };
  const end = async (e: PointerEvent, cancelled = false) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    if (!d.on) return;
    const li = row.current!, box = slide.current!;
    const remove = !cancelled && li.classList.contains("armed");
    const to = remove ? "translateX(-100%)" : "none";
    if (canMove()) await box.animate([{ transform: `translateX(${d.dx}px)` }, { transform: to }], { duration: 200, easing: "ease-out", fill: "forwards" }).finished;
    if (remove) return onDelete();
    box.getAnimations().forEach((a) => a.cancel());
    box.style.transform = "";
    li.classList.remove("swiping", "armed");
  };
  return (
    <li ref={row} data-flip={id} className="swipe" onPointerDown={down} onPointerMove={move}
      onPointerUp={(e) => void end(e)} onPointerCancel={(e) => void end(e, true)}
      onClickCapture={(e) => { if (drag.current.swiped) { e.stopPropagation(); drag.current.swiped = false; } }}>
      <span className="under" aria-hidden="true">Delete</span>
      <div ref={slide}>{children}</div>
    </li>
  );
}
