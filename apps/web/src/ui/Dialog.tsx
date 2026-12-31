import { type ReactNode, useLayoutEffect, useRef } from "react";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function isDialogOpen(): boolean {
  return document.querySelector("dialog[open]") !== null;
}

/** The browser keeps the focus inside, closes on Escape and restores the focus afterwards. */
export function Dialog({ title, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Closing before the element is removed lets the browser restore the focus.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        // The parent removes the dialog. A dialog above it closes alone.
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
