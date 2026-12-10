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
