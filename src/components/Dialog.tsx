import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props { title: string; onClose: () => void; onSubmit: () => void; children: ReactNode; footer: ReactNode }

/** Native dialog: traps focus, closes on Escape and returns focus by itself. */
export function Dialog({ title, onClose, onSubmit, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // showModal() focuses the close button, so move on to the first field.
    dialog.querySelector<HTMLInputElement>(".body input:not([type=file])")?.focus();
    return () => dialog.close();
  }, []);
  /** Plays the closing animation first. Without motion there is nothing to wait for. */
  const leave = async () => {
    const dialog = ref.current!;
    dialog.classList.add("closing");
    await Promise.allSettled(dialog.getAnimations().map((a) => a.finished));
    onClose();
  };
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); void leave(); }}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={leave}><Cross /></button>
        </header>
        <div className="body">{children}</div>
        <footer>{footer}</footer>
      </form>
    </dialog>
  );
}

export const Cross = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
);
