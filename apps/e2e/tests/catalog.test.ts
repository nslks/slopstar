import { expect, type Page } from "@playwright/test";

import { test } from "./game";

const focused = (page: Page) => page.locator(":focus");
const screenshot = (page: Page, name: string) => page.screenshot({ path: `/results/${name}.png` });

test("the keyboard alone reaches every screen and dialog", async ({ page }) => {
  await page.goto("/");
  await expect(focused(page)).toHaveText(/^Play/);
  await screenshot(page, "menu");
  await page.keyboard.press("ArrowDown");
  await expect(focused(page)).toHaveText(/^Song library/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Song library" })).toBeVisible();

  const tile = page.getByRole("button", { name: "Manage Test Scale by The Oscillators" });
  await page.getByLabel("Search").focus();
  await page.keyboard.press("ArrowDown");
  await expect(focused(page)).toHaveAccessibleName(/^Manage/);
  await tile.focus();
  await screenshot(page, "library");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Title")).toBeFocused();
  for (let step = 0; step < 10; step++) {
    await page.keyboard.press("ArrowDown");
    expect(await dialog.locator(":focus").count()).toBe(1);
  }
  await dialog.getByRole("button", { name: "Delete", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(focused(page)).toHaveText("Keep song");
  await screenshot(page, "delete");
  await page.keyboard.press("Escape");
  await expect(focused(page)).toHaveText("Delete");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(tile).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(focused(page)).toHaveText(/^Play/);
});

test("searches, sorts and previews songs", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Play/ }).click();
  const titles = page.locator(".tile strong");
  await expect(titles).toHaveCount(3);
  await page.getByLabel("Sort by").selectOption("artist");
  await expect(titles.first()).toHaveText("No Picture");
  await page.getByLabel("Search").fill("alpha pic");
  await expect(titles).toHaveCount(1);
  await page.getByLabel("Search").fill("nothing");
  await expect(page.getByText("No song matches.")).toBeVisible();
  await page.getByLabel("Search").fill("");

  await page.getByRole("button", { name: /^Sing Test Scale/ }).focus();
  const video = page.getByTestId("preview").locator("video");
  await expect(video).toBeVisible();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(4);
  await screenshot(page, "preview");
  // Rapid changes start nothing.
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press(step % 2 ? "ArrowLeft" : "ArrowRight");
    await page.waitForTimeout(100);
  }
  await expect(page.getByTestId("preview")).toHaveCount(0);
});

test("corrects and deletes a song", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Song library/ }).click();
  await page.getByRole("button", { name: /^Manage Broken Download/ }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Corrected");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: /^Manage Corrected/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("button", { name: /^Manage Corrected/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Manage/ })).toHaveCount(3);
});

test("a second tab waits until the first one closes", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByText(/already open in another tab/)).toBeVisible();
  await page.goto("about:blank");
  await expect(second.getByRole("navigation")).toBeVisible();

  // A tab that disappears without a farewell loses control after its claim expires.
  await page.goto("/");
  await expect(page.getByText(/already open in another tab/)).toBeVisible();
  await second.route("**/api/session/release", (route) => route.abort());
  await second.close();
  await expect(page.getByRole("navigation")).toBeVisible({ timeout: 25_000 });
});
