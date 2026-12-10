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

async function openCreateMenu(page: Page) {
  const trigger = page.getByRole("banner").getByRole("button", {
    name: "+ Neu",
    exact: true,
  });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test("+ Neu: vier Einträge in fester Reihenfolge, per Tastatur bedienbar", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const menu = await openCreateMenu(page);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Neue Norm",
    "Neuer Plan",
    "Neues Werk",
    "Neuer Beitrag",
  ]);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // Tastatur: Menü mit Enter öffnen, mit Pfeil nach unten zum zweiten Eintrag.
  await page.getByRole("banner").getByRole("button", { name: "+ Neu" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  const items = page.getByRole("menuitem");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/planer$/);
});

test("+ Neu → Neue Norm öffnet den Generator", async ({ page, isMobile }) => {
  await loginAsGrill(page, isMobile);
  const menu = await openCreateMenu(page);
  await menu.getByRole("menuitem", { name: "Neue Norm" }).click();
  await expect(
    page.getByRole("heading", { name: "Neue Norm", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/neu$/);
});

test("+ Neu → Neuer Plan zeigt den leeren Rechner", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const menu = await openCreateMenu(page);
  await menu.getByRole("menuitem", { name: "Neuer Plan" }).click();
  await expect(page).toHaveURL(/\/planer$/);
  await expect(page.getByRole("tab", { name: "Rechner" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel("Ziel 1", { exact: true })).toBeVisible();
});

test("+ Neu → Neues Werk öffnet den Anlege-Dialog", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const menu = await openCreateMenu(page);
  await menu.getByRole("menuitem", { name: "Neues Werk" }).click();
  await expect(
    page.getByRole("dialog", { name: "Werk eintragen" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/werke$/);
});

test("+ Neu → Neuer Beitrag fokussiert das Eingabefeld", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);
  const menu = await openCreateMenu(page);
  await menu.getByRole("menuitem", { name: "Neuer Beitrag" }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(
    page.getByRole("textbox", { name: "Neuer Beitrag" }),
  ).toBeFocused();
});
