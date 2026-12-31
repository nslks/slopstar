import {
  advance,
  type LyricView,
  lyricsAt,
  type RoundEvent,
  type Song,
} from "@slopstar/game-engine";
import { type ReactNode, useCallback, useEffect, useReducer, useRef, useState } from "react";

import { Dialog, isDialogOpen } from "../../ui/Dialog";
import { isRemote, useMicrophones } from "../microphones";
import type { Phones } from "../phones";
import type { Mix } from "../settings";
import type { Cue } from "../sounds";
import { mediaUrl } from "./api";
import { Performance, Timeline } from "./domain/performance";
import { obstacle, removeSinger, seatPhone, type Singer } from "./domain/singers";
import { type Act, Lanes } from "./Lanes";
import { Lobby } from "./Lobby";
import { Lyrics } from "./Lyrics";
import { Playback } from "./playback";
import { Results } from "./Results";

const COUNTDOWN = 3;

const OBSTACLES = {
  singer: "Add at least one singer.",
  name: "Every singer needs a name.",
  microphone: "Every singer needs a working microphone.",
};

interface Props {
  song: Song;
  singers: readonly Singer[];
  onSingers: (singers: Singer[]) => void;
  mix: Mix;
  sound: ReactNode;
  phones: Phones;
  invitePhones: ReactNode;
  onCue: (cue: Cue) => void;
  onLeave: () => void;
  onMenu: () => void;
  onFailure: () => void;
}

function sameView(a: LyricView, b: LyricView): boolean {
  return a.current === b.current && a.next === b.next && a.sung === b.sung;
}

