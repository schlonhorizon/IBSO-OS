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

const greetingPattern = /^Guten (Morgen|Tag|Abend), Grill$/;
const heroHeading = "Das Normsystem für echte Macher!";
const normtafelHeading = "Normtafel";

test("Hub: Begrüßung, Datumszeile und App-Kacheln auf /, Klick führt zur App", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: greetingPattern }),
  ).toBeVisible();
  await expect(
    page.getByText(/^Lagebericht vom \d{1,2}\. \S+ \d{4}$/),
  ).toBeVisible();
  // Keine Mainframe-Zeile im Hub; die Kopfleiste zeigt sie weiter.
  await expect(page.locator('[data-slot="mainframe-line"]')).toHaveCount(0);
  await expect(
    page
      .getByRole("banner")
      .getByText(/MAINFRAME IBSO-01/)
      .first(),
  ).toBeVisible();
  // Der Hub gehört zu „/“: Video-Kopf des Normen-Moduls ganz oben, nicht die Normtafel.
  await expect(page.getByRole("heading", { name: heroHeading })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: normtafelHeading, exact: true }),
  ).toHaveCount(0);

  const tiles = page.locator("a[data-hub-tile]");
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.count()).toBeGreaterThanOrEqual(6);
  for (const id of [
    "normen",
    "feed",
    "team",
    "coins",
    "planer",
    "spielstand",
    "werke",
  ]) {
    await expect(page.locator(`a[data-hub-tile="${id}"]`)).toBeVisible();
  }
  // Feed hat keinen Navigationseintrag, aber eine Kachel (hub.tile) mit Kennzahl.
  const feedTile = page.locator('a[data-hub-tile="feed"]');
  await expect(feedTile).toHaveAttribute("href", "/feed");
  await expect(feedTile).toContainText(/Keine neuen Beiträge|ungelesen/);
  // Die Hauptnavigation bleibt ohne Feed-Eintrag, Tafeln bekommen keine Kachel.
  await expect(page.locator('a[data-hub-tile="tafeln"]')).toHaveCount(0);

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
    // Nach dem Umbruch kurz warten lassen, bis das Layout (Video-Kopf, Laufband) steht.
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  }

  await page.locator('a[data-hub-tile="normen"]').click();
  await expect(page).toHaveURL(/\/normen$/);
  await expect(
    page.getByRole("heading", { name: normtafelHeading, exact: true }),
  ).toBeVisible();
});

test("Hub: Anlege-Zeile über den Kacheln, gleiche Einträge wie „+ Neu“, gleich hohe Kacheln", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  const row = page.locator("[data-hub-create]");
  await expect(row.getByRole("heading", { name: "Neu anlegen" })).toBeVisible();
  const links = row.getByRole("link");
  const labels = await links.allTextContents();
  expect(labels.length).toBeGreaterThan(0);
  for (const label of labels) {
    expect(label).toMatch(/^\+ \S/);
  }

  // Dieselben Einträge in derselben Reihenfolge wie im Menü „+ Neu“.
  await page
    .getByRole("banner")
    .getByRole("button", { name: "+ Neu", exact: true })
    .click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText(
    labels.map((label) => label.slice(2).trim()),
  );
  await page.keyboard.press("Escape");

  // Radix gibt den Fokus in einem eigenen Timer an „+ Neu“ zurück. Erst
  // abwarten, sonst überschreibt dieser Timer den Fokus, den der Test gleich
  // selbst setzt (Issue #186).
  await expect(menu).toBeHidden();
  await expect(
    page
      .getByRole("banner")
      .getByRole("button", { name: "+ Neu", exact: true }),
  ).toBeFocused();

  // Sichtbarer Fokus und echte Ziele.
  await links.first().focus();
  await expect(links.first()).toBeFocused();
  await expect(links.first()).toHaveAttribute("href", /^\//);

  // Flache Zeile (h-11) und bündig über der ersten Kachelspalte.
  const tiles = page.locator("a[data-hub-tile]");
  const firstLink = await links.first().boundingBox();
  const firstTile = await tiles.first().boundingBox();
  expect(firstLink && firstTile).toBeTruthy();
  if (firstLink && firstTile) {
    expect(firstLink.height).toBeLessThanOrEqual(48);
    expect(Math.abs(firstLink.x - firstTile.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(firstLink.width - firstTile.width)).toBeLessThanOrEqual(1);
    expect(firstLink.y + firstLink.height).toBeLessThanOrEqual(firstTile.y);
  }

  // Alle Kacheln gleich hoch, Titel ohne Umbruch.
  for (const width of [1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const heights = await tiles.evaluateAll((nodes) =>
      nodes.map((node) => Math.round(node.getBoundingClientRect().height)),
    );
    expect(new Set(heights).size).toBe(1);
    const broken = await tiles.evaluateAll(
      (nodes) =>
        nodes.filter((node) => {
          const title = node.querySelector<HTMLElement>("[class*='font-wide']");
          return !title || title.scrollWidth > title.clientWidth;
        }).length,
    );
    expect(broken).toBe(0);
  }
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
    page.getByRole("heading", { name: normtafelHeading, exact: true }),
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
      page.getByRole("heading", { name: normtafelHeading, exact: true }),
    ).toBeVisible();
    await nav.getByRole("link", { name: "Übersicht" }).click();
  } else {
    await page.getByRole("link", { name: /IBSO/ }).first().click();
  }
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: greetingPattern }),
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
    page.getByRole("heading", { name: normtafelHeading, exact: true }),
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

