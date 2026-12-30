import type { Line, LyricView } from "@slopstar/game-engine";

function textOf(line: Line): string {
  return line.syllables.map((syllable) => syllable.text).join("");
}

export function Lyrics({ view, language }: { view: LyricView; language: string }) {
  const syllables = view.current?.syllables ?? [];
  return (
    <div className="lyrics" lang={language}>
      <p data-testid="current-line">
        <mark>{syllables.slice(0, view.sung).map((syllable) => syllable.text)}</mark>
        {syllables.slice(view.sung).map((syllable) => syllable.text)}
      </p>
      <p data-testid="next-line">{view.next && textOf(view.next)}</p>
    </div>
  );
}
