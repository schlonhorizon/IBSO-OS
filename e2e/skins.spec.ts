import { expect, type Locator, test } from "@playwright/test";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

async function expectContrast(
  foreground: Locator,
  background: Locator = foreground,
) {
  const [ink, surface] = await Promise.all([
    foreground.evaluate((node) => getComputedStyle(node).color),
    background.evaluate((node) => getComputedStyle(node).backgroundColor),
  ]);
  function luminance(color: string) {
    const [red, green, blue] = color.match(/\d+/g)?.map((value) => {
      const channel = Number(value) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    }) ?? [NaN, NaN, NaN];
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
  const levels = [luminance(ink), luminance(surface)];
  expect(
    (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05),
    `Kontrast von ${ink} auf ${surface}`,
  ).toBeGreaterThanOrEqual(4.5);
}

test("Anmelde-Skins sind bei 320–1920 px lesbar und beachten reduzierte Bewegung", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("ibso.booted", "1"));
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.route("**/api/auth/profiles", (route) =>
    route.fulfill({
      json: {
        profiles: [
          {
            slug: "tom",
            name: "Tom",
            photo: "/team/tom.jpg",
            skin: "standard",
          },
          {
            slug: "grill",
            name: "Grill",
            photo: "/team/grill.jpg",
            skin: "amtsstube",
          },
          {
            slug: "rudolf",
            name: "Rudolf",
            photo: "/team/rudolf.jpg",
            skin: "winterdienst",
          },
        ],
      },
    }),
  );
  await page.goto("/");

  const frame = page.getByRole("main");
  await expect(frame).toHaveAttribute("data-skin", "standard");
  for (const width of [320, 768, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      for (const [name, id] of [
        ["Grill", "amtsstube"],
        ["Rudolf", "winterdienst"],
      ]) {
        await page
          .getByRole("button", { name: new RegExp(`^${name}`) })
          .click();
        await expect(frame).toHaveAttribute("data-skin", id);
        const pad = page.getByRole("region", { name: `PIN für ${name}` });
        const titlebar = frame.locator(".skin-titlebar");
        const key = pad.getByRole("button", { name: "Ziffer 1", exact: true });

        await expectContrast(titlebar.getByRole("heading"), titlebar);
        await expectContrast(titlebar.getByRole("button"), titlebar);
        const padTitle = pad.locator(".pinpad-heading");
        await expectContrast(padTitle, id === "amtsstube" ? padTitle : pad);
        await expectContrast(
          pad.getByRole("status"),
          pad.locator(".pinpad-display"),
        );
        await expectContrast(key.locator(".pinpad-keycap"));
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);

        await pad.press("1");
        await expect(
          pad.getByRole("group", { name: "1 von 4 Stellen eingegeben" }),
        ).toBeVisible();
        await pad.press("Backspace");
        await expect(
          pad.getByRole("group", { name: "0 von 4 Stellen eingegeben" }),
        ).toBeVisible();
      }
    }
  }

  const chainAnimation = () =>
    frame
      .locator(".skin-titlebar")
      .evaluate((node) => getComputedStyle(node, "::before").animationName);
  const snow = frame.locator("canvas");
  const snowFrame = () =>
    snow.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  expect(await chainAnimation()).toBe("none");
  const still = await snowFrame();
  await frame.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  expect(await snowFrame()).toBe(still);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(chainAnimation).toBe("winter-chain-pulse");
  await expect.poll(snowFrame).not.toBe(still);
  await page.getByRole("button", { name: "Tom", exact: true }).click();
  await expect(frame).toHaveAttribute("data-skin", "standard");
  await expect(snow).toHaveCount(0);
});
