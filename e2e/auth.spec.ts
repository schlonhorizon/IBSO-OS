import { expect, type Locator, test } from "@playwright/test";

const startPin = process.env.IBSO_E2E_START_PIN ?? "";
const personalPin = process.env.IBSO_E2E_PERSONAL_PIN ?? "";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

async function enterPin(keypad: Locator, pin: string, touch: boolean) {
  if (touch) {
    for (const digit of pin)
      await keypad
        .getByRole("button", { name: `Ziffer ${digit}`, exact: true })
        .tap();
  } else {
    await keypad.pressSequentially(pin);
  }
}

test("Boot, Erstanmeldung, Benutzerwechsel und Abmeldung", async ({
  page,
  isMobile,
}, testInfo) => {
  const profile = isMobile ? "Handy-Profil" : "Desktop-Profil";
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "IBSO-OS", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".boot-wordmark")).toHaveCSS(
    "animation-name",
    isMobile ? "none" : "boot-assemble",
  );
  await expect(page.locator(".boot-screen")).toHaveAttribute(
    "data-boot",
    "ready",
  );
  await expect(page.locator(".boot-transcript")).toContainText(
    "VERBINDE MIT MAINFRAME IBSO-01 …",
  );
  await expect(page.locator(".boot-solid")).toHaveCSS(
    "animation-name",
    isMobile ? "none" : "boot-solid",
  );
  if (isMobile) {
    /* Reduzierte Bewegung: sofort einfarbig. */
    await expect(page.locator(".boot-solid")).toHaveCSS("opacity", "1");
  }
  if (isMobile) {
    if (process.env.IBSO_E2E_OUTPUT)
      await page.screenshot({ path: testInfo.outputPath("boot.png") });
    await page.touchscreen.tap(8, 8);
  } else {
    const bootSkip = page.locator(".boot-skip");
    await bootSkip.hover();
    const bootSkipStyle = await bootSkip.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        transitionProperty: style.transitionProperty,
        boxShadow: style.boxShadow,
      };
    });
    expect(bootSkipStyle.transitionProperty).toBe("transform, opacity");
    expect(bootSkipStyle.boxShadow).toBe("none");
    await page.keyboard.press("a");
  }
  const login = page.getByRole("heading", { name: "Anmeldung", exact: true });
  await expect(login).toBeVisible();
  const profiles = page.getByRole("region", { name: "Profil auswählen" });
  await expect(profiles.getByRole("button").last()).toHaveAccessibleName(
    /Rudolf der Schneemann\s+Gemeinschaftskonto/,
  );
  await expect(
    page.getByRole("navigation", { name: "Hauptnavigation" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: profile }).click();
  const keypad = page.getByRole("region", { name: `PIN für ${profile}` });
  await expect(keypad).toBeFocused();
  const keyBox = await keypad
    .getByRole("button", { name: "Ziffer 5", exact: true })
    .boundingBox();
  expect(keyBox?.height ?? 0).toBeGreaterThanOrEqual(isMobile ? 56 : 64);
  if (isMobile) {
    const padBox = await keypad.boundingBox();
    const viewport = page.viewportSize();
    expect(padBox?.width ?? 0).toBeGreaterThanOrEqual(
      (viewport?.width ?? 0) - 48,
    );
  }
  await enterPin(keypad, personalPin, isMobile);
  await expect(keypad).toHaveAttribute("data-pin-status", "error");
  if (!isMobile) {
    await expect
      .poll(() =>
        keypad
          .locator(".pinpad-display")
          .evaluate((element) => getComputedStyle(element).animationName),
      )
      .toContain("pinpad-alarm");
  }
  await enterPin(keypad, startPin, isMobile);
  if (!isMobile)
    await expect(keypad).toHaveAttribute("data-pin-status", "success");
  await expect(
    page.getByRole("heading", { name: "Eigene PIN festlegen" }),
  ).toBeVisible();
  expect((await page.request.get("/api/ping")).status()).toBe(403);
  await enterPin(
    page.getByRole("region", { name: "Neue PIN eingeben" }),
    personalPin,
    isMobile,
  );
  await enterPin(
    page.getByRole("region", { name: "Eigene PIN bestätigen" }),
    personalPin,
    isMobile,
  );

  const header = page.getByRole("banner");
  const mainframe = header.getByRole("complementary", {
    name: "Mainframe-Verbindung",
  });
  await expect(mainframe).toBeVisible();
  await expect(mainframe).toContainText("MAINFRAME IBSO-01");
  const menu = header.getByRole("button", {
    name: `Benutzerkonto: ${profile}`,
  });
  await expect(menu).toBeVisible();
  expect(
    await header.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(
    await header.evaluate((element) => element.clientWidth),
  );
  expect((await page.request.get("/api/ping")).status()).toBe(200);
  await expect(
    page.getByRole("heading", {
      name: "Ein Standard für alles, was wir bauen.",
    }),
  ).toBeVisible();

  if (isMobile) {
    // Kompakte Handy-Leiste: Mainframe nur als Ring, Profil, Menüknopf; „+ Neue Norm“ bleibt sichtbar; kein Überlauf bei 320 px und 390 px.
    const originalViewport = page.viewportSize();
    const newNormMobile = header.getByRole("link", { name: "+ Neue Norm" });
    const footerBausteine = page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Bausteine" });
    await expect(footerBausteine).toBeVisible();

    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 640 });
      await expect(newNormMobile).toBeVisible();
      const mfBox = await mainframe.boundingBox();
      expect(mfBox?.width ?? 999).toBeLessThanOrEqual(46);
      expect(mfBox?.height ?? 999).toBeLessThanOrEqual(46);
      expect(
        await header.evaluate((element) => element.scrollWidth),
      ).toBeLessThanOrEqual(
        await header.evaluate((element) => element.clientWidth),
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 320, height: 640 });

    const mobileMenuBtn = header.getByRole("button", {
      name: "Alle Apps und Menü öffnen",
    });
    await expect(mobileMenuBtn).toBeVisible();
    await mobileMenuBtn.tap();
    const launcher = page.getByRole("dialog", {
      name: "Alle Apps",
      exact: true,
    });
    await expect(launcher).toBeVisible();
    const tiles = launcher.getByRole("link");
    await expect(tiles.first()).toHaveAttribute("aria-current", "page");
    await expect(tiles.first()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tiles.nth(1)).toBeFocused();
    const mobileTafelToggle = launcher.locator(".tafel-toggle");
    const mobileThemeBtn = launcher.getByRole("button", {
      name: /Modus wechseln/,
    });
    await expect(mobileTafelToggle).toBeVisible();
    await expect(mobileThemeBtn).toBeVisible();
    const mobileTafelBox = await mobileTafelToggle.boundingBox();
    const mobileThemeBox = await mobileThemeBtn.boundingBox();
    expect(mobileTafelBox && mobileThemeBox).toBeTruthy();
    if (mobileTafelBox && mobileThemeBox) {
      expect(
        Math.abs(mobileTafelBox.width - mobileThemeBox.width),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(mobileTafelBox.height - mobileThemeBox.height),
      ).toBeLessThanOrEqual(1);
    }
    await expect(mobileTafelToggle).toHaveAttribute("aria-pressed", "true");
    await mobileTafelToggle.focus();
    await page.keyboard.press("Space");
    await expect(mobileTafelToggle).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(mobileTafelToggle).toHaveAttribute("aria-pressed", "true");
    const themeBefore = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    await mobileThemeBtn.click();
    const themeAfter = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(themeAfter).not.toBe(themeBefore);
    await page.keyboard.press("Escape");
    await expect(launcher).toHaveCount(0);
    await expect(mobileMenuBtn).toBeFocused();
    if (originalViewport) {
      await page.setViewportSize(originalViewport);
    }
  } else {
    // Zweizeilige Desktop-Kopfleiste: Reihenfolge in Zeile 1 und Zeile 2 darunter.
    const tafelToggle = header.locator(".tafel-toggle");
    const themeBtn = header.getByRole("button", { name: /Modus wechseln/ });
    const nav = header.getByRole("navigation", { name: "Hauptnavigation" });
    await expect(tafelToggle).toBeVisible();
    await expect(themeBtn).toBeVisible();
    await expect(nav).toBeVisible();

    const mfBox = await mainframe.boundingBox();
    const profileBox = await menu.boundingBox();
    const tafelBox = await tafelToggle.boundingBox();
    const themeBox = await themeBtn.boundingBox();
    const navBox = await nav.boundingBox();
    expect(mfBox && profileBox && tafelBox && themeBox && navBox).toBeTruthy();
    if (mfBox && profileBox && tafelBox && themeBox && navBox) {
      expect(mfBox.x).toBeLessThan(profileBox.x);
      expect(profileBox.x).toBeLessThan(tafelBox.x);
      expect(tafelBox.x).toBeLessThan(themeBox.x);
      expect(navBox.y).toBeGreaterThan(mfBox.y + mfBox.height - 2);
      expect(navBox.height).toBeLessThanOrEqual(52);
      // Schalter „Tafeln“ ist quadratisch (gleich groß wie Hell/Dunkel) und springt beim Umschalten nicht.
      expect(tafelBox.height).toBeLessThanOrEqual(46);
      expect(Math.abs(tafelBox.width - themeBox.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(tafelBox.height - themeBox.height)).toBeLessThanOrEqual(
        1,
      );
      await expect(tafelToggle).toHaveAttribute("aria-label", "Tafeln an/aus");
      await expect(tafelToggle).toHaveAttribute("title", "Tafeln an/aus");
      await expect(tafelToggle).toHaveAttribute("aria-pressed", "true");
      const themeXBefore = themeBox.x;
      await tafelToggle.click();
      await expect(tafelToggle).toHaveAttribute("aria-pressed", "false");
      const tafelBoxAfter = await tafelToggle.boundingBox();
      const themeBoxAfter = await themeBtn.boundingBox();
      expect(
        Math.abs((tafelBoxAfter?.width ?? 0) - tafelBox.width),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs((themeBoxAfter?.x ?? 0) - themeXBefore),
      ).toBeLessThanOrEqual(1);
      await tafelToggle.click();
      await expect(tafelToggle).toHaveAttribute("aria-pressed", "true");

      // Hauptmenü-Reihenfolge: Alle Apps · Normensystem (Dropdown) · Mitglieder (Dropdown) · + Neue Norm rechts; Bausteine im Footer.
      const allAppsBtn = nav.getByRole("button", { name: "Alle Apps" });
      const normenTrigger = nav.getByRole("button", { name: "Normensystem" });
      const membersTrigger = nav.getByRole("button", { name: "Mitglieder" });
      const newNormLink = nav.getByRole("link", { name: "+ Neue Norm" });
      await expect(allAppsBtn).toBeVisible();
      await expect(normenTrigger).toBeVisible();
      await expect(membersTrigger).toBeVisible();
      await expect(newNormLink).toBeVisible();
      await expect(nav.getByRole("link", { name: "Bausteine" })).toHaveCount(0);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toContainText(
        "© 2026 IBSO™ – Intergalaktische Baustandard Organisation. Alle Rechte vorbehalten.",
      );
      await expect(
        footer.getByRole("link", { name: "Bausteine" }),
      ).toBeVisible();

      const normenBox = await normenTrigger.boundingBox();
      const allAppsBox = await allAppsBtn.boundingBox();
      const membersBox = await membersTrigger.boundingBox();
      const newNormBox = await newNormLink.boundingBox();
      expect(allAppsBox && normenBox && membersBox && newNormBox).toBeTruthy();
      if (allAppsBox && normenBox && membersBox && newNormBox) {
        expect(allAppsBox.x).toBeLessThan(normenBox.x);
        expect(normenBox.x).toBeLessThan(membersBox.x);
        expect(membersBox.x).toBeLessThan(newNormBox.x);
      }
      await normenTrigger.click();
      const normenMenu = page.getByRole("menu", {
        name: "Normensystem",
      });
      await expect(
        normenMenu.getByRole("menuitem", { name: "Normtafel" }),
      ).toBeVisible();
      await expect(
        normenMenu.getByRole("menuitem", { name: "Verzeichnis" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(normenTrigger).toBeFocused();

      await membersTrigger.click();
      const membersMenu = page.getByRole("menu", { name: "Mitglieder" });
      await expect(
        membersMenu.getByRole("menuitem", { name: "Team" }),
      ).toBeVisible();
      await expect(
        membersMenu.getByRole("menuitem", { name: "Rangliste" }),
      ).toBeVisible();
      await expect(
        membersMenu.getByRole("menuitem", { name: "Shop" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(membersTrigger).toBeFocused();
    }
  }
  await menu.click();
  await expect(
    page.getByRole("button", { name: "Kollegen einstellen" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Benutzer wechseln" }).click();
  await expect(login).toBeVisible();
  await expect(page.getByRole("button", { name: profile })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "Boot überspringen" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Grill" }).click();
  await expect(page.getByRole("button", { name: "Grill" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await enterPin(
    page.getByRole("region", { name: "PIN für Grill" }),
    startPin,
    isMobile,
  );
  await page.getByRole("button", { name: "Benutzerkonto: Grill" }).click();
  await page.getByRole("link", { name: "Mein Profil" }).click();
  await expect(page).toHaveURL(/\/profil\/grill$/);
  await page.getByRole("button", { name: "Benutzerkonto: Grill" }).click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(login).toBeVisible();
  await page.reload();
  await expect(login).toBeVisible();
  await expect(page.getByRole("button", { name: "Grill" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect((await page.request.get("/api/ping")).status()).toBe(403);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  if (process.env.IBSO_E2E_OUTPUT)
    await page.screenshot({
      path: testInfo.outputPath("anmeldung.png"),
      fullPage: true,
    });
});

test("Rudolf gelangt ohne PIN-Wechsel direkt in die Shell", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: isMobile ? "Zur Anmeldung" : "Boot überspringen",
    })
    .click();
  await page
    .getByRole("button", { name: /Rudolf.*Gemeinschaftskonto/ })
    .click();
  await enterPin(
    page.getByRole("region", { name: "PIN für Rudolf der Schneemann" }),
    startPin,
    isMobile,
  );
  await page
    .getByRole("button", { name: "Benutzerkonto: Rudolf der Schneemann" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Benutzerkonto" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Testbereich" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "PIN ändern" })).toHaveCount(0);
});

test("Admin kann Rudolfs PIN verwalten und ein neues Profil anlegen", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Das Admin-Menü wird im Desktop-Durchlauf geprüft.");
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Boot überspringen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Anmeldung", exact: true }),
  ).toBeVisible({ timeout: 6000 });
  await page.getByRole("button", { name: "Schlon", exact: true }).click();
  await enterPin(
    page.getByRole("region", { name: "PIN für Schlon" }),
    startPin,
    false,
  );
  await enterPin(
    page.getByRole("region", { name: "Neue PIN eingeben" }),
    personalPin,
    false,
  );
  await enterPin(
    page.getByRole("region", { name: "Eigene PIN bestätigen" }),
    personalPin,
    false,
  );
  await page.getByRole("button", { name: "Benutzerkonto: Schlon" }).click();
  await page.getByRole("button", { name: "Testbereich" }).click();
  const dialog = page.getByRole("dialog", { name: "Testbereich" });
  await dialog.getByRole("button", { name: "Normen", exact: true }).click();
  await dialog.getByRole("textbox").fill("ZURÜCKSETZEN");
  await expect(
    dialog.getByRole("button", { name: "Jetzt zurücksetzen" }),
  ).toBeDisabled();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      colorScheme,
    );
    for (const width of [320, 768, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(dialog.getByRole("textbox")).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    }
  }
  await dialog.getByRole("button", { name: "Feed", exact: true }).click();
  await expect(dialog.getByRole("textbox")).toHaveValue("");
  await dialog.getByRole("textbox").fill("ZURÜCKSETZEN");
  await dialog.getByRole("button", { name: "Jetzt zurücksetzen" }).click();
  await expect(dialog.getByRole("status")).toContainText(
    /Feed zurückgesetzt.*backups\/ibso-.*\.db/,
  );
  await dialog.getByRole("button", { name: "Dialog schließen" }).click();
  await page.getByRole("button", { name: "Benutzerkonto: Schlon" }).click();
  await page.getByRole("button", { name: "Anmeldeprofile verwalten" }).click();
  await page.getByRole("combobox", { name: "Profil" }).click();
  await page.getByRole("option", { name: "Rudolf der Schneemann" }).click();
  await page.getByRole("button", { name: "Sperre aufheben" }).click();
  await expect(
    page.getByText("Profilsperre aufgehoben", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Neue gemeinsame PIN").fill(startPin);
  await page.getByRole("button", { name: "PIN zurücksetzen" }).click();
  await expect(
    page.getByText("Gemeinsame PIN gesetzt", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dialog schließen" }).click();
  await page.getByRole("button", { name: "Benutzerkonto: Schlon" }).click();
  await page.getByRole("button", { name: "Kollegen einstellen" }).click();
  await page
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Testkollegin");
  await page
    .getByRole("button", { name: "Profilfoto", exact: true })
    .setInputFiles("apps/web/public/team/tom.jpg");
  await expect(
    page.getByLabel("Vorschau des quadratischen Profilfotos"),
  ).toHaveAttribute("width", "600");
  await page.getByLabel("Vergrößerung").press("ArrowRight");
  await page.getByLabel("Start-PIN").fill(startPin);
  await page.getByRole("button", { name: "Profil anlegen" }).click();
  await expect(
    page.getByText("Anmeldeprofil erstellt", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Benutzerkonto: Schlon" }).click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(
    page.getByRole("button", { name: "Testkollegin" }),
  ).toBeVisible();
  const response = await page.request.get("/api/auth/photos/testkollegin");
  expect(response.headers()["content-type"]).toBe("image/jpeg");
});