test("Hub: Funkverkehr steht ab lg neben den Apps, darunter untereinander, ohne seitliches Scrollen", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  const apps = page.locator("#hub-apps");
  const side = page.locator("[data-hub-side]");
  await expect(side.locator('[data-hub-widget="feed"]')).toBeVisible();
  const appsBox = await apps.boundingBox();
  const sideBox = await side.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  if (width >= 1024) {
    // Nebeneinander: Funkverkehr rechts, schmale Spalte (22 bis 26 rem).
    expect(
      (sideBox?.x ?? 0) >= (appsBox?.x ?? 0) + (appsBox?.width ?? 0) - 1,
    ).toBe(true);
    expect(sideBox?.width ?? 0).toBeGreaterThanOrEqual(22 * 16 - 1);
    expect(sideBox?.width ?? 0).toBeLessThanOrEqual(26 * 16 + 1);
  } else {
    // Untereinander: erst Apps, dann Funkverkehr.
    expect(
      (sideBox?.y ?? 0) >= (appsBox?.y ?? 0) + (appsBox?.height ?? 0) - 1,
    ).toBe(true);
  }
  const widget = page.locator('[data-hub-widget="feed"]');
  expect(
    await widget.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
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

test("Hub: Video-Kopf oben mit neuen Texten, Knöpfe führen zu Generator und Hauptgruppen-Dialog", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");

  const hero = page.locator("[data-normen-hero]");
  await expect(hero).toBeVisible();
  await expect(hero.getByText("IBSO-Hauptquartier")).toBeVisible();
  await expect(
    hero.getByRole("heading", { name: "Das Normsystem für echte Macher!" }),
  ).toBeVisible();
  await expect(hero).toContainText(
    "Jetzt neu: IBSO-OS! Alle Normen plus Fabrikplaner, Werksregister, Social Media, Shop, Statistiken und mehr in einem System!",
  );
  // Der Kopf liegt über der Begrüßung.
  const heroBox = await hero.boundingBox();
  const reportBox = await page
    .getByRole("heading", { name: greetingPattern })
    .boundingBox();
  expect((heroBox?.y ?? 1) + (heroBox?.height ?? 0)).toBeLessThanOrEqual(
    (reportBox?.y ?? 0) + 1,
  );

  await hero.getByRole("link", { name: "+ Neue Norm" }).click();
  await expect(page).toHaveURL(/\/neu$/);

  await page.goto("/");
  await page
    .locator("[data-normen-hero]")
    .getByRole("link", { name: "+ Neue Hauptgruppe" })
    .click();
  await expect(page).toHaveURL(/\/normen$/);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("Normtafel: kein Video-Kopf, aber beide Knöpfe in der Kopfzeile", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/normen");
  await expect(
    page.getByRole("heading", { name: normtafelHeading, exact: true }),
  ).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.locator("[data-normen-hero]")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "+ Neue Norm", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "+ Neue Hauptgruppe" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("Hub: Normen-Widget zeigt die neuesten Normen und die Norm des Tages passend zur API", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const response = await page.request.get("/api/normen/norms");
  expect(response.ok()).toBe(true);
  const norms = (await response.json()) as Array<{
    id: number;
    ibsoId: string;
    createdAt: string;
  }>;
  await page.goto("/");

  const widget = page.locator('[data-hub-widget="normen"]');
  await expect(widget).toBeVisible();
  await expect(page.locator('a[data-hub-tile="normen"]')).toContainText(
    `${norms.length} ${norms.length === 1 ? "Norm" : "Normen"}`,
  );
  if (norms.length === 0) {
    await expect(widget.getByText("Noch keine Normen angelegt")).toBeVisible();
    return;
  }
  const rows = widget.locator("[data-normen-latest] li");
  await expect(rows).toHaveCount(Math.min(5, norms.length));
  const newest = [...norms].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
  )[0];
  await expect(rows.first()).toContainText(newest?.ibsoId ?? "");
  await expect(widget.locator("[data-normen-of-the-day]")).toBeVisible();
  await widget.getByRole("link", { name: "Zur Normtafel" }).click();
  await expect(page).toHaveURL(/\/normen$/);
});

test("Normtafel: ?hauptgruppe=neu öffnet den Dialog und verschwindet aus der Adresse", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/normen?hauptgruppe=neu");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/normen$/);
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Rechtecke der Elemente in Seitenkoordinaten (unabhängig vom Scrollen). */
async function measureBoxes(page: Page, selector: string): Promise<Box[]> {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.width > 0)
      .map((rect) => ({
        left: rect.left + window.scrollX,
        right: rect.right + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
      })),
  );
}

async function tokenPx(page: Page, name: string): Promise<number> {
  return page.evaluate(
    (token) =>
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(token),
      ),
    name,
  );
}

