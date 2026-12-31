import { type Browser, chromium, expect, firefox, type Page } from "@playwright/test";

import { test } from "./game";

declare global {
  interface Window {
    /** Sing A3 or be silent. Returns the time of the change. */
    sing: (on: boolean) => number;
  }
}

/** Replace the microphone of a phone with a tone. */
async function installVoice(page: Page) {
  await page.addInitScript(() => {
    let level: GainNode | undefined;
    let context: AudioContext | undefined;
    window.sing = (on) => {
      if (level && context) level.gain.setValueAtTime(on ? 0.4 : 0, context.currentTime);
      return Date.now();
    };
    Object.assign(MediaDevices.prototype, {
      getUserMedia: async () => {
        context = new AudioContext();
        await context.resume();
        const tone = context.createOscillator();
        tone.frequency.value = 220;
        level = context.createGain();
        level.gain.value = 0;
        const output = context.createMediaStreamDestination();
        tone.connect(level).connect(output);
        tone.start();
        return output.stream;
      },
    });
  });
}

let phones: Browser;

test.beforeAll(async ({ browserName }) => {
  // Phones use another engine than the shared screen. Browsers reveal the local address once the
  // microphone is allowed. The replaced microphone never asks, so the options reveal it here.
  phones =
    browserName === "chromium"
      ? await firefox.launch({
          args: [],
          firefoxUserPrefs: {
            "media.autoplay.default": 0,
            "media.peerconnection.ice.obfuscate_host_addresses": false,
            // Nobody can answer the question of a browser without a window.
            "permissions.default.microphone": 2,
          },
        })
      : await chromium.launch({
          args: [
            "--autoplay-policy=no-user-gesture-required",
            "--disable-features=WebRtcHideLocalIpsWithMdns",
          ],
        });
});

test.afterAll(() => phones.close());

async function openPhone(url: string, name: string, { voice = true } = {}) {
  const context = await phones.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const phone = await context.newPage();
  if (voice) await installVoice(phone);
  await phone.goto(url);
  await phone.getByLabel("Your name").fill(name);
  await phone.getByRole("button", { name: "Join as a microphone" }).click();
  return phone;
}

async function invite(page: Page) {
  await page.getByRole("button", { name: "Add phones" }).click();
  await expect(page.getByAltText("Code to join with a phone")).toBeVisible();
  return (await page.locator(".url").textContent()) ?? "";
}

test("phones join by code, sing, reconnect and leave", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Play/ }).click();
  await page.getByRole("button", { name: /^Sing Test Scale/ }).click();
  const url = await invite(page);
  expect(url).toMatch(/^https:\/\/phones:8443\/#[\w-]{20,}$/);
  await page.screenshot({ path: "/results/invitation.png" });
  const ada = await openPhone(url, "Ada");
  await expect(ada.getByRole("status")).toHaveText("Connected. Sing!", { timeout: 20_000 });
  const ben = await openPhone(url, "Ben");
  await expect(ben.getByRole("status")).toHaveText("Connected. Sing!", { timeout: 20_000 });
  await ada.screenshot({ path: "/results/phone.png" });
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(2);

  const blocked = await openPhone(url, "Eve", { voice: false });
  await expect(blocked.getByRole("alert")).toHaveText(/blocks the microphone/);
  await blocked.context().close();

  // Closing the dialog ended the invitation.
  const late = await openPhone(url, "Late");
  await expect(late.getByRole("alert")).toHaveText(/no longer valid/);
  await late.context().close();

  // Time from the change on the phone until the shared screen has analyzed it.
  const meter = page.getByRole("meter", { name: "Level of Ada" });
  const delays: number[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const on = attempt % 2 === 0;
    const seen = meter.evaluate(
      (element, on) =>
        new Promise<number>((resolve) => {
          requestAnimationFrame(function check() {
            if ((element as HTMLMeterElement).value > -30 === on) resolve(Date.now());
            else requestAnimationFrame(check);
          });
        }),
      on,
    );
    await page.waitForTimeout(400);
    const changed = await ada.evaluate((on) => window.sing(on), on);
    delays.push((await seen) - changed);
  }
  console.log(`phone delay in ms: ${delays.join(" ")}`);
  delays.sort((a, b) => a - b);
  // A busy computer slows the drawing. This limit only notices a growing delay.
  expect(delays[4]).toBeLessThan(1500);

  // The song starts and ends with A3. Only Ada sings.
  await ada.evaluate(() => window.sing(true));
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect
    .poll(async () => Number(await page.getByTestId("points").first().textContent()))
    .toBeGreaterThan(4);

  await ada.close();
  await expect(page.getByText("The microphone of Ada is gone.")).toBeVisible({ timeout: 20_000 });
  const again = await openPhone(await invite(page), "Ada");
  await expect(again.getByRole("status")).toHaveText("Connected. Sing!", { timeout: 20_000 });
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  expect(Number(await page.getByTestId("points").first().textContent())).toBeGreaterThan(4);
  expect(await page.getByTestId("points").nth(1).textContent()).toBe("0");

  await ben.getByRole("button", { name: "Leave" }).click();
  await expect(ben.getByRole("alert")).toHaveText(/You left the game/);
  await page.getByRole("button", { name: "Continue without Ben" }).click();
  await page.getByRole("button", { name: "Choose another song" }).click();
  await page.getByRole("button", { name: /^Sing Test Scale/ }).click();
  await page.getByRole("button", { name: "Remove Ada" }).click();
  await expect(again.getByRole("alert")).toHaveText(/You were removed/);
});
