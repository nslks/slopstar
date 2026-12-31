import { test as base } from "@playwright/test";

/** Leave the page after each test, because only one tab controls the game. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await provide(page);
    if (!page.isClosed()) await page.goto("about:blank");
  },
});
