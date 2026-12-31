import type { Song } from "@slopstar/game-engine";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Dialog, isDialogOpen } from "../../ui/Dialog";
import { useMicrophones } from "../microphones";
import type { Phones } from "../phones";
import type { Mix } from "../settings";
import type { Cue } from "../sounds";
import { Action } from "./Action";
import { mediaUrl } from "./api";
import { obstacle, type Singer } from "./domain/singers";
import { Lanes } from "./Lanes";
import { Lobby } from "./Lobby";
import { Lyrics } from "./Lyrics";
import { Results } from "./Results";
import { useRound } from "./useRound";
import { useSeats } from "./useSeats";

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

/** Show a round from the lobby to the results. */
export function Stage({ song, singers, mix, sound, onSingers, onCue, ...props }: Props) {
  const { onLeave, onMenu, onFailure, phones, invitePhones } = props;
  const [microphones, snapshot] = useMicrophones();
  const [mixing, setMixing] = useState(false);
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const actions = useRef<HTMLDivElement>(null);

  const missing = obstacle(singers, (id) => snapshot.inputs[id] === "open");
  const lost = singers.filter(
    ({ deviceId }) => deviceId !== null && snapshot.inputs[deviceId] === "lost",
  );
  const { phase, seconds, view, acts, position, send, begin } = useRound(
    { backing, vocals, video, progress },
    {
      song,
      singers,
      microphones,
      interrupted: lost.length > 0,
      volumes: mix,
      onCue,
      onLeave,
      onFailure,
    },
  );
  const remove = useSeats({
    singers,
    onSingers,
    inLobby: phase === "lobby",
    phones,
    microphones,
    snapshot,
    volumes: mix.microphones,
  });

  useEffect(() => {
    // The pressed button may be gone. The first action is always the one that goes on.
    if (phase !== "lobby") actions.current?.querySelector("button")?.focus();
  }, [phase]);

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
  }, [phase, missing, send]);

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
        {phase === "playing" && (
          <Action
            label="Pause"
            onClick={() => {
              send("pause");
            }}
          />
        )}
        {phase === "paused" && (
          <Action
            label="Resume"
            disabled={missing !== null}
            onClick={() => {
              send("resume");
            }}
          />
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
        <Action
          label="Choose another song"
          onClick={() => {
            send("leave");
          }}
        />
        {phase === "results" && <Action label="Main menu" onClick={onMenu} />}
      </div>
    </>
  );
}
