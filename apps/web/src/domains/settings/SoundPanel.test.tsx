import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { DEFAULTS } from "./domain/sound";
import { SoundPanel } from "./SoundPanel";
import { useSound } from "./useSound";

const request = vi.fn<(path: string, options: RequestInit) => Promise<Response>>();

function Panel() {
  return <SoundPanel {...useSound()} />;
}

beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset().mockResolvedValue(Response.json({ ...DEFAULTS, vocals: 60 }));
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const slider = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

it("shows the stored volumes and saves only the final position", async () => {
  render(<Panel />);
  await wait(0);
  expect(slider("Original singer").value).toBe("60");
  for (const value of ["10", "5", "0"]) {
    fireEvent.change(slider("Original singer"), { target: { value } });
  }
  expect(screen.getByText("Off")).toBeTruthy();
  await wait(300);
  expect(request).toHaveBeenCalledTimes(2);
  expect(JSON.parse(request.mock.calls[1]?.[1].body as string)).toEqual({ ...DEFAULTS, vocals: 0 });
});

it("keeps an early change when the stored values arrive late", async () => {
  render(<Panel />);
  fireEvent.click(screen.getByLabelText("Play effects"));
  await wait(0);
  expect(slider("Play effects").checked).toBe(false);
});

it("applies changes that cannot be saved and says so", async () => {
  request.mockRejectedValue(new TypeError("offline"));
  render(<Panel />);
  fireEvent.change(slider("Everything"), { target: { value: "20" } });
  await wait(300);
  expect(slider("Everything").value).toBe("20");
  expect(screen.getByRole("alert").textContent).toMatch(/could not be saved/);
});
