import { useCallback, useMemo, useState } from "react";

import { Cabinet } from "./Cabinet";
import { AddSong, type Entry, Library, SongGrid, useLibrary } from "./domains/library";
import { addSinger, Round, type Singer, SongPreview } from "./domains/playing";
import { InvitePhones, usePhones } from "./domains/phones";
import { useSession } from "./domains/session";
import { mixOf, SoundPanel, useSound } from "./domains/settings";
import { useSounds } from "./domains/sounds";
import { Menu, type Screen } from "./Menu";
import { useArrowKeys } from "./ui/arrowKeys";
import { useHealth } from "./useHealth";

const TITLES: Record<Exclude<Screen, "menu">, string> = {
  play: "Choose a song",
  library: "Song library",
  add: "Add song",
  settings: "Settings",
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

  const phones = usePhones();
  const settings = useSound();
  const mix = useMemo(() => mixOf(settings.sound), [settings.sound]);
  const [previewing, setPreviewing] = useState(false);
  const cue = useSounds({
    effects: mix.effects,
    menuMusic: mix.menuMusic,
    music: control === "active" && !singing && !previewing,
  });
  const preview = (videoId: string) => (
    <SongPreview videoId={videoId} volume={mix.backing} onPlaying={setPreviewing} />
  );

  const open = useCallback((next: Screen) => {
    setFocused(null);
    setScreen(next);
  }, []);
  const back = useCallback(() => {
    open("menu");
  }, [open]);
  const sing = useCallback((entry: Entry) => {
    setFocused(entry.videoId);
    setSinging(entry);
  }, []);
  const leave = useCallback(() => {
    setSinging(null);
    setScreen("play");
  }, []);
  const leaveToMenu = useCallback(() => {
    setSinging(null);
    setScreen("menu");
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
    return (
      <Round
        entry={singing}
        singers={singers}
        mix={mix}
        sound={<SoundPanel {...settings} />}
        phones={phones}
        invitePhones={<InvitePhones host={phones.host} />}
        onSingers={setSingers}
        onCue={cue}
        onLeave={leave}
        onMenu={leaveToMenu}
      />
    );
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
    <Cabinet title={TITLES[screen]} onBack={back}>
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
      {screen === "settings" && (
        <section className="panel">
          <SoundPanel {...settings} />
        </section>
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