/** Gruppiert Werte, die höchstens 1 px auseinanderliegen. */
function cluster(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const groups: number[] = [];
  for (const value of sorted) {
    if (groups.length === 0 || value - (groups.at(-1) ?? 0) > 1) {
      groups.push(value);
    }
  }
  return groups;
}

/** Prüft Spaltenkanten sowie waagerechte und senkrechte Lücken eines Rasters. */
function expectGrid(boxes: Box[], gap: number, maxColumns: number) {
  expect(boxes.length).toBeGreaterThan(1);
  const lefts = cluster(boxes.map((box) => box.left));
  const rights = cluster(boxes.map((box) => box.right));
  expect(lefts.length).toBeLessThanOrEqual(maxColumns);
  expect(rights.length).toBeLessThanOrEqual(maxColumns);
  const rows: Box[][] = [];
  for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
    const row = rows.find(
      (entry) => Math.abs((entry[0]?.top ?? 0) - box.top) <= 1,
    );
    if (row) {
      row.push(box);
    } else {
      rows.push([box]);
    }
  }
  for (const row of rows) {
    const sorted = [...row].sort((a, b) => a.left - b.left);
    for (const [index, box] of sorted.entries()) {
      const next = sorted[index + 1];
      if (next) {
        expect(Math.abs(next.left - box.right - gap)).toBeLessThanOrEqual(1);
      }
    }
  }
  for (const [index, row] of rows.entries()) {
    const next = rows[index + 1];
    if (next) {
      const bottom = Math.max(...row.map((box) => box.bottom));
      const top = Math.min(...next.map((box) => box.top));
      expect(Math.abs(top - bottom - gap)).toBeLessThanOrEqual(1);
    }
  }
}

test("Hub: Karten und Kacheln fluchten in Spalten, gleiche Lücken, gleicher Innenabstand, Hover ohne Sprung", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/");
  await expect(page.locator("[data-hub-card]").first()).toBeVisible();
  const space2 = await tokenPx(page, "--space-2");
  const space3 = await tokenPx(page, "--space-3");
  const width = page.viewportSize()?.width ?? 0;

  // Rasterzellen in „Meldungen der Apps“: Spalten (zwei ab md, sonst eine) und Lücken.
  const cells = 'section[aria-labelledby="hub-widgets"] [data-hub-widget]';
  await expect(page.locator(cells)).not.toHaveCount(0);
  const cellBoxes = await measureBoxes(page, cells);
  const columns = width >= 768 ? 2 : 1;
  expectGrid(cellBoxes, space3, columns);
  if (columns === 2) {
    // Mindestens eine Reihe mit zwei Zellen, sonst prüft der Test die Lücke nicht.
    expect(
      cellBoxes.some((box) =>
        cellBoxes.some(
          (other) => other !== box && Math.abs(other.top - box.top) <= 1,
        ),
      ),
    ).toBe(true);
  }
  // Die Karten liegen in den Zellen und decken deren Spalten ab. Zwei Karten in
  // einer Zelle (Spielstand) fluchten mit den Spalten der Karten darüber.
  const cardBoxes = await measureBoxes(
    page,
    'section[aria-labelledby="hub-widgets"] [data-hub-card]',
  );
  const lefts = cluster(cellBoxes.map((box) => box.left));
  const rights = cluster(cellBoxes.map((box) => box.right));
  for (const card of cardBoxes) {
    expect(lefts.some((left) => Math.abs(left - card.left) <= 1)).toBe(true);
    expect(rights.some((right) => Math.abs(right - card.right) <= 1)).toBe(
      true,
    );
  }

  // App-Kacheln und Anlege-Zeile: Lücke aus der Abstandsskala.
  expectGrid(await measureBoxes(page, "a[data-hub-tile]"), space2, 4);
  expectGrid(await measureBoxes(page, "a[data-hub-create-link]"), space2, 4);

  // Innenabstand: Rand der Karte bis Symbol und Titel ist bei allen Karten gleich.
  const paddings = await page.locator("[data-hub-card]").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const title = node.querySelector("h2");
      const row = title?.parentElement?.getBoundingClientRect();
      return {
        // Von der Außenkante: Akzentkarten haben einen dickeren Streifen, ihr
        // Innenabstand gleicht ihn aus, der Inhalt beginnt auf derselben Kante.
        left: (row?.left ?? 0) - rect.left,
        top:
          (row?.top ?? 0) - rect.top - Number.parseFloat(style.borderTopWidth),
      };
    }),
  );
  expect(paddings.length).toBeGreaterThanOrEqual(4);
  for (const padding of paddings) {
    expect(
      Math.abs(padding.left - (paddings[0]?.left ?? 0)),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(padding.top - (paddings[0]?.top ?? 0))).toBeLessThanOrEqual(
      1,
    );
  }

  // Hover: nichts springt.
  const before = await measureBoxes(page, "[data-hub-card], a[data-hub-tile]");
  await page.locator("[data-hub-card]").first().hover();
  await page.locator("a[data-hub-tile]").first().hover();
  const after = await measureBoxes(page, "[data-hub-card], a[data-hub-tile]");
  expect(after).toEqual(before);
});
