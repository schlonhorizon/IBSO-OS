import { expect, type Locator, type Page, test } from "@playwright/test";

const startPin = process.env.IBSO_E2E_START_PIN ?? "";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

// Kleinste gültige PNG-Datei (1 × 1 Pixel).
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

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

test("Werksregister: Werk mit Titelbild anlegen, in Kacheln und Tabelle ansehen, archivieren", async ({
  page,
  isMobile,
}) => {
  const name = `Eisenwerk ${isMobile ? "Handy" : "Desktop"}`;
  await loginAsGrill(page, isMobile);
  await page.goto("/werke");
  await expect(
    page.getByRole("heading", { name: "Werksregister", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Werk eintragen" }).click();
  const dialog = page.getByRole("dialog", { name: "Werk eintragen" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Beschreibung").fill("Fertigt Eisenplatten.");
  await dialog.getByLabel("Titelbild").setInputFiles({
    name: "werk.png",
    mimeType: "image/png",
    buffer: png,
  });
  await dialog.getByRole("button", { name: "Speichern" }).click();

  // Nach dem Speichern öffnet sich die Detailseite.
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/werke\/\d+$/);
  await expect(page.getByText("Fertigt Eisenplatten.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rezept" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Lieferungen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: `Titelbild von ${name}` }),
  ).toHaveCount(1);

  // Kacheln und Tabelle zeigen dasselbe Werk, die Suche greift.
  await page.goto(`/werke?q=${encodeURIComponent(name)}`);
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Tabelle" }).click();
  const table = page.getByRole("table", { name: "Werke als Tabelle" });
  await expect(table.getByRole("link", { name })).toBeVisible();

  // Archivieren blendet das Werk aus, der Filter holt es zurück.
  await table.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Archivieren" }).click();
  await expect(
    page.getByRole("button", { name: "Wiederherstellen" }),
  ).toBeVisible();
  await page.goto(`/werke?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("Keine Treffer")).toBeVisible();
});

async function createWerk(page: Page, name: string) {
  await page.goto("/werke");
  await page.getByRole("button", { name: "Werk eintragen" }).click();
  const dialog = page.getByRole("dialog", { name: "Werk eintragen" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/werke\/\d+$/);
}

async function pickProduct(dialog: Locator, page: Page, product: string) {
  await dialog.getByRole("button", { name: /Produkt/ }).click();
  const picker = page.getByRole("dialog", { name: "Produkt wählen" });
  await picker
    .getByRole("searchbox", { name: "Produkte suchen" })
    .fill(product);
  await picker.getByRole("button", { name: product, exact: true }).click();
}

test("Werksregister: Rezept pflegen, Lieferung mit Warnung anlegen, Verteilung ansehen", async ({
  page,
  isMobile,
}) => {
  const suffix = isMobile ? "Handy" : "Desktop";
  const lieferant = `Betonwerk ${suffix}`;
  const empfaenger = `Stahlwerk ${suffix}`;
  await loginAsGrill(page, isMobile);

  // Lieferant: Rohstoff anlegen, ändern, entfernen; Ausgang mit Reserve; Strom.
  await createWerk(page, lieferant);
  await page.getByRole("button", { name: "Rohstoff hinzufügen" }).click();
  let dialog = page.getByRole("dialog", {
    name: "Rohstoff-Eingang hinzufügen",
  });
  await pickProduct(dialog, page, "Kalkstein");
  await dialog.getByLabel(/Menge pro Minute/).fill("120");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("120 Stück/min")).toBeVisible();

  await page.getByRole("button", { name: "Kalkstein ändern" }).click();
  dialog = page.getByRole("dialog", { name: "Rohstoff-Eingang ändern" });
  await dialog.getByLabel(/Menge pro Minute/).fill("90");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("90 Stück/min")).toBeVisible();
  await page.getByRole("button", { name: "Kalkstein entfernen" }).click();
  await expect(
    page.getByText("Keine Rohstoff-Eingänge eingetragen."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Ausgang hinzufügen" }).click();
  dialog = page.getByRole("dialog", { name: "Ausgang hinzufügen" });
  await pickProduct(dialog, page, "Beton");
  await dialog.getByLabel(/Menge pro Minute/).fill("480");
  await dialog.getByLabel(/Reserve pro Minute/).fill("200");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("480 Stück/min").first()).toBeVisible();
  await expect(
    page.getByText("Reserve 200 Stück/min", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Strom ändern" }).click();
  dialog = page.getByRole("dialog", { name: "Strom ändern" });
  await dialog.getByLabel("Verbrauch (MW)").fill("12");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("12 MW")).toBeVisible();

  // Empfänger: Lieferung greift in die Reserve, dann überbucht.
  await createWerk(page, empfaenger);
  await page.getByRole("button", { name: "Lieferung anlegen" }).click();
  dialog = page.getByRole("dialog", { name: "Lieferung anlegen" });
  await dialog.getByRole("combobox", { name: /Lieferndes Werk/ }).click();
  await page.getByRole("option", { name: lieferant, exact: true }).click();
  await pickProduct(dialog, page, "Beton");
  await dialog.getByLabel(/Menge pro Minute/).fill("300");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(
    page.getByText("Warnung: Reserve", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("300 Stück/min", { exact: true })).toBeVisible();

  await page
    .getByRole("button", { name: `Beton von ${lieferant} ändern` })
    .click();
  dialog = page.getByRole("dialog", { name: "Lieferung ändern" });
  await dialog.getByLabel(/Menge pro Minute/).fill("600");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(
    page.getByText("Warnung: Überbucht", { exact: true }),
  ).toBeVisible();

  // Der Lieferant zeigt die Verteilung samt Status.
  await page.getByRole("link", { name: lieferant }).first().click();
  const distribution = page.getByRole("region", { name: "Verteilung" });
  await expect(
    distribution.getByRole("link", { name: empfaenger }),
  ).toBeVisible();
  await expect(distribution.getByText("Überbucht")).toBeVisible();
  await expect(distribution.getByText("Rest frei")).toBeVisible();
});

async function apiJson(page: Page, path: string, data: object) {
  const response = await page.request.post(path, { data });
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as { id: number };
}

test("Werksregister: Kapazitätsansicht mit Filter, Suche, Detail und Schalter für geplante Werke", async ({
  page,
  isMobile,
}) => {
  const suffix = isMobile ? "Handy" : "Desktop";
  const lieferant = `Kupferhütte ${suffix}`;
  const empfaenger = `Drahtzieherei ${suffix}`;
  const geplant = `Zukunftswerk ${suffix}`;
  const product = "Desc_CopperIngot_C";
  await loginAsGrill(page, isMobile);

  // Lieferant erzeugt 100/min, der Empfänger bezieht 130/min: überbucht.
  const from = await apiJson(page, "/api/werke", {
    name: lieferant,
    status: "in_betrieb",
  });
  const to = await apiJson(page, "/api/werke", {
    name: empfaenger,
    status: "in_betrieb",
  });
  const plan = await apiJson(page, "/api/werke", {
    name: geplant,
    status: "geplant",
  });
  await apiJson(page, `/api/werke/${from.id}/positionen`, {
    kind: "output",
    product,
    rate: 100,
  });
  await apiJson(page, `/api/werke/${to.id}/lieferungen`, {
    fromWerkId: from.id,
    product,
    rate: 130,
  });
  await apiJson(page, `/api/werke/${plan.id}/lieferungen`, {
    fromWerkId: from.id,
    product,
    rate: 5,
  });

  await page.goto("/werke");
  await page.getByRole("radio", { name: "Kapazität" }).click();
  await expect(page).toHaveURL(/ansicht=kapazitaet/);
  await expect(page.getByRole("group", { name: "Strombilanz" })).toBeVisible();

  const table = page.getByRole("table", { name: "Kapazität je Produkt" });
  const row = table.locator("tr", { hasText: "Kupferbarren" });
  await expect(row).toHaveAttribute("data-status", "ueberbucht");
  await expect(row.getByText("Überbucht")).toBeVisible();

  // Filter und Suche.
  await page.getByRole("radio", { name: "Nur freie" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("radio", { name: "Nur Probleme" }).click();
  await expect(row).toBeVisible();
  await page.getByRole("radio", { name: "Alle" }).click();
  await page.getByLabel("Produkte durchsuchen").fill("kupferbarr");
  await expect(row).toBeVisible();
  await page.getByLabel("Produkte durchsuchen").fill("zzzz");
  await expect(page.getByText("Keine Treffer")).toBeVisible();
  await page.getByLabel("Produkte durchsuchen").fill("kupferbarr");

  // Detail: Erzeuger und Bezieher.
  await row.getByRole("button", { name: /Kupferbarren/ }).click();
  const detail = table.locator("tr", { hasText: "Erzeugt von" });
  await expect(detail.getByRole("link", { name: lieferant })).toBeVisible();
  await expect(detail.getByRole("link", { name: empfaenger })).toBeVisible();
  await expect(detail.getByRole("link", { name: geplant })).toHaveCount(0);

  // Geplante Werke einrechnen: das geplante Werk taucht im geöffneten Detail auf.
  await page.getByRole("button", { name: "Geplante Werke einrechnen" }).click();
  await expect(page).toHaveURL(/geplant=1/);
  await expect(detail.getByRole("link", { name: geplant })).toBeVisible();

  // Kein horizontales Überlaufen der Seite (Handy): nur die Tabelle scrollt.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Werksliste: Archiv-Schalter überlappt nicht mit seinem Zustandstext", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  await page.goto("/werke");
  const toggle = page.getByRole("button", {
    name: "Archivierte Werke anzeigen",
  });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const [label, state] = await Promise.all([
    toggle.locator(":scope > span").first().boundingBox(),
    toggle.locator(":scope > span").last().boundingBox(),
  ]);
  if (!label || !state) throw new Error("Schalter nicht messbar");
  expect(label.x + label.width).toBeLessThanOrEqual(state.x + 1);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/archiv=1/);
});

async function apiSend(
  page: Page,
  method: "put" | "delete",
  path: string,
  data?: object,
) {
  const response = await page.request[method](path, data ? { data } : {});
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
}

test("Werksregister: Rezept-Modus zwischen Einfach und Detailplanung wechseln", async ({
  page,
  isMobile,
}) => {
  const suffix = isMobile ? "Handy" : "Desktop";
  const name = `Planwerk ${suffix}`;
  await loginAsGrill(page, isMobile);
  await createWerk(page, name);
  const id = Number(page.url().split("/").pop());
  const einfach = page.getByRole("radio", { name: "Einfach" });
  const detail = page.getByRole("radio", { name: "Detailplanung" });
  await expect(einfach).toBeChecked();
  await expect(page.getByLabel("Planung", { exact: true })).toHaveCount(0);

  // Einfach → Detailplanung: ohne Planung erscheint der Weg in den Planer.
  await detail.click();
  await expect(detail).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Rohstoff hinzufügen" }),
  ).toHaveCount(0);
  const plannen = page.getByRole("link", { name: "Im Fabrikplaner planen" });
  await expect(plannen).toHaveAttribute("href", `/planer?werk=${id}`);
  await page.reload();
  await expect(detail).toBeChecked();

  // Der Planer übernimmt eine Planung (PUT, wie von #138 genutzt).
  await apiSend(page, "put", `/api/werke/${id}/plan`, {
    planId: 42,
    title: "Betonlinie",
    stages: [
      {
        machine: "Desc_ConstructorMk1_C",
        machineName: "Konstruktor",
        count: 3,
        recipe: "Recipe_Cement_C",
        recipeName: "Beton",
        clockPercent: 150,
      },
    ],
    inputs: [{ product: "Desc_Stone_C", rate: 90 }],
    deliveries: [],
    outputs: [{ product: "Desc_Cement_C", rate: 480 }],
    power: { consumptionMw: 30, generationMw: 0 },
  });
  await page.reload();
  const planung = page.getByRole("region", { name: "Planung" });
  await expect(planung.getByText("Betonlinie")).toBeVisible();
  await expect(planung.getByText("3 × Konstruktor")).toBeVisible();
  await expect(planung.getByText("Takt 150 %")).toBeVisible();
  await expect(
    planung.getByRole("link", { name: "Im Fabrikplaner öffnen" }),
  ).toHaveAttribute("href", `/planer?werk=${id}&plan=42`);
  const rezept = page.getByRole("region", { name: "Rezept" });
  await expect(rezept.getByText("480 Stück/min")).toBeVisible();
  await expect(rezept.getByText("30 MW")).toBeVisible();
  await expect(
    rezept.getByRole("img", { name: "Symbol für Beton" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Beton ändern" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Strom ändern" })).toHaveCount(
    0,
  );

  // Detailplanung → Einfach: Rückfrage, Abbrechen lässt alles stehen.
  await einfach.click();
  const confirm = page.getByRole("dialog", {
    name: "Verknüpfung mit der Planung lösen?",
  });
  await confirm.getByRole("button", { name: "Abbrechen" }).click();
  await expect(detail).toBeChecked();
  await expect(planung).toBeVisible();

  // Bestätigen: Verknüpfung weg, Positionen bleiben und sind bearbeitbar.
  await einfach.click();
  await confirm.getByRole("button", { name: "Verknüpfung lösen" }).click();
  await expect(einfach).toBeChecked();
  await expect(planung).toHaveCount(0);
  await expect(rezept.getByText("480 Stück/min")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Beton ändern" }),
  ).toBeVisible();

  // Produktauswahl: Suche und Auswahl per Tastatur, Bild im Auslöser.
  await page.getByRole("button", { name: "Rohstoff hinzufügen" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Rohstoff-Eingang hinzufügen",
  });
  await dialog.getByRole("button", { name: /Produkt/ }).click();
  const picker = page.getByRole("dialog", { name: "Produkt wählen" });
  const search = picker.getByRole("searchbox", { name: "Produkte suchen" });
  await search.fill("kalkst");
  await expect(picker.getByRole("button", { name: "Kalkstein" })).toBeVisible();
  await expect(
    picker.getByRole("img", { name: "Symbol für Kalkstein" }),
  ).toBeVisible();
  await search.press("Enter");
  await expect(
    dialog.getByRole("button", { name: /Produkt/ }).getByRole("img"),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Produkt/ })).toContainText(
    "Kalkstein",
  );
});
