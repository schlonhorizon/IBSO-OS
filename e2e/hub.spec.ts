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

test("Hub: Coins-Widget zeigt Kontostand und Rangliste passend zu den Coins-APIs", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  const widget = page.locator('[data-hub-widget="coins"]');
  await expect(widget).toBeVisible();

  const account = await (
    await page.request.get("/api/coins/profiles/grill")
  ).json();
  const board = await (await page.request.get("/api/coins/board")).json();
  const sorted = [...board.ranking].sort(
    (a, b) =>
      b.earned - a.earned ||
      b.balance - a.balance ||
      a.name.localeCompare(b.name, "de"),
  );

  // Kontostand: Widget, Kachel-Kennzahl und API stimmen überein.
  await expect(widget.locator("[data-coins-hub-balance]")).toContainText(
    `${account.balance} Coins`,
  );
  await expect(page.locator('a[data-hub-tile="coins"]')).toContainText(
    `${account.balance} Coins`,
  );

  // Rangliste: gleiche Profile, gleiche Reihenfolge, gleiche verdiente Coins.
  const items = widget.locator("ol > li");
  await expect(items).toHaveCount(sorted.length);
  for (const [index, entry] of sorted.entries()) {
    await expect(items.nth(index)).toContainText(entry.name);
    await expect(items.nth(index)).toContainText(`${entry.earned} Coins`);
  }

  // Eigenes Profil ist genau einmal hervorgehoben.
  const own = widget.locator("[data-coins-hub-own]");
  await expect(own).toHaveCount(1);
  await expect(own).toContainText("Grill");
  await expect(own).toHaveAttribute("aria-current", "true");

  // Links führen zu Rangliste und Shop.
  await widget.getByRole("link", { name: "Zur Rangliste" }).click();
  await expect(page).toHaveURL(/\/muenztafel$/);
  await page.goto("/");
  await widget.getByRole("link", { name: "Zum IBSO-Shop" }).click();
  await expect(page).toHaveURL(/\/shop$/);
});

test("Hub: Feed-Widget postet, aktualisiert die Liste und begrenzt auf 140 Zeichen", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  const widget = page.locator('[data-hub-widget="feed"]');
  await expect(widget).toBeVisible();
  await expect(widget.getByRole("link", { name: "Zum Feed" })).toBeVisible();

  const input = widget.getByRole("textbox", { name: "Kurzmeldung" });
  const text = `Hub-E2E ${Date.now()}`;

  // Limit: 141 Zeichen werden angezeigt, aber nicht gesendet.
  await input.fill("x".repeat(141));
  await expect(widget).toContainText("141 / 140 Zeichen");
  await widget.getByRole("button", { name: "Posten" }).click();
  await expect(widget).toContainText("höchstens 140 Zeichen");

  // Gültiger Beitrag erscheint im Widget und im Feed.
  await input.fill(text);
  await widget.getByRole("button", { name: "Posten" }).click();
  await expect(widget.locator("[data-feed-hub-post]").first()).toContainText(
    text,
  );
  await expect(input).toHaveValue("");

  await widget.getByRole("link", { name: "Zum Feed" }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(page.getByText(text).first()).toBeVisible();

  // Aufräumen: eigenen Test-Beitrag löschen.
  const list = await (await page.request.get("/api/feed/posts")).json();
  const own = list.threads.find((t: { body: string }) => t.body === text);
  if (own) await page.request.delete(`/api/feed/posts/${own.id}`);
});

test("Hub: Werke-Widget zeigt Engpässe, freie Kapazitäten und Strom passend zur Kapazitäts-API", async ({
  page,
  isMobile,
}) => {
  const suffix = isMobile ? "Handy" : "Desktop";
  await loginAsGrill(page, isMobile);

  // Ein Lieferant erzeugt 100/min, der Empfänger bezieht 130/min: überbucht.
  const post = async (path: string, data: object) => {
    const response = await page.request.post(path, { data });
    expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
    return (await response.json()) as { id: number };
  };
  const from = await post("/api/werke", {
    name: `Hub-Hütte ${suffix}`,
    status: "in_betrieb",
  });
  const to = await post("/api/werke", {
    name: `Hub-Zieherei ${suffix}`,
    status: "in_betrieb",
  });
  await post(`/api/werke/${from.id}/positionen`, {
    kind: "output",
    product: "Desc_CopperIngot_C",
    rate: 100,
  });
  await post(`/api/werke/${to.id}/lieferungen`, {
    fromWerkId: from.id,
    product: "Desc_CopperIngot_C",
    rate: 130,
  });

  await page.goto("/");
  const widget = page.locator('[data-hub-widget="werke"]');
  await expect(widget).toBeVisible();

  const capacity = await (
    await page.request.get("/api/werke/kapazitaet?includePlanned=false")
  ).json();
  const list = await (
    await page.request.get("/api/werke?status=in_betrieb")
  ).json();
  const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

  // Kachel-Kennzahl und Werkeliste stimmen überein.
  await expect(page.locator('a[data-hub-tile="werke"]')).toContainText(
    `${list.length} in Betrieb`,
  );

  // Strombilanz wie in der Kapazitätsansicht.
  const { generatedMw, consumedMw, freeMw } = capacity.power;
  await expect(
    widget.locator('[data-werke-hub-power="generated"]'),
  ).toContainText(`${number.format(generatedMw)} MW`);
  await expect(
    widget.locator('[data-werke-hub-power="consumed"]'),
  ).toContainText(`${number.format(consumedMw)} MW`);
  await expect(widget.locator('[data-werke-hub-power="free"]')).toContainText(
    `${number.format(freeMw)} MW`,
  );

  // Probleme: alle nicht-„ok“-Produkte, überbuchte zuerst, Warnstatus sichtbar.
  const problems = capacity.products.filter(
    (entry: { status: string }) => entry.status !== "ok",
  );
  const rows = widget.locator("[data-werke-hub-problems] li");
  await expect(rows).toHaveCount(problems.length);
  const copper = widget.locator('li[data-status="ueberbucht"]', {
    hasText: "Kupferbarren",
  });
  await expect(copper).toBeVisible();
  await expect(copper).toContainText("Überbucht");

  // Größte freie Kapazitäten: höchstens drei, absteigend.
  const free = capacity.products
    .filter((entry: { free: number }) => entry.free > 0)
    .sort((a: { free: number }, b: { free: number }) => b.free - a.free)
    .slice(0, 3);
  await expect(widget.locator("[data-werke-hub-free] li")).toHaveCount(
    free.length,
  );

  // Link zur Kapazitätsansicht.
  await widget.getByRole("link", { name: "Zur Kapazitätsansicht" }).click();
  await expect(page).toHaveURL(/\/werke\?ansicht=kapazitaet$/);
  await expect(page.getByRole("group", { name: "Strombilanz" })).toBeVisible();
});
