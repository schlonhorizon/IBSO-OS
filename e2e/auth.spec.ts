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
  if (isMobile) {
    if (process.env.IBSO_E2E_OUTPUT)
      await page.screenshot({ path: testInfo.outputPath("boot.png") });
    await page.touchscreen.tap(8, 8);
  } else {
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