/** Run a round from the lobby to the results. */
export function Stage({ song, singers, mix, sound, onSingers, onCue, ...props }: Props) {
  const { onLeave, onMenu, onFailure, invitePhones } = props;
  const { host, phones } = props.phones;
  const [phase, send] = useReducer(advance, "lobby");
  const [microphones, snapshot] = useMicrophones();
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [view, setView] = useState(() => lyricsAt(song.lines, 0));
  const [mixing, setMixing] = useState(false);
  const [acts, setActs] = useState<readonly Act[]>([]);
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const playback = useRef<Playback>(null);
  const position = useCallback(() => playback.current?.positionMs ?? 0, []);

  const isOpen = (id: string) => snapshot.inputs[id] === "open";
  const missing = obstacle(singers, isOpen);
  const lost = singers.filter(
    ({ deviceId }) => deviceId !== null && snapshot.inputs[deviceId] === "lost",
  );
  const interrupted = lost.length > 0;

  // Attach phones before their inputs are selected.
  const streams = useRef(new Map<string, MediaStream>());
  useEffect(() => {
    const attached = streams.current;
    for (const id of [...attached.keys()]) {
      if (phones.some((phone) => phone.id === id && phone.stream === attached.get(id))) continue;
      attached.delete(id);
      microphones.detach(id);
    }
    for (const { id, name, stream } of phones) {
      if (!stream || attached.has(id)) continue;
      attached.set(id, stream);
      microphones.attach({ id, label: `${name}’s phone`, stream, delay: () => host.delay(id) });
    }
  }, [microphones, host, phones]);

  useEffect(() => {
    microphones.select(singers.flatMap(({ deviceId }) => deviceId ?? []));
  }, [microphones, singers]);

  useEffect(() => {
    if (!backing.current || !vocals.current || !video.current) return;
    playback.current = new Playback({
      backing: backing.current,
      vocals: vocals.current,
      video: video.current,
    });
  }, []);

  useEffect(() => {
    playback.current?.setVolume(mix.backing, mix.vocals);
    for (const { slot, deviceId } of singers) {
      // Voices from phones arrive too late to be heard next to the real ones.
      if (!deviceId) continue;
      microphones.setVolume(deviceId, isRemote(deviceId) ? 0 : (mix.microphones[slot] ?? 0));
    }
  }, [microphones, singers, mix]);

  useEffect(() => {
    const isLost = (id: string) => snapshot.inputs[id] === "lost";
    for (const phone of phones) {
      const seated =
        phone.stream && seatPhone(singers, phone, { inLobby: phase === "lobby", isLost });
      if (seated) {
        const moved = (id: string | null) =>
          seated.find(({ slot }) => singers.some((s) => s.slot === slot && s.deviceId === id));
        setActs((current) =>
          current.map((act) => ({ ...act, singer: moved(act.singer.deviceId) ?? act.singer })),
        );
        onSingers(seated);
        return;
      }
      const singer = singers.find(({ deviceId }) => deviceId === phone.id);
      if (singer) host.assign(phone.id, { kind: "seated", slot: singer.slot, name: singer.name });
      else host.assign(phone.id, { kind: phase === "lobby" ? "full" : "waiting" });
    }
  }, [host, phones, singers, onSingers, phase, snapshot]);

  /** Every round starts with fresh scores. */
  function begin(event: "start" | "restart") {
    setActs(
      singers.map((singer) => ({
        singer,
        performance: new Performance(song.notes, singer.difficulty),
      })),
    );
    setView(lyricsAt(song.lines, 0));
    setSeconds(COUNTDOWN);
    send(event);
  }

  useEffect(() => {
    if (phase !== "countdown") return;
    playback.current?.rewind();
    if (progress.current) progress.current.value = 0;
    let left = COUNTDOWN;
    onCue("countdown");
    const timer = setInterval(() => {
      left -= 1;
      setSeconds(left);
      onCue(left === 0 ? "go" : "countdown");
      if (left === 0) send("countdownEnded");
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [phase, onCue]);

  useEffect(() => {
    if (phase === "results") onCue("victory");
  }, [phase, onCue]);

  useEffect(() => {
    const player = playback.current;
    if (phase !== "playing" || !player) return;
    let active = true;
    let frame = requestAnimationFrame(function draw(now) {
      player.follow(now);
      const next = lyricsAt(song.lines, player.positionMs);
      setView((previous) => (sameView(previous, next) ? previous : next));
      if (progress.current) progress.current.value = player.positionMs;
      frame = requestAnimationFrame(draw);
    });
    player.play().catch(() => {
      // Pausing at once also rejects the promise, which is no failure.
      if (active) onFailure();
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      player.pause();
    };
  }, [phase, song, onFailure]);

  useEffect(() => {
    const player = playback.current;
    if (phase !== "playing" || !player) return;
    const timeline = new Timeline();
    for (const { performance } of acts) performance.continueFrom(player.positionMs);
    return microphones.listen((deviceId, { start, end, pitch }, now) => {
      timeline.align(player.positionMs, now * 1000);
      const performance = acts.find(({ singer }) => singer.deviceId === deviceId)?.performance;
      const golden = performance?.scorer.score.goldenHit;
      performance?.hear({
        startMs: timeline.positionAt(start * 1000),
        endMs: timeline.positionAt(end * 1000),
        pitch,
      });
      if (performance?.scorer.score.goldenHit !== golden) onCue("golden");
    });
  }, [phase, acts, microphones, onCue]);

  useEffect(() => {
    if (phase === "playing" && interrupted) send("pause");
  }, [phase, interrupted]);

  useEffect(() => {
    // The pressed button may be gone. The first action is always the one that goes on.
    if (phase !== "lobby") actions.current?.querySelector("button")?.focus();
  }, [phase]);

  useEffect(() => {
    if (phase === "left") onLeave();
  }, [phase, onLeave]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // An open dialog closes first and keeps the pause.
      if (event.key !== "Escape" || isDialogOpen()) return;
      if (phase !== "paused") send("pause");
      else if (missing === null) send("resume");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [phase, missing]);

  function remove({ slot, deviceId }: Singer) {
    if (deviceId && isRemote(deviceId)) host.dismiss(deviceId);
    onSingers(removeSinger(singers, slot));
    setActs(acts.filter(({ singer }) => singer.slot !== slot));
  }

  const onStage = phase === "countdown" || phase === "playing" || phase === "paused";
  return (
    <>
      <div className="stage" hidden={!onStage}>
        <video
          ref={video}
          src={mediaUrl(song, "video")}
          muted
          playsInline
          preload="auto"
          onError={onFailure}
        />
        {onStage && <Lanes acts={acts} song={song} position={position} />}
        {phase === "countdown" && (
          <p className="notice" role="timer">
            {seconds}
          </p>
        )}
        {phase === "paused" && (
          <p className="notice" role="status">
            Paused
          </p>
        )}
        <Lyrics view={view} language={song.language} />
        <progress ref={progress} aria-label="Song progress" max={song.durationMs} value={0} />
      </div>
      <audio
        ref={backing}
        src={mediaUrl(song, "backing")}
        preload="auto"
        onEnded={() => {
          send("songEnded");
        }}
        onError={onFailure}
      />
      <audio ref={vocals} src={mediaUrl(song, "vocals")} preload="auto" onError={onFailure} />
      {phase === "lobby" && (
        <>
          <Lobby
            singers={singers}
            onChange={onSingers}
            onRemove={remove}
            microphones={microphones}
            snapshot={snapshot}
          />
          {snapshot.devices.length > 0 && missing && <p>{OBSTACLES[missing]}</p>}
        </>
      )}
      {phase === "paused" &&
        lost.map((singer) => (
          <div key={singer.slot} role="alert" className="actions">
            <p>The microphone of {singer.name} is gone.</p>
            <Action
              label={`Reconnect ${singer.name}`}
              onClick={() => {
                if (singer.deviceId) microphones.reconnect(singer.deviceId);
              }}
            />
            {singers.length > 1 && (
              <Action
                label={`Continue without ${singer.name}`}
                onClick={() => {
                  remove(singer);
                }}
              />
            )}
          </div>
        ))}
      {singers
        .filter(({ deviceId }) => deviceId !== null && snapshot.muted.includes(deviceId))
        .map(({ slot, name }) => (
          <p key={slot} role="alert">
            The speakers no longer play {name}, because the microphone whistled. The points still
            count. Turn Microphone {slot + 1} down to hear it again.
          </p>
        ))}
      {phase === "results" && <Results acts={acts} />}
      {mixing && (
        <Dialog
          title="Sound"
          onClose={() => {
            setMixing(false);
          }}
        >
          {sound}
          <Action
            label="Close"
            onClick={() => {
              setMixing(false);
            }}
          />
        </Dialog>
      )}
      <div className="actions" ref={actions}>
        {phase === "lobby" && (
          <Action
            label="Start"
            disabled={missing !== null}
            onClick={() => {
              begin("start");
            }}
          />
        )}
        {phase === "playing" && <Send label="Pause" event="pause" send={send} />}
        {phase === "paused" && (
          <Send label="Resume" event="resume" send={send} disabled={missing !== null} />
        )}
        {(phase === "playing" || phase === "paused" || phase === "results") && (
          <Action
            label={phase === "results" ? "Sing again" : "Restart"}
            disabled={missing !== null}
            onClick={() => {
              begin("restart");
            }}
          />
        )}
        {(phase === "lobby" || phase === "paused") && (
          <Action
            label="Sound"
            onClick={() => {
              setMixing(true);
            }}
          />
        )}
        {(phase === "lobby" || phase === "paused") && invitePhones}
        <Send label="Choose another song" event="leave" send={send} />
        {phase === "results" && <Action label="Main menu" onClick={onMenu} />}
      </div>
    </>
  );
}

interface ActionProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

function Action({ label, disabled, onClick }: ActionProps) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

interface SendProps extends Omit<ActionProps, "onClick"> {
  event: RoundEvent;
  send: (event: RoundEvent) => void;
}

function Send({ event, send, ...action }: SendProps) {
  return (
    <Action
      {...action}
      onClick={() => {
        send(event);
      }}
    />
  );
}
