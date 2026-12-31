import { type ReactNode, useEffect } from "react";

import { isDialogOpen } from "./ui/Dialog";

interface Props {
  title?: string;
  /** Return to the main menu. */
  onBack?: () => void;
  children: ReactNode;
}

/** The jukebox around every screen except the stage. */
export function Cabinet({ title, onBack, children }: Props) {
  useEffect(() => {
    if (!onBack) return;
    function onKeyDown(event: KeyboardEvent) {
      // An open dialog closes first.
      if (event.key === "Escape" && !isDialogOpen()) onBack?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onBack]);

  return (
    <main className="cabinet">
      <header>
        <p className="logo">
          Slop<span>Star</span>
        </p>
        {title ? <h1>{title}</h1> : <h1 className="hidden">SlopStar</h1>}
        {onBack && (
          <button
            type="button"
            onClick={() => {
              onBack();
            }}
          >
            Main menu
          </button>
        )}
      </header>
      {children}
    </main>
  );
}
