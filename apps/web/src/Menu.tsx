import { useEffect, useRef } from "react";

export type Screen = "menu" | "play" | "library" | "add" | "settings";

const ITEMS: { screen: Screen; label: string; hint: string }[] = [
  { screen: "play", label: "Play", hint: "Choose a song and sing" },
  { screen: "library", label: "Song library", hint: "Browse, correct and delete" },
  { screen: "add", label: "Add song", hint: "Prepare a YouTube video" },
  { screen: "settings", label: "Settings", hint: "Volumes and sounds" },
];

export function Menu({ onChoose }: { onChoose: (screen: Screen) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  return (
    <nav className="menu" aria-label="Main menu">
      <span className="disc" aria-hidden="true" />
      {ITEMS.map(({ screen, label, hint }, index) => (
        <button
          key={screen}
          type="button"
          ref={index === 0 ? first : null}
          aria-describedby={`${screen}-hint`}
          onClick={() => {
            onChoose(screen);
          }}
        >
          <strong>{label}</strong>
          <span id={`${screen}-hint`}>{hint}</span>
        </button>
      ))}
    </nav>
  );
}
