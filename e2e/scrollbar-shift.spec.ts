import { expect, type Locator, type Page, test } from "@playwright/test";

const startPin = process.env.IBSO_E2E_START_PIN ?? "";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
  launchOptions: {
    ignoreDefaultArgs: ["--hide-scrollbars"],
  },
});

async function enterPin(keypad: Locator, pin: string, touch: boolean) {
  if (touch) {
    for (const digit of pin) {
      await keypad
        .getByRole("button", { name: `Ziffer ${digit}`, exact: true })
        .tap();
    }
  } else {
    await keypad.pressSequentially(pin);
  }
}

async function loginAsGrill(page: Page, isMobile: boolean) {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: isMobile ? "Zur Anmeldung" : "Boot überspringen",
    })
    .click();
  await page.getByRole("button", { name: "Grill", exact: true }).click();
  await enterPin(
    page.getByRole("region", { name: "PIN für Grill" }),
    startPin,
    isMobile,
  );
  await expect(
    page.getByRole("button", { name: "Benutzerkonto: Grill" }),
  ).toBeVisible();
}

test("Menü und Dialoge verschieben den Hauptinhalt nicht (1280/1920 px Desktop, 320 px Mobil, Hell/Dunkel)", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/ui");
  await expect(
    page.getByRole("heading", { name: "Bausteine & Tokens", exact: true }),
  ).toBeVisible();

  const main = page.locator("#main-content");

  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 568 });
    const before = await main.boundingBox();
    expect(before).not.toBeNull();

    const launcherTrigger = page.getByRole("button", {
      name: "Alle Apps und Menü öffnen",
    });
    await launcherTrigger.tap();
    const launcher = page.getByRole("dialog", {
      name: "Alle Apps",
      exact: true,
    });
    await expect(launcher).toBeVisible();

    const during = await main.boundingBox();
    expect(during?.x).toBe(before?.x);

    await page.keyboard.press("Escape");
    await expect(launcher).toBeHidden();
    await expect(launcherTrigger).toBeFocused();

    const after = await main.boundingBox();
    expect(after?.x).toBe(before?.x);
    return;
  }

  for (const check of [
    { width: 1280, height: 720, theme: "dark" as const },
    { width: 1920, height: 1080, theme: "light" as const },
  ]) {
    await page.setViewportSize({ width: check.width, height: check.height });

    if (check.theme === "light") {
      await page
        .getByRole("button", { name: "Zum hellen Modus wechseln" })
        .click();
    }
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      check.theme,
    );

    const metrics = await page.evaluate(() => ({
      scrollbarWidth: window.innerWidth - document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(metrics.scrollbarWidth).toBeGreaterThan(0);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.innerHeight);

    const before = await main.boundingBox();
    expect(before).not.toBeNull();

    // 1. Dropdown „Normensystem“ öffnen, Position prüfen, per Esc schließen + Fokus prüfen
    const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
    const normenTrigger = nav.getByRole("button", { name: "Normensystem" });
    await normenTrigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();

    const duringDropdown = await main.boundingBox();
    expect(duringDropdown?.x).toBe(before?.x);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(normenTrigger).toBeFocused();

    const afterDropdown = await main.boundingBox();
    expect(afterDropdown?.x).toBe(before?.x);

    // 2. Dialog „Benutzerkonto“ öffnen, Position prüfen, per Esc schließen + Fokus prüfen
    const accountTrigger = page.getByRole("button", {
      name: "Benutzerkonto: Grill",
    });
    await accountTrigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const duringDialog = await main.boundingBox();
    expect(duringDialog?.x).toBe(before?.x);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(accountTrigger).toBeFocused();

    const afterDialog = await main.boundingBox();
    expect(afterDialog?.x).toBe(before?.x);
  }
});
