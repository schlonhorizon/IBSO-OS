import { expect, type Locator, test } from "@playwright/test";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

async function contrast(locator: Locator) {
  const ratio = await locator.evaluate((element) => {
    const luminance = (color: string) => {
      const channels = [...color.matchAll(/[\d.]+/g)]
        .slice(0, 3)
        .map(([channel]) => Number(channel) / 255);
      const [r, g, b] = channels.map((value) =>
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      );
      return r * 0.2126 + g * 0.7152 + b * 0.0722;
    };
    const foreground = luminance(getComputedStyle(element).color);
    let background = getComputedStyle(element).backgroundColor;
    for (
      let parent = element.parentElement;
      background === "rgba(0, 0, 0, 0)" && parent;
      parent = parent.parentElement
    ) {
      background = getComputedStyle(parent).backgroundColor;
    }
    const back = luminance(background);
    return (
      (Math.max(foreground, back) + 0.05) / (Math.min(foreground, back) + 0.05)
    );
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
}

test("Fabrikplaner wendet Freischaltungen an und öffnet gespeicherte Berechnungen mit demselben Stand", async ({
  page,
  isMobile,
}) => {
  const slug = "grill";
  const pin = process.env.IBSO_E2E_START_PIN ?? "";
  const login = await page.request.post("/api/auth/login", {
    data: { slug, pin },
  });
  expect(login.status()).toBe(200);
  const progressUrl = "/api/planer/progress";
  const alternate = {
    category: "alternate",
    gameId: "Recipe_Alternate_Screw_C",
  };
  for (const gameId of [
    "Schematic_Tutorial1_5_C",
    "Schematic_Tutorial2_C",
    "Schematic_Tutorial4_C",
  ]) {
    expect(
      (
        await page.request.put(progressUrl, {
          data: { category: "hub", gameId, enabled: true },
        })
      ).ok(),
    ).toBe(true);
  }
  expect(
    (
      await page.request.put(progressUrl, {
        data: { ...alternate, enabled: false },
      })
    ).ok(),
  ).toBe(true);
  const theme = isMobile ? "light" : "dark";
  await page.addInitScript((mode) => {
    window.sessionStorage.setItem("ibso.booted", "1");
    window.localStorage.setItem("ibso.theme", mode);
  }, theme);
  await page.setViewportSize({
    width: isMobile ? 320 : 1920,
    height: isMobile ? 760 : 1080,
  });
  await page.goto("/planer");
  await expect(
    page.getByRole("heading", { name: "Fabrikplaner" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  const noOverflow = () =>
    expect(
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).resolves.toBe(true);
  await noOverflow();

  await page.getByRole("tab", { name: "Rechner" }).click();
  await page.getByRole("button", { name: "Rezeptwahl", exact: true }).click();
  async function pickScrews(label: string) {
    await page.getByLabel(label, { exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
    await picker.getByLabel("Gegenstände suchen").fill("Schrauben");
    await picker
      .getByRole("button", { name: "Schrauben", exact: true })
      .click();
  }

  await pickScrews("Produkt oder Zwischenprodukt");
  const recipes = page.getByRole("combobox", { name: "Rezept", exact: true });
  await recipes.click();
  await expect(page.getByRole("option", { name: /Gussschrauben/ })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Fortschritt" }).click();
  await page.getByLabel("Freischaltungen suchen").fill("Gussschrauben");
  const progressToggle = page.getByRole("button", { name: /Gussschrauben/ });
  await expect(progressToggle).toHaveAttribute("aria-pressed", "false");
  await progressToggle.click();
  await expect(progressToggle).toHaveAttribute("aria-pressed", "true");
  await contrast(progressToggle);
  await noOverflow();

  await page.getByRole("tab", { name: "Rechner" }).click();
  await recipes.click();
  await page.getByRole("option", { name: /Gussschrauben/ }).click();
  await pickScrews("Ziel 1");
  await page.getByLabel("Menge pro Minute").fill("50");
  const calculate = page.getByRole("button", {
    name: "Berechnen",
    exact: true,
  });
  await contrast(calculate);
  if (isMobile) {
    await expect(calculate).toHaveCSS("transition-duration", "0s");
  }
  await calculate.click();
  await expect(
    page.getByRole("heading", { name: /Gussschrauben/ }),
  ).toBeVisible();
  const result = page
    .getByRole("heading", { name: "Berechnung", exact: true })
    .locator("../..");
  await expect(result.getByText("Vollständig", { exact: true })).toBeVisible();
  const resultText = await result.textContent();
  await noOverflow();

  const name = isMobile ? "Planerprüfung Handy" : "Planerprüfung Desktop";
  await page.getByRole("button", { name: "Plan speichern" }).click();
  const save = page.getByRole("dialog", { name: "Plan speichern" });
  await save.getByLabel("Planname").fill(name);
  await save.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Pläne" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  expect(
    (
      await page.request.put(progressUrl, {
        data: { ...alternate, enabled: false },
      })
    ).ok(),
  ).toBe(true);
  const saved = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await saved.getByRole("button", { name: "Öffnen" }).click();
  await expect(
    page.getByText("Rechnet mit dem Fortschritt beim Speichern."),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Gussschrauben/ }),
  ).toBeVisible();
  await expect(result).toHaveText(resultText ?? "");
  await noOverflow();

  await page.getByRole("tab", { name: "Pläne" }).click();
  await saved.getByRole("button", { name: "Duplizieren" }).click();
  await page
    .getByRole("dialog", { name: "Duplizieren" })
    .getByRole("button", { name: "Speichern", exact: true })
    .click();
  const copy = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: `${name} (Kopie)`, exact: true }),
  });
  await expect(copy).toBeVisible();
  await copy.getByRole("button", { name: "Löschen", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Plan löschen?" })
    .getByRole("button", { name: "Plan löschen" })
    .click();
  await expect(copy).toHaveCount(0);
});
