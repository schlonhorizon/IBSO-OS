import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Locator, test } from "@playwright/test";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

async function contrast(locator: Locator) {
  const ratio = await locator.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations()
        .map((animation) => animation.finished.catch(() => {})),
    );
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

test("Gegenstandsauswahl scrollt durch den gesamten Katalog und findet späte Einträge", async ({
  page,
  isMobile,
}) => {
  const { items } = JSON.parse(
    readFileSync(
      resolve(__dirname, "../packages/shared/src/gamedata/data.json"),
      "utf8",
    ),
  ) as { items: Record<string, { nameDe: string }> };
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({
    width: isMobile ? 320 : 1920,
    height: isMobile ? 760 : 1080,
  });
  await page.route("**/planer/Desc_LiquidOil_C.webp", (route) => route.abort());
  await page.goto("/planer");
  await page.getByRole("tab", { name: "Rechner" }).click();
  const target = page.getByLabel("Ziel 1", { exact: true });
  await target.click();

  const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
  const search = picker.getByRole("searchbox", { name: "Gegenstände suchen" });
  const rows = picker.getByRole("listitem");
  await expect(search).toBeFocused();
  await expect(rows).toHaveCount(Object.keys(items).length);
  expect((await rows.allTextContents()).sort()).toEqual(
    Object.values(items)
      .map(({ nameDe }) => nameDe)
      .sort(),
  );
  const scroller = picker
    .getByRole("region", { name: "Rohstoffe und Fundstücke" })
    .locator("..");
  const box = await scroller.boundingBox();
  if (!box) throw new Error("Die Gegenstandsliste ist nicht sichtbar.");
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.8;
  if (isMobile) {
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (const offset of [0.2, 0.4, 0.6]) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - box.height * offset }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await client.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 800);
  }
  await expect
    .poll(() => scroller.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(0);
  const last = rows.last().getByRole("button");
  if (isMobile) {
    await last.scrollIntoViewIfNeeded();
  } else {
    await search.press("ArrowDown");
    await expect(rows.first().getByRole("button")).toBeFocused();
    await page.keyboard.press("End");
    await expect(last).toBeFocused();
  }
  await expect(last).toBeInViewport();
  await expect(search).toBeInViewport();
  await contrast(last);

  await search.fill("kein passender spielgegenstand");
  await expect(picker.getByRole("status")).toHaveText(
    "Keine passenden Gegenstände.",
  );
  await search.fill("rohol");
  await expect(rows).toHaveCount(1);
  await expect(
    rows.getByRole("img", { name: "Kein Bild für Rohöl verfügbar" }),
  ).toBeVisible();
  await search.fill("Zeitkristall");
  await expect(rows).toHaveCount(1);
  const crystal = rows.getByRole("button", { name: "Zeitkristall" });
  const icon = crystal.getByRole("img", { name: "Symbol für Zeitkristall" });
  await expect(icon).toHaveAttribute("loading", "lazy");
  await expect
    .poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  if (isMobile) await crystal.tap();
  else {
    await search.press("ArrowDown");
    await expect(crystal).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(picker).toBeHidden();
  await expect(
    target.getByRole("img", { name: "Symbol für Zeitkristall" }),
  ).toBeVisible();
  await expect(target).toBeFocused();
});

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
  const recipes = page.getByRole("combobox", { name: "Rezept", exact: true });
  async function pickScrews(label: string) {
    await page.getByLabel(label, { exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
    await picker.getByLabel("Gegenstände suchen").fill("Schrauben");
    await picker
      .getByRole("button", { name: "Schrauben", exact: true })
      .click();
  }

  const choiceLabel = "Gegenstand mit mehreren Rezepten";
  await expect(
    page.getByText("Der Rechner wählt Rezepte automatisch"),
  ).toBeVisible();
  // Mit nur einem freigeschalteten Rezept gibt es für Schrauben nichts zu wählen.
  const choiceField = page.getByLabel(choiceLabel, { exact: true });
  if (await choiceField.count()) {
    await choiceField.click();
    const choicePicker = page.getByRole("dialog", {
      name: "Gegenstand wählen",
    });
    await choicePicker.getByLabel("Gegenstände suchen").fill("Schrauben");
    await expect(
      choicePicker.getByRole("button", { name: "Schrauben", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
  } else {
    await expect(
      page.getByText("Derzeit gibt es keinen Gegenstand"),
    ).toBeVisible();
  }

  await page.getByRole("tab", { name: "Fortschritt" }).click();
  await page.getByLabel("Freischaltungen suchen").fill("Gussschrauben");
  const progressToggle = page.getByRole("button", { name: /Gussschrauben/ });
  await expect(progressToggle).toHaveAttribute("aria-pressed", "false");
  await progressToggle.click();
  await expect(progressToggle).toHaveAttribute("aria-pressed", "true");
  await contrast(progressToggle);
  await noOverflow();

  await page.getByRole("tab", { name: "Rechner" }).click();
  await pickScrews(choiceLabel);
  await recipes.click();
  await expect(page.getByRole("option", { name: /Gussschrauben/ })).toHaveCount(
    1,
  );
  await page.getByRole("option", { name: /Gussschrauben/ }).click();
  await expect(page.getByText("Nebenprodukte pro Minute")).toHaveCount(0);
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
  const result = page
    .getByRole("heading", { name: "Berechnung", exact: true })
    .locator("../..");
  await expect(
    result.getByText("Unvollständig", { exact: true }),
  ).toBeVisible();
  await expect(
    result.getByRole("heading", { name: "Fehlt noch" }),
  ).toBeVisible();
  const addIron = result.getByRole("button", {
    name: "Quelle für Eisenerz hinzufügen",
  });
  await contrast(addIron);
  await addIron.click();
  const sources = page.getByRole("region", { name: "Quellen" });
  await expect(sources.getByLabel("Rohstoff für Quelle 1")).toHaveText(
    /Eisenerz/,
  );
  await expect(sources.getByLabel("Anzahl Quellen")).toHaveValue("1");
  await calculate.click();
  await expect(
    result.getByRole("heading", { name: "Fehlt noch" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: /Gussschrauben/ }),
  ).toBeVisible();
  await expect(result.getByText("Vollständig", { exact: true })).toBeVisible();
  const resultText = await result.textContent();
  await noOverflow();

  await expect(
    result
      .getByRole("heading", { name: "Ausstoß", exact: true })
      .locator("..")
      .getByRole("img", { name: "Symbol für Schrauben" }),
  ).toBeVisible();
  await expect(
    result
      .getByRole("heading", { name: "Rohstoffe", exact: true })
      .locator("..")
      .getByRole("img", { name: "Symbol für Eisenerz" }),
  ).toBeVisible();
  const chain = page
    .getByRole("heading", { name: "Produktionskette" })
    .locator("..");
  const machine = chain.getByRole("img", { name: "Symbol für Konstruktor" });
  await machine.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      machine.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);

  const comparison = page.getByRole("button", {
    name: "Freischaltungen vergleichen",
  });
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await comparison.click();
  await expect(comparison).toHaveAttribute("aria-expanded", "true");
  const suggestions = comparison.locator("..").getByRole("status");
  await expect(suggestions).toBeVisible();
  const suggestionText = (await suggestions.textContent()) ?? "";
  expect(suggestionText.trim()).not.toBe("");
  await comparison.click();
  await expect(comparison).toHaveAttribute("aria-expanded", "false");
  await expect(suggestions).toBeHidden();
  await comparison.click();
  await expect(suggestions).toBeVisible();
  await expect(suggestions).toHaveText(suggestionText);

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

test("Vorhandener Beton bleibt in beiden Berechnungsarten ohne Betonherstellung nutzbar", async ({
  page,
  isMobile,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  for (const gameId of [
    "Schematic_Tutorial1_5_C",
    "Schematic_Tutorial2_C",
    "Schematic_Tutorial3_C",
    "Schematic_Tutorial4_C",
    "Schematic_2-1_C",
    "Schematic_3-4_C",
    "Schematic_4-1_C",
  ]) {
    expect(
      (
        await page.request.put("/api/planer/progress", {
          data: { category: "hub", gameId, enabled: true },
        })
      ).ok(),
    ).toBe(true);
  }
  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1920, height: 900 });
  await page.goto("/planer");
  await page.getByRole("tab", { name: "Rechner" }).click();

  async function pick(label: string, item: string) {
    await page.getByLabel(label, { exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
    await picker.getByLabel("Gegenstände suchen").fill(item);
    await picker.getByRole("button", { name: item, exact: true }).click();
  }

  await pick("Ziel 1", "Stahlbetonträger");
  await page.getByLabel("Menge pro Minute", { exact: true }).fill("30");
  const inputs = page.getByRole("region", { name: "Vorhandene Inputs" });
  await inputs.getByRole("button", { name: "Input hinzufügen" }).click();
  await pick("Input 1", "Beton");
  await inputs.getByLabel("Menge pro Minute").fill("200");

  const sources = page.getByRole("region", { name: "Quellen" });
  const addSource = sources.getByRole("button", { name: "Quelle hinzufügen" });
  await addSource.click();
  await addSource.click();
  await addSource.click();
  await sources.getByRole("button", { name: "Quelle 2 entfernen" }).click();
  await pick("Rohstoff für Quelle 1", "Eisenerz");
  await pick("Rohstoff für Quelle 2", "Kohle");
  for (const count of await sources.getByLabel("Anzahl Quellen").all())
    await count.fill("7");

  const calculate = page.getByRole("button", {
    name: "Berechnen",
    exact: true,
  });
  await calculate.click();
  const result = page
    .getByRole("heading", { name: "Berechnung", exact: true })
    .locator("../..");
  const chain = page
    .getByRole("heading", { name: "Produktionskette" })
    .locator("..");
  await expect(result.getByText("Vollständig", { exact: true })).toBeVisible();
  await expect(
    result.getByText(/Beton · 180 Stk\.\/min → Stahlbetonträger/),
  ).toBeVisible();
  await expect(
    result
      .getByRole("heading", { name: "Maximaler Ausstoß", exact: true })
      .locator("..")
      .getByText("33,333 Stk./min", { exact: true }),
  ).toBeVisible();
  await chain.getByRole("tab", { name: "Liste", exact: true }).click();
  for (const resource of ["Eisenerz", "Kohle"]) {
    await expect(
      chain
        .getByRole("heading", {
          name: new RegExp(`^Quelle \\d · ${resource}$`),
        })
        .locator("../../..")
        .getByText("420 Stk./min", { exact: true }),
    ).toBeVisible();
  }
  await expect(
    chain.getByRole("heading", { name: "Beton", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("combobox", { name: "Berechnungsart" }).click();
  await page
    .getByRole("option", { name: "Ausstoß aus Inputs berechnen" })
    .click();
  await pick("Zielprodukt", "Stahlbetonträger");
  await expect(inputs.getByLabel("Menge pro Minute")).toHaveValue("200");
  await calculate.click();
  await expect(
    result.getByText(/Beton · 200 Stk\.\/min → Stahlbetonträger/),
  ).toBeVisible();
  await expect(
    chain.getByRole("heading", { name: "Beton", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("Ablauf und Liste lassen sich wechseln, Pfeile und Stufendetails bleiben zugänglich", async ({
  page,
  isMobile,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  const alternates = [
    "Recipe_Alternate_Plastic_1_C",
    "Recipe_Alternate_RecycledRubber_C",
  ];
  for (const [category, ids] of [
    [
      "hub",
      [
        "Schematic_Tutorial1_5_C",
        "Schematic_Tutorial2_C",
        "Schematic_Tutorial4_C",
        "Schematic_5-1_C",
      ],
    ],
    ["alternate", alternates],
  ] as const) {
    for (const gameId of ids) {
      expect(
        (
          await page.request.put("/api/planer/progress", {
            data: { category, gameId, enabled: true },
          })
        ).ok(),
      ).toBe(true);
    }
  }
  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
      localStorage.setItem("ibso.tafeln", "off");
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1920, height: 900 });
  await page.goto("/planer");

  async function openPlan(name: string, input: object) {
    const title = `${name} · ${isMobile ? "Handy" : "Desktop"}`;
    const saved = await page.request.post("/api/planer/plans", {
      data: {
        name: title,
        input: {
          version: 2,
          modifiers: { stages: {} },
          recipeChoices: {},
          sources: [],
          existingInputs: [],
          ...input,
        },
      },
    });
    expect(saved.status(), await saved.text()).toBe(201);
    await page.getByRole("tab", { name: "Pläne" }).click();
    const plan = page.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });
    await plan.getByRole("button", { name: "Öffnen" }).click();
  }

  const chain = page
    .getByRole("heading", { name: "Produktionskette" })
    .locator("..");
  const flow = chain.getByRole("tab", { name: "Ablauf", exact: true });
  const list = chain.getByRole("tab", { name: "Liste", exact: true });
  const diagram = chain.getByRole("region", { name: "Ablaufdiagramm" });
  const screenshotDir = process.env.IBSO_PLANER_SCREENSHOTS;
  async function capture(name: string) {
    if (!screenshotDir || isMobile) return;
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await diagram
      .locator("img")
      .evaluateAll(async (images: HTMLImageElement[]) => {
        await Promise.all(
          images.map((image) => {
            image.loading = "eager";
            return image.decode().catch(() => undefined);
          }),
        );
      });
    await diagram.screenshot({
      path: resolve(screenshotDir, `${name}.png`),
      animations: "disabled",
      style: ".planer-flow-scroll { width: max-content; }",
    });
  }

  await openPlan("Schrauben aus Eisenerz", {
    mode: "targets",
    targets: [{ itemId: "Desc_IronScrew_C", perMinute: 60 }],
    sources: [
      {
        itemId: "Desc_OreIron_C",
        extractorId: "Build_MinerMk1_C",
        purity: "normal",
        count: 1,
        clock: 0.25,
      },
    ],
  });
  await expect(flow).toHaveAttribute("aria-selected", "true");
  await expect(
    diagram.getByRole("button", { name: "Schrauben", exact: true }),
  ).toBeVisible();
  const source = diagram.getByRole("button", { name: /Quelle 1 · Eisenerz/ });
  const oreArrow = diagram.getByRole("group", {
    name: /^Eisenerz · 15 Stk\.\/min · von Quelle 1/,
  });
  await expect(
    oreArrow.getByRole("img", { name: "Symbol für Eisenerz" }),
  ).toBeVisible();
  await contrast(oreArrow);
  if (!isMobile) {
    await source.focus();
    await page.keyboard.press("Tab");
    await expect(oreArrow).toBeFocused();
    await capture("schrauben-aus-eisenerz");
  }

  const screws = diagram.getByRole("button", {
    name: "Schrauben",
    exact: true,
  });
  if (isMobile) await screws.tap();
  else {
    await screws.focus();
    await page.keyboard.press("Enter");
  }
  const details = page.getByRole("dialog", { name: "Schrauben", exact: true });
  await expect(details.getByText("Erzeugt", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Maschineneinstellungen" }).click();
  await details.getByLabel("Takt (%)").fill("50");
  await details.getByRole("button", { name: "Neu berechnen" }).click();
  await expect(
    details.getByText("3 × 50 % Takt", { exact: true }),
  ).toBeVisible();
  if (isMobile)
    await details.getByRole("button", { name: "Dialog schließen" }).tap();
  else {
    await page.keyboard.press("Escape");
    await expect(screws).toBeFocused();
  }
  if (isMobile) {
    expect(
      await diagram.evaluate((element) => element.scrollLeft),
    ).toBeGreaterThan(0);
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));

  if (isMobile) await list.tap();
  else await flow.press("ArrowRight");
  await expect(list).toHaveAttribute("aria-selected", "true");
  await expect(diagram).toBeHidden();
  await expect(
    chain.getByRole("heading", { name: "Schrauben", exact: true }),
  ).toBeVisible();
  if (isMobile) await flow.tap();
  else await list.press("ArrowLeft");
  await expect(flow).toHaveAttribute("aria-selected", "true");
  await expect(diagram).toBeVisible();
  await expect(chain.getByRole("tabpanel", { name: "Liste" })).toBeHidden();

  await openPlan("Kunststoff und Gummi im Kreislauf", {
    mode: "inputs",
    targetItemId: "Desc_Plastic_C",
    existingInputs: [{ itemId: "Desc_LiquidFuel_C", perMinute: 90 }],
    recipeChoices: {
      Desc_Plastic_C: alternates[0],
      Desc_Rubber_C: alternates[1],
    },
  });
  const returnArrow = diagram.getByRole("group", {
    name: /^Rückführung · Gummi · 60 Stk\.\/min/,
  });
  await expect(returnArrow).toBeVisible();
  await expect(
    diagram.getByRole("group", {
      name: /^Treibstoff · (30|60) m³\/min · von Vorhandener Vorrat/,
    }),
  ).toHaveCount(2);
  await capture("recycling-mit-rueckfuehrung");
});

function syntheticUpload(
  sessionName: string,
  savedAt: string,
  playDurationSeconds: number,
) {
  return {
    fileName: `${sessionName.replaceAll(" ", "-")}.sav`,
    fileHash: randomBytes(32).toString("hex"),
    snapshot: {
      sessionName,
      playDurationSeconds,
      saveDateTime: savedAt,
      phase: null,
      highestPurchasedTier: 0,
      highestAvailableTier: 0,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    },
    stats: {
      sinkPoints: [],
      sinkLevels: [],
      machines: {},
      machineRecipes: {},
      powerCircuits: 0,
      powerConsumers: 0,
      dynamicPowerProducers: 0,
      generators: {},
      vehicles: {},
      buildings: {},
      unassignedBuildings: {},
      built: {},
      dismantled: {},
      crafted: {},
      pickedUp: {},
      kills: {},
      nutsConsumed: 0,
      lootedDropPods: 0,
      dropPodsWithLootFlag: 0,
      pendingHardDrives: 0,
      destroyedPickups: 0,
      resourceDeposits: 0,
      emptiedDeposits: 0,
      visitedAreas: [],
      discoveredItems: [],
      researchTrees: [],
      players: [],
      leaderboard: [],
    },
  };
}

test("Spielstand-Archiv im Planer ist ein Auswahlfeld mit vorausgewähltem aktiven Stand", async ({
  page,
  isMobile,
}) => {
  const device = isMobile ? "Handy" : "Desktop";
  const older = `RECOA ${device}`;
  const newer = `RECOB ${device}`;
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  // Beide Stände sind neuer als alles andere im Archiv; der spätere wird übernommen.
  const base = Date.UTC(2030, isMobile ? 1 : 0, 1, 20, 47);
  for (const upload of [
    syntheticUpload(older, new Date(base).toISOString(), 45 * 3600),
    syntheticUpload(newer, new Date(base + 3_600_000).toISOString(), 90 * 3600),
  ]) {
    const response = await page.request.post("/api/spielstand/saves", {
      data: upload,
    });
    expect(response.status(), await response.text()).toBeLessThan(300);
  }
  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1920, height: 900 });
  await page.goto("/planer");
  await page.getByRole("tab", { name: "Fortschritt" }).click();

  const archive = page.getByRole("combobox", {
    name: "Gewählter Stand",
    exact: true,
  });
  await expect(archive).toBeVisible();
  // Der aktive Stand ist vorausgewählt und markiert.
  await expect(archive).toHaveText(
    new RegExp(
      `^${newer} \\(aktiv\\) · \\d{2}\\.\\d{2}\\.\\d{4}, \\d{2}:\\d{2} · 90 h 0 min$`,
    ),
  );
  await contrast(archive);

  await archive.click();
  const options = page.getByRole("option");
  await expect(options.filter({ hasText: older })).toHaveText(
    new RegExp(`^${older} · .* · 45 h 0 min$`),
  );
  await expect(options.filter({ hasText: "(aktiv)" })).toHaveCount(1);
  const switched = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      /\/api\/planer\/progress\/save\/\d+$/.test(response.url()),
  );
  await options.filter({ hasText: older }).click();
  expect((await switched).status()).toBe(200);

  await expect(archive).toHaveText(new RegExp(`^${older} \\(aktiv\\) · `));
  await page.reload();
  await page.getByRole("tab", { name: "Fortschritt" }).click();
  await expect(
    page.getByRole("combobox", { name: "Gewählter Stand", exact: true }),
  ).toHaveText(new RegExp(`^${older} \\(aktiv\\) · `));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("Werk als Eingang: Beton aus dem Werk ohne Betonherstellung, Warnung bei Überkapazität", async ({
  page,
  isMobile,
}) => {
  const device = isMobile ? "Handy" : "Desktop";
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  for (const gameId of [
    "Schematic_Tutorial1_5_C",
    "Schematic_Tutorial2_C",
    "Schematic_Tutorial3_C",
    "Schematic_Tutorial4_C",
    "Schematic_2-1_C",
    "Schematic_3-4_C",
    "Schematic_4-1_C",
  ]) {
    expect(
      (
        await page.request.put("/api/planer/progress", {
          data: { category: "hub", gameId, enabled: true },
        })
      ).ok(),
    ).toBe(true);
  }
  const werkName = `Werk Beton ${device}`;
  const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });
  const cementFree = async () => {
    const response = await page.request.get("/api/werke/kapazitaet");
    expect(response.status()).toBe(200);
    const { products } = (await response.json()) as {
      products: { product: string; free: number }[];
    };
    return (
      products.find(({ product }) => product === "Desc_Cement_C")?.free ?? 0
    );
  };
  const created = await page.request.post("/api/werke", {
    data: { name: werkName, status: "in_betrieb" },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: number };
  for (const position of [
    { kind: "input", product: "Desc_Stone_C", rate: 480 },
    { kind: "output", product: "Desc_Cement_C", rate: 160 },
  ]) {
    const added = await page.request.post(`/api/werke/${id}/positionen`, {
      data: position,
    });
    expect(added.status(), await added.text()).toBe(201);
  }

  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1920, height: 900 });
  await page.goto("/planer");
  await page.getByRole("tab", { name: "Rechner" }).click();

  async function pick(label: string, item: string) {
    await page.getByLabel(label, { exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
    await picker.getByLabel("Gegenstände suchen").fill(item);
    await picker.getByRole("button", { name: item, exact: true }).click();
  }

  await pick("Ziel 1", "Stahlbetonträger");
  await page.getByLabel("Menge pro Minute", { exact: true }).fill("15");

  const sources = page.getByRole("region", { name: "Quellen" });
  const addSource = sources.getByRole("button", { name: "Quelle hinzufügen" });
  await addSource.click();
  await addSource.click();
  await pick("Rohstoff für Quelle 1", "Eisenerz");
  await pick("Rohstoff für Quelle 2", "Kohle");
  for (const count of await sources.getByLabel("Anzahl Quellen").all())
    await count.fill("7");

  const werke = page.getByRole("region", { name: "Werk-Eingänge" });
  await werke.getByRole("button", { name: "Werk-Eingang hinzufügen" }).click();
  await werke.getByRole("combobox", { name: "Werk 1", exact: true }).click();
  await page.getByRole("option", { name: werkName, exact: true }).click();

  // Zur Auswahl stehen nur die Ausgänge des Werks, nicht sein Kalkstein-Eingang.
  const product = werke.getByRole("combobox", {
    name: "Produkt von Werk 1",
    exact: true,
  });
  await product.click();
  await expect(page.getByRole("option")).toHaveText(["Beton"]);
  await page.getByRole("option").filter({ hasText: "Beton" }).click();
  // Die freie Kapazität stammt aus GET /api/werke/kapazitaet (alle Werke in
  // Betrieb). Im ersten Lauf sind das 160/min, im zweiten Projekt zählt das
  // Werk des ersten mit, daher wird der Wert vom Endpunkt gelesen.
  const free = await cementFree();
  expect(free).toBeGreaterThanOrEqual(160);
  await expect(
    werke.getByText(
      `Freie Kapazität für Beton: ${number.format(free)} Stk./min`,
    ),
  ).toBeVisible();

  const amount = werke.getByLabel("Menge pro Minute");
  await amount.fill(String(free));
  await expect(werke.getByRole("status")).toHaveCount(0);

  const calculate = page.getByRole("button", {
    name: "Berechnen",
    exact: true,
  });
  await calculate.click();
  const result = page
    .getByRole("heading", { name: "Berechnung", exact: true })
    .locator("../..");
  await expect(result.getByText("Vollständig", { exact: true })).toBeVisible();
  await expect(
    result.getByText(
      new RegExp(`Beton · ${number.format(free)} Stk\\./min aus „${werkName}“`),
    ),
  ).toBeVisible();
  await expect(
    result.getByText(/Beton · 90 Stk\.\/min → Stahlbetonträger/),
  ).toBeVisible();
  const chain = page
    .getByRole("heading", { name: "Produktionskette" })
    .locator("..");
  await chain.getByRole("tab", { name: "Liste", exact: true }).click();
  // Beton wird nicht hergestellt, und es gibt keine Kalkstein-Aufrechnung.
  await expect(
    chain.getByRole("heading", { name: "Beton", exact: true }),
  ).toHaveCount(0);
  await expect(result.getByText("Kalkstein")).toHaveCount(0);

  // 740/min mehr als frei (bei 160/min frei: 900/min) übersteigen die
  // Kapazität: Warnung, Berechnung läuft trotzdem.
  const over = free + 740;
  await amount.fill(String(over));
  const warning = werke.getByRole("status");
  await expect(warning).toContainText(
    `Für Beton ist nur noch ${number.format(free)} Stk./min frei, geplant sind ${number.format(over)} Stk./min aus „${werkName}“.`,
  );
  await expect(warning).toContainText("Du kannst trotzdem planen.");
  await contrast(warning);
  await calculate.click();
  await expect(result.getByText("Vollständig", { exact: true })).toBeVisible();
  await expect(
    result.getByText(
      new RegExp(`Beton · ${number.format(over)} Stk\\./min aus „${werkName}“`),
    ),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  // Der Plan lässt sich mit Werk-Eingang speichern und wieder öffnen.
  const name = `Werk-Eingang ${device}`;
  await page.getByRole("button", { name: "Plan speichern" }).click();
  const save = page.getByRole("dialog", { name: "Plan speichern" });
  await save.getByLabel("Planname").fill(name);
  await save.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Pläne" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const saved = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await saved.getByRole("button", { name: "Öffnen" }).click();
  await expect(
    page
      .getByRole("region", { name: "Werk-Eingänge" })
      .getByRole("combobox", { name: "Werk 1", exact: true }),
  ).toHaveText(werkName);
  await expect(
    result.getByText(
      new RegExp(`Beton · ${number.format(over)} Stk\\./min aus „${werkName}“`),
    ),
  ).toBeVisible();
});

test("Planer und Werk: im Werk planen, ändern, löschen und Pläne an Werke hängen", async ({
  page,
  isMobile,
}) => {
  const device = isMobile ? "Handy" : "Desktop";
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  for (const gameId of [
    "Schematic_Tutorial1_5_C",
    "Schematic_Tutorial2_C",
    "Schematic_Tutorial3_C",
    "Schematic_Tutorial4_C",
    "Schematic_2-1_C",
    "Schematic_3-4_C",
    "Schematic_4-1_C",
  ]) {
    expect(
      (
        await page.request.put("/api/planer/progress", {
          data: { category: "hub", gameId, enabled: true },
        })
      ).ok(),
    ).toBe(true);
  }
  const beam = "Desc_SteelPlateReinforced_C";
  const cement = "Desc_Cement_C";
  const werkName = `Stahlwerk Planung ${device}`;
  const supplierName = `Betonlieferant ${device}`;
  const planName = `Stahlbeton im Werk ${device}`;
  const api = async <T>(
    path: string,
    init?: { method: string; data?: object },
  ) => {
    const response = init
      ? await page.request.fetch(path, init)
      : await page.request.get(path);
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as T;
  };
  type Recipe = {
    mode: string;
    plan: { id: number; title: string; stages: unknown[] } | null;
    power: { consumptionMw: number; generationMw: number };
    inputs: { product: string; rate: number }[];
    deliveries: { product: string; rate: number; from: { id: number } }[];
    outputs: { product: string; rate: number; planned: number }[];
  };
  const recipeOf = (id: number) => api<Recipe>(`/api/werke/${id}/rezept`);

  const supplier = await api<{ id: number }>("/api/werke", {
    method: "POST",
    data: { name: supplierName, status: "in_betrieb" },
  });
  for (const position of [
    { kind: "input", product: "Desc_Stone_C", rate: 480 },
    { kind: "output", product: cement, rate: 160 },
  ]) {
    await api(`/api/werke/${supplier.id}/positionen`, {
      method: "POST",
      data: position,
    });
  }
  const werk = await api<{ id: number }>("/api/werke", {
    method: "POST",
    data: { name: werkName, status: "in_betrieb" },
  });

  await page.addInitScript(
    (theme) => {
      sessionStorage.setItem("ibso.booted", "1");
      localStorage.setItem("ibso.theme", theme);
    },
    isMobile ? "light" : "dark",
  );
  await page.setViewportSize({ width: isMobile ? 320 : 1920, height: 900 });

  // Vom Werk in den Planer: Detailplanung wählen, „Im Fabrikplaner planen“.
  await page.goto(`/werke/${werk.id}`);
  await page.getByRole("radio", { name: "Detailplanung" }).click();
  await page.getByRole("link", { name: "Im Fabrikplaner planen" }).click();
  await expect(page).toHaveURL(new RegExp(`/planer\\?werk=${werk.id}$`));
  const context = page.getByRole("region", { name: "Werk-Kontext" });
  await expect(context).toContainText(`Planung für Werk „${werkName}“`);
  await expect(page.getByRole("tab", { name: "Rechner" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "Plan speichern" }),
  ).toHaveCount(0);

  async function pick(label: string, item: string) {
    await page.getByLabel(label, { exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Gegenstand wählen" });
    await picker.getByLabel("Gegenstände suchen").fill(item);
    await picker.getByRole("button", { name: item, exact: true }).click();
  }
  await pick("Ziel 1", "Stahlbetonträger");
  await page.getByLabel("Menge pro Minute", { exact: true }).fill("15");
  const sources = page.getByRole("region", { name: "Quellen" });
  const addSource = sources.getByRole("button", { name: "Quelle hinzufügen" });
  await addSource.click();
  await addSource.click();
  await pick("Rohstoff für Quelle 1", "Eisenerz");
  await pick("Rohstoff für Quelle 2", "Kohle");
  for (const count of await sources.getByLabel("Anzahl Quellen").all())
    await count.fill("7");

  // Der liefernde Werk-Eingang: das Werk selbst steht nicht zur Wahl.
  const werkInputs = page.getByRole("region", { name: "Werk-Eingänge" });
  await werkInputs
    .getByRole("button", { name: "Werk-Eingang hinzufügen" })
    .click();
  await werkInputs
    .getByRole("combobox", { name: "Werk 1", exact: true })
    .click();
  await expect(
    page.getByRole("option", { name: werkName, exact: true }),
  ).toHaveCount(0);
  await page.getByRole("option", { name: supplierName, exact: true }).click();
  await werkInputs
    .getByRole("combobox", { name: "Produkt von Werk 1", exact: true })
    .click();
  await page.getByRole("option").filter({ hasText: "Beton" }).click();
  await werkInputs.getByLabel("Menge pro Minute").fill("160");
  await page.getByRole("button", { name: "Berechnen", exact: true }).click();
  await expect(
    page
      .getByRole("heading", { name: "Berechnung", exact: true })
      .locator("../..")
      .getByText("Vollständig", { exact: true }),
  ).toBeVisible();

  // Im Werk speichern: Plan anlegen und ans Werk übertragen.
  await page.getByRole("button", { name: "Im Werk speichern" }).click();
  const save = page.getByRole("dialog", { name: "Im Werk speichern" });
  await expect(save.getByLabel("Planname")).toHaveValue(`Planung ${werkName}`);
  await save.getByLabel("Planname").fill(planName);
  await save.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(context).toContainText(`„${planName}“ ist im Werk gespeichert.`);
  await expect(page).toHaveURL(new RegExp(`werk=${werk.id}&plan=\\d+`));
  const planId = Number(new URL(page.url()).searchParams.get("plan"));

  const first = await recipeOf(werk.id);
  expect(first.mode).toBe("plan");
  expect(first.plan).toMatchObject({ id: planId, title: planName });
  expect(first.plan?.stages.length).toBeGreaterThan(2);
  expect(first.outputs).toMatchObject([{ product: beam, rate: 15 }]);
  expect(first.power.consumptionMw).toBeGreaterThan(0);
  expect(first.inputs.map(({ product }) => product).sort()).toEqual([
    "Desc_Coal_C",
    "Desc_OreIron_C",
  ]);
  // Der Plan braucht 90/min Beton, mehr wird dem Lieferanten nicht gebucht.
  expect(first.deliveries).toMatchObject([
    { product: cement, rate: 90, from: { id: supplier.id } },
  ]);
  expect((await recipeOf(supplier.id)).outputs[0].planned).toBe(90);

  // Das Werk zeigt Planung, Positionen und Lieferung.
  await page.goto(`/werke/${werk.id}`);
  await expect(
    page.getByRole("region", { name: "Planung" }).getByText(planName),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Lieferungen" })).toContainText(
    supplierName,
  );
  const capacity = await api<{
    products: { product: string; produced: number }[];
  }>("/api/werke/kapazitaet");
  expect(
    capacity.products.find(({ product }) => product === beam)?.produced,
  ).toBeGreaterThanOrEqual(15);

  // Ändern: Der Link öffnet die angehängte Planung, Speichern ändert sie.
  await page.getByRole("link", { name: "Im Fabrikplaner öffnen" }).click();
  await expect(page).toHaveURL(new RegExp(`werk=${werk.id}&plan=${planId}$`));
  await expect(page.getByLabel("Ziel 1", { exact: true })).toContainText(
    "Stahlbetonträger",
  );
  await expect(
    page.getByLabel("Menge pro Minute", { exact: true }).first(),
  ).toHaveValue("15");
  await page.getByLabel("Menge pro Minute", { exact: true }).first().fill("12");
  await page.getByRole("button", { name: "Berechnen", exact: true }).click();
  await page.getByRole("button", { name: "Im Werk speichern" }).click();
  await expect(save.getByLabel("Planname")).toHaveValue(planName);
  await save.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(context).toContainText(`„${planName}“ ist im Werk gespeichert.`);
  await expect(page).toHaveURL(new RegExp(`plan=${planId}$`));
  const second = await recipeOf(werk.id);
  expect(second.plan?.id).toBe(planId);
  expect(second.outputs).toMatchObject([{ product: beam, rate: 12 }]);
  expect(second.deliveries).toMatchObject([{ product: cement, rate: 72 }]);
  expect((await recipeOf(supplier.id)).outputs[0].planned).toBe(72);
  const named = (
    await api<{ plans: { id: number; name: string }[] }>("/api/planer/plans")
  ).plans.filter(({ name }) => name === planName);
  expect(named).toHaveLength(1);

  // Löschen: Rückfrage nennt das Werk, die Verknüpfung wird zuerst gelöst.
  await page.getByRole("tab", { name: "Pläne" }).click();
  const card = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: planName, exact: true }),
  });
  await expect(card.getByRole("link", { name: werkName })).toBeVisible();
  await card.getByRole("button", { name: "Löschen" }).click();
  const confirm = page.getByRole("dialog", { name: "Plan löschen?" });
  await expect(confirm).toContainText(`hängt am Werk „${werkName}“`);
  await confirm.getByRole("button", { name: "Abbrechen" }).click();
  expect((await recipeOf(werk.id)).plan?.id).toBe(planId);
  await card.getByRole("button", { name: "Löschen" }).click();
  await confirm.getByRole("button", { name: "Plan löschen" }).click();
  await expect(card).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/planer\\?werk=${werk.id}$`));
  const unlinked = await recipeOf(werk.id);
  expect(unlinked.mode).toBe("simple");
  expect(unlinked.plan).toBeNull();
  expect(unlinked.outputs).toMatchObject([{ product: beam, rate: 12 }]);
  expect((await page.request.get(`/api/planer/plans/${planId}`)).status()).toBe(
    404,
  );

  // An Werk hängen, ohne Werk-Kontext: ein gespeicherter Plan.
  const ironPlate = "Desc_IronPlate_C";
  const attachName = `Eisenplatten für Werke ${device}`;
  const created = await page.request.post("/api/planer/plans", {
    data: {
      name: attachName,
      input: {
        version: 2,
        mode: "targets",
        targets: [{ itemId: ironPlate, perMinute: 20 }],
        recipeChoices: {},
        modifiers: { stages: {} },
        sources: [
          {
            itemId: "Desc_OreIron_C",
            extractorId: "Build_MinerMk1_C",
            purity: "normal",
            count: 4,
            clock: 1,
          },
        ],
        existingInputs: [],
      },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const attachId = ((await created.json()) as { plan: { id: number } }).plan.id;
  const newName = `Neues Walzwerk ${device}`;
  async function openAttach() {
    await page.goto("/planer");
    await page.getByRole("tab", { name: "Pläne" }).click();
    const entry = page.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: attachName, exact: true }),
    });
    await entry.getByRole("button", { name: "An Werk hängen" }).click();
    return page.getByRole("dialog", { name: "An Werk hängen" });
  }

  let attach = await openAttach();
  await expect(attach.getByLabel("Name des neuen Werks")).toHaveValue(
    attachName,
  );
  await attach.getByLabel("Name des neuen Werks").fill(newName);
  await attach.getByRole("button", { name: "An Werk hängen" }).click();
  await expect(attach.getByRole("status").first()).toContainText(
    `„${attachName}“ hängt jetzt am Werk „${newName}“ (neu angelegt).`,
  );
  await attach.getByRole("link", { name: "Zum Werk" }).click();
  await expect(page).toHaveURL(/\/werke\/\d+$/);
  const newId = Number(new URL(page.url()).pathname.split("/").pop());
  await expect(
    page.getByRole("region", { name: "Planung" }).getByText(attachName),
  ).toBeVisible();
  const fresh = await recipeOf(newId);
  expect(fresh.plan?.id).toBe(attachId);
  expect(fresh.outputs).toMatchObject([{ product: ironPlate, rate: 20 }]);

  // Ein bestehendes Werk mit Rezept: Rückfrage vor dem Ersetzen.
  attach = await openAttach();
  await attach.getByRole("combobox", { name: "Werk", exact: true }).click();
  await page.getByRole("option", { name: werkName, exact: true }).click();
  await attach.getByRole("button", { name: "An Werk hängen" }).click();
  await expect(attach).toContainText("hat bereits sein einfaches Rezept");
  expect((await recipeOf(werk.id)).plan).toBeNull();
  await attach.getByRole("button", { name: "Zurück" }).click();
  await attach.getByRole("button", { name: "An Werk hängen" }).click();
  await attach.getByRole("button", { name: "Rezept ersetzen" }).click();
  await expect(attach.getByRole("status").first()).toContainText(
    `„${attachName}“ hängt jetzt am Werk „${werkName}“.`,
  );
  const replaced = await recipeOf(werk.id);
  expect(replaced.plan?.id).toBe(attachId);
  expect(replaced.outputs).toMatchObject([{ product: ironPlate, rate: 20 }]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
