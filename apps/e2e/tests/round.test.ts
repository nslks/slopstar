import { expect, type Page } from "@playwright/test";

import { test } from "./game";
import { installMicrophones, type Voice } from "./microphones";

const SONG = "Sing Test Scale by The Oscillators";
/** Points per second, nine notes of 900 ms and one of them golden. */
const POSSIBLE = 10 * 0.9 * 10;

async function openLobby(page: Page, voices: readonly Voice[]) {
  await installMicrophones(page, "scalescale1");
  await page.goto("/");
  await page.getByRole("button", { name: /^Play/ }).click();
  await page.getByRole("button", { name: SONG }).click();
  await expect(page.getByRole("combobox", { name: "Microphone" })).toBeVisible();
  for (const [index, voice] of voices.entries()) {
    if (index > 0) await page.getByRole("button", { name: "Add singer" }).click();
    await page.getByLabel("Name", { exact: true }).nth(index).fill(voice);
    await page.getByRole("combobox", { name: "Microphone" }).nth(index).selectOption(voice);
  }
}

async function results(page: Page) {
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible({ timeout: 30_000 });
  const rows = await page.locator("tbody tr").all();
  const cells = await Promise.all(rows.map((row) => row.getByRole("cell").allTextContents()));
  return cells.map(([rank, name, points, , golden]) => ({
    rank: Number(rank),
    name: name?.replace(" · Winner", "") ?? "",
    points: Number(points),
    golden,
  }));
}

test("four singers score independently", async ({ page }) => {
  await openLobby(page, ["silent", "off", "octave", "perfect"]);
  await page.screenshot({ path: "/results/lobby.png" });
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: "/results/lanes.png" });
  const places = await results(page);
  // Names and points exist in this page only.
  const stored = await page.evaluate(async () => [
    ...Object.keys(localStorage),
    ...Object.keys(sessionStorage),
    ...(await indexedDB.databases()).map(({ name }) => name),
    document.cookie,
  ]);
  expect(stored.filter(Boolean)).toEqual([]);
  const points: Partial<Record<string, number>> = Object.fromEntries(
    places.map(({ name, points }) => [name, points]),
  );
  console.log(`points of ${String(POSSIBLE)}: ${JSON.stringify(points)}`);
  // Pitch detection needs a moment at the start of each tone.
  await page.screenshot({ path: "/results/results.png" });
  expect(points.perfect).toBeGreaterThan(POSSIBLE * 0.75);
  expect(points.perfect).toBeLessThanOrEqual(POSSIBLE);
  expect(points.octave).toBeGreaterThan(POSSIBLE * 0.75);
  expect(points.off).toBeLessThan(POSSIBLE * 0.05);
  expect(points.silent).toBe(0);
  expect(places.find(({ name }) => name === "perfect")?.golden).toBe("1 of 1");
});

test("a pause and a lost microphone interrupt the round without costing points", async ({
  page,
}) => {
  await openLobby(page, ["crosstalk", "silent"]);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.waitForTimeout(2000);
  await page.keyboard.press("Escape");
  const status = page.getByRole("status");
  await expect(status).toHaveText("Paused");
  const position = () => page.evaluate(() => document.querySelector("audio")?.currentTime);
  const paused = await position();
  await page.waitForTimeout(1000);
  expect(await position()).toBe(paused);
  await page.keyboard.press("Escape");
  await expect(status).toBeHidden();

  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    window.unplug("crosstalk");
  });
  await expect(page.getByText("The microphone of crosstalk is gone.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume" })).toBeDisabled();
  await page.getByRole("button", { name: "Reconnect crosstalk" }).click();
  await page.getByRole("button", { name: "Resume" }).click();

  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.unplug("silent");
  });
  await page.getByRole("button", { name: "Continue without silent" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  const [only, ...others] = await results(page);
  console.log(`points of ${String(POSSIBLE)}: ${String(only?.points)}`);
  expect(others).toEqual([]);
  expect(only?.points).toBeGreaterThan(POSSIBLE * 0.65);
});

test("explains refused microphones", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(MediaDevices.prototype, {
      enumerateDevices: () => Promise.resolve([]),
      getUserMedia: () => Promise.reject(new DOMException("", "NotAllowedError")),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Play/ }).click();
  await page.getByRole("button", { name: SONG }).click();
  await page.getByRole("button", { name: "Allow microphones" }).click();
  await expect(page.getByRole("status")).toHaveText(/browser blocks microphones/);
});

test("a howling microphone leaves the speakers", async ({ page }) => {
  await openLobby(page, ["howl", "silent"]);
  await expect(page.getByRole("alert")).toHaveText(/no longer play howl/);
  await page.getByRole("button", { name: "Sound" }).click();
  await page.getByLabel("Microphone 1").fill("20");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

// `make e2e` searches the data folder and the log for this name afterwards.
test("leaving a round discards everything about it", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await openLobby(page, ["perfect"]);
  await page.getByLabel("Name", { exact: true }).fill("Secret Singer");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByTestId("points")).not.toHaveText("0");
  await page.getByRole("button", { name: "Choose another song" }).click();
  await expect(page.getByRole("heading", { name: "Choose a song" })).toBeVisible();
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((request) => /secret/i.test(request))).toEqual([]);
});

test("volumes change during a pause and survive a reload", async ({ page }) => {
  await openLobby(page, ["perfect"]);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Sound" }).focus();
  await page.keyboard.press("Enter");
  const music = page.getByLabel("Music", { exact: true });
  await music.focus();
  const before = Number(await music.inputValue());
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  const volume = () => page.evaluate(() => document.querySelector("audio")?.volume);
  expect(await volume()).toBeCloseTo((before - 10) / 100);
  await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel("Original singer")).toBeFocused();
  await page.screenshot({ path: "/results/sound.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Paused");
  await expect(page.getByRole("button", { name: "Sound" })).toBeFocused();

  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("button", { name: /^Settings/ }).click();
  await expect(music).toHaveValue(String(before - 10));
});
