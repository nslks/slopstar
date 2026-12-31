import { expect, it } from "vitest";

import { DEFAULTS, mixOf } from "./sound";

it("applies the specified defaults", () => {
  expect(mixOf(DEFAULTS)).toEqual({
    backing: 1,
    vocals: 0.25,
    microphones: [0.75, 0.75, 0.75, 0.75],
    effects: 0.5,
    menuMusic: 0.3,
  });
});

it("scales everything with the master volume", () => {
  expect(mixOf({ ...DEFAULTS, master: 50, vocals: 50, microphone2: 0 })).toMatchObject({
    backing: 0.5,
    vocals: 0.25,
    microphones: [0.375, 0, 0.375, 0.375],
  });
  const { microphones, ...silent } = mixOf({ ...DEFAULTS, master: 0 });
  expect([...Object.values(silent), ...microphones].every((volume) => volume === 0)).toBe(true);
});

it("switches effects and menu music off independently", () => {
  expect(mixOf({ ...DEFAULTS, effectsEnabled: false })).toMatchObject({
    effects: 0,
    menuMusic: 0.3,
  });
  expect(mixOf({ ...DEFAULTS, menuMusicEnabled: false })).toMatchObject({
    effects: 0.5,
    menuMusic: 0,
  });
});
