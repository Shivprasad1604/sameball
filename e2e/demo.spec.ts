import { expect, test } from "@playwright/test";

test("demo: Jump to LBW spoils the left phone; the right phone holds it, then unlocks", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Jump to LBW" }).click();

  const left = page.getByRole("region", { name: "Normal watch-along chat", exact: true });
  const right = page.getByRole("region", { name: "SAME BALL", exact: true });

  // Left: fans with short delays already reacted to the LBW → shown early.
  await expect(left.getByText(/SPOILED · \d+s early/).first()).toBeVisible({ timeout: 30_000 });
  await expect(left.getByTestId("spoiled-naive")).not.toHaveText("Moments spoiled: 0");

  // Right: the same reactions wait in the vault (only a count is shown)…
  await expect(right.getByTestId("vault-counter")).toBeVisible({ timeout: 30_000 });
  await expect(right.getByText(/SPOILED/)).toHaveCount(0);

  // …and unlock once this phone's screen shows 16.3.
  await expect(right.getByText("🔓 16.3").first()).toBeVisible({ timeout: 60_000 });
  await expect(right.getByTestId("spoiled-main")).toHaveText("Moments spoiled: 0");
  await expect(page.getByText("Simulated match · demo data").first()).toBeVisible();
});
