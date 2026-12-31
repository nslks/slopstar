import { type ReactNode, useCallback, useEffect, useState } from "react";

import { AddSong, type Entry, Library, SongGrid, useLibrary } from "./domains/library";
import { addSinger, Round, type Singer, SongPreview } from "./domains/playing";
import { useSession } from "./domains/session";
import { Menu, type Screen } from "./Menu";
import { useArrowKeys } from "./ui/arrowKeys";
import { useHealth } from "./useHealth";

const preview = (videoId: string) => <SongPreview videoId={videoId} />;

const TITLES: Record<Exclude<Screen, "menu">, string> = {
  play: "Choose a song",
  library: "Song library",
  add: "Add song",
};

export function App() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [singing, setSinging] = useState<Entry | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const control = useSession(singing?.videoId ?? null);
  // Names and microphones stay between rounds but are never stored.
  const [singers, setSingers] = useState<Singer[]>(() => addSinger([]));
  const library = useLibrary();
  const problem = useHealth();
  useArrowKeys();

  const open = useCallback((next: Screen) => {
    setFocused(null);
    setScreen(next);
  }, []);
  const sing = useCallback((entry: Entry) => {
    setFocused(entry.videoId);
    setSinging(entry);
  }, []);
  const leave = useCallback(() => {
    setSinging(null);
    setScreen("play");
  }, []);

  if (control === "busy") {
    return (
      <Cabinet>
        <p role="status">
          SlopStar is already open in another tab. This page continues when that tab is closed.
        </p>
      </Cabinet>
    );
  }

  if (singing) {
    return <Round entry={singing} singers={singers} onSingers={setSingers} onLeave={leave} />;
  }

  const notices = (
    <>
      {problem && <p role="alert">{problem}</p>}
      {!library.connected && <p role="alert">Connection lost. Reconnecting…</p>}
    </>
  );
  if (screen === "menu") {
    return (
      <Cabinet>
        {notices}
        <Menu onChoose={open} />
      </Cabinet>
    );
  }
  return (
    <Cabinet title={TITLES[screen]} onBack={open}>
      {notices}
      {screen === "play" && (
        <SongGrid
          entries={library.entries}
          action="Sing"
          playable
          focused={focused}
          preview={preview}
          onChoose={sing}
        />
      )}
      {screen === "library" && (
        <Library entries={library.entries} focused={focused} preview={preview} onSing={sing} />
      )}
      {screen === "add" && (
        <AddSong
          entries={library.entries}
          onSelect={(videoId) => {
            setFocused(videoId);
            setScreen("library");
          }}
        />
      )}
    </Cabinet>
  );
}

interface CabinetProps {
  title?: string;
  onBack?: (screen: Screen) => void;
  children: ReactNode;
}

/** The jukebox around every screen except the stage. */
function Cabinet({ title, onBack, children }: CabinetProps) {
  useEffect(() => {
    if (!onBack) return;
    function onKeyDown(event: KeyboardEvent) {
      // An open dialog closes first.
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onBack?.("menu");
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
              onBack("menu");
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
