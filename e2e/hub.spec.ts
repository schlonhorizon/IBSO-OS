import { expect, type Locator, type Page, test } from "@playwright/test";

const startPin = process.env.IBSO_E2E_START_PIN ?? "";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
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

const normtafelHeading = "Ein Standard für alles, was wir bauen.";

test("Hub: Lagebericht, Begrüßung und App-Kacheln auf /, Klick führt zur App", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: /^Lagebericht vom \d{1,2}\. \S+ \d{4}$/,
    }),
  ).toBeVisible();
  await expect(page.getByText("Guten Tag, Grill.")).toBeVisible();
  await expect(page.locator('[data-slot="mainframe-line"]')).toContainText(
    /^MAINFRAME IBSO-01 · /,
  );
  // Der Hub gehört zu „/“, nicht mehr die Normtafel.
  await expect(
    page.getByRole("heading", { name: normtafelHeading }),
  ).toHaveCount(0);

  const tiles = page.locator("a[data-hub-tile]");
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.count()).toBeGreaterThanOrEqual(6);
  for (const id of [
    "normen",
    "team",
    "coins",
    "planer",
    "spielstand",
    "werke",
  ]) {
    await expect(page.locator(`a[data-hub-tile="${id}"]`)).toBeVisible();
  }
  await expect(
    page.locator("a[data-hub-tile]", { hasText: /^Feed/ }),
  ).toHaveCount(0);

  // Zwei Spalten auf dem Handy, kein seitliches Überlaufen.
  if (isMobile) {
    const first = await tiles.nth(0).boundingBox();
    const second = await tiles.nth(1).boundingBox();
    const third = await tiles.nth(2).boundingBox();
    expect(first && second && third).toBeTruthy();
    if (first && second && third) {
      expect(Math.abs(first.y - second.y)).toBeLessThanOrEqual(1);
      expect(second.x).toBeGreaterThan(first.x + first.width - 1);
      expect(third.y).toBeGreaterThan(first.y + first.height - 1);
    }
  }
  for (const width of [320, 768, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }

  await page.locator('a[data-hub-tile="normen"]').click();
  await expect(page).toHaveURL(/\/normen$/);
  await expect(
    page.getByRole("heading", { name: normtafelHeading }),
  ).toBeVisible();
});

test("Hub: Spielstand-Widget und Kachel-Kennzahl passen zum Archiv", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const response = await page.request.get("/api/spielstand/saves");
  expect(response.ok()).toBe(true);
  const { saves } = (await response.json()) as {
    saves: Array<{ savedAt: string; playDurationSeconds: number }>;
  };
  await page.goto("/");

  const widget = page.locator('[data-hub-widget="spielstand"]');
  const tile = page.locator('a[data-hub-tile="spielstand"]');
  if (saves.length === 0) {
    await expect(widget.getByText("Noch kein Spielstand")).toBeVisible();
    await expect(tile).toContainText("Noch kein Stand");
    return;
  }
  const newest = [...saves].sort(
    (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt),
  )[0];
  const hours = Math.floor((newest?.playDurationSeconds ?? 0) / 3600);
  await expect(tile).toContainText(`Spielzeit ${hours} h`);
  await expect(
    widget.getByRole("heading", { name: "Seit der letzten Sitzung" }),
  ).toBeVisible();
  await expect(
    widget.getByRole("heading", { name: "Spielfortschritt" }),
  ).toBeVisible();
  await expect(widget.getByRole("progressbar")).toHaveAttribute(
    "aria-valuemax",
    "48",
  );
  await widget.getByRole("link", { name: "Zum Spielstand" }).click();
  await expect(page).toHaveURL(/\/spielstand$/);
});

test("Normtafel unter /normen: Direktaufruf, Navigation und Zurück zum Hub", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/normen");
  await expect(
    page.getByRole("heading", { name: normtafelHeading }),
  ).toBeVisible();

  if (!isMobile) {
    const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
    await nav.getByRole("button", { name: "Normensystem" }).click();
    await page.getByRole("menuitem", { name: "Verzeichnis" }).click();
    await expect(page).toHaveURL(/\/verzeichnis$/);
    await nav.getByRole("button", { name: "Normensystem" }).click();
    await page.getByRole("menuitem", { name: "Normtafel" }).click();
    await expect(page).toHaveURL(/\/normen$/);
    await expect(
      page.getByRole("heading", { name: normtafelHeading }),
    ).toBeVisible();
    await nav.getByRole("link", { name: "Übersicht" }).click();
  } else {
    await page.getByRole("link", { name: /IBSO/ }).first().click();
  }
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: /^Lagebericht vom/ }),
  ).toBeVisible();
});

test("Normen: Nach dem Löschen einer leeren Reihe landet man auf /normen", async ({
  page,
  isMobile,
}) => {
  const code = isMobile ? 9700 : 9800;
  await loginAsGrill(page, isMobile);
  const created = await page.request.post("/api/normen/series", {
    data: { code, title: `Hub-Test ${code}` },
  });
  expect([201, 409]).toContain(created.status());

  await page.goto(`/verzeichnis?reihe=${code}`);
  await page.getByRole("button", { name: "Reihe bearbeiten" }).click();
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await page.getByRole("button", { name: "Endgültig löschen" }).click();

  await expect(page).toHaveURL(/\/normen$/);
  await expect(
    page.getByRole("heading", { name: normtafelHeading }),
  ).toBeVisible();
});
