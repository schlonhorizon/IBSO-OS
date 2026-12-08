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

test("Coins & Shop: Norm-Prämie, Shop-Kauf, Profil-Konto, Kosmetik im Feed, Rangliste, Zertifikat, Konfetti, Hell/Dunkel, 320-1920 px", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);

  // 1. Im Shop ohne ausreichendes Guthaben kaufen -> deutsche Fehlermeldung, kein negativer Stand
  await page.goto("/shop");
  await expect(
    page.getByRole("heading", { name: "IBSO-Shop", exact: true }),
  ).toBeVisible();

  const spotlightCard = page.locator('[data-shop-item="spotlight"]');
  await spotlightCard
    .getByRole("textbox", { name: /Text für die Tafel/ })
    .fill("Test-Tafel ohne Coins");
  await spotlightCard.getByRole("button", { name: "Kaufen" }).click();
  await expect(
    spotlightCard.getByText("Das Coin-Guthaben reicht dafür nicht aus."),
  ).toBeVisible();

  // 2. Norm anlegen (via API wie echte Nutzung) -> bucht +30 Coins und ändert Titel
  const seriesRes = await page.request.get("/api/normen/series");
  expect(seriesRes.status()).toBe(200);
  const seriesList = (await seriesRes.json()) as Array<{ code: number }>;
  const targetSeries = seriesList[0]?.code ?? 1100;

  // 4 Normen anlegen -> +120 Coins (genug für Rahmen + Namensfarbe + Zertifikat + Konfetti)
  const tag = isMobile ? "Mobil" : "Desktop";
  for (let i = 1; i <= 5; i += 1) {
    const createRes = await page.request.post("/api/normen/norms", {
      data: {
        seriesCode: targetSeries,
        title: `Coin-Norm ${tag} ${i}`,
        blueprintName: `BP-COIN-${tag}-${i}`,
        description: "Automatische Prämienprüfung.",
      },
    });
    expect(createRes.status()).toBe(201);
  }

  // Der Seitenwechsel gleicht echte Prämien mit dem Kontoauszug ab.
  const header = page.getByRole("button", { name: /^Kontostand/ });
  await header.click();
  await page.getByRole("link", { name: "Zum Münzkonto" }).click();
  await expect(header.getByRole("status")).toHaveText("+30");
  const account = await (
    await page.request.get("/api/coins/profiles/grill")
  ).json();
  await expect(header).toHaveAccessibleName(
    new RegExp(`^Kontostand ${account.balance} Coins`),
  );
  // 3. Profil von Grill prüfen: Direktlink #muenzkonto, Kontostand, Titel, Kontoauszug-Reiter, Zurück/Vor
  await expect(page).toHaveURL(/\/profil\/grill#muenzkonto$/);
  await expect(page.getByRole("tab", { name: "Münzkonto" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const accountSection = page.locator("#muenzkonto");
  await expect(accountSection).toBeVisible();
  await expect(accountSection).toContainText(
    /(Mittelstand|Mittelstand nach Merz'scher Definition)/,
  );
  await page.getByRole("tab", { name: "Kontoauszug" }).click();
  await expect(page).toHaveURL(/\/profil\/grill#kontoauszug$/);
  await expect(page.locator("#kontoauszug")).toContainText("Norm angelegt");
  await page.goBack();
  await expect(page).toHaveURL(/\/profil\/grill#muenzkonto$/);
  await expect(page.getByRole("tab", { name: "Münzkonto" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  // 4. Artikel im Shop kaufen: Bronzerahmen, Namensfarbe, Mitarbeiter des Monats, Konfetti
  await page.goto("/shop");
  await expect(page.locator('[data-shop-item="bronze"]')).toBeVisible();
  for (const itemId of ["bronze", "name-orange", "employee", "confetti"]) {
    const card = page.locator(`[data-shop-item="${itemId}"]`);
    const buyBtn = card.getByRole("button", { name: "Kaufen" });
    if (await buyBtn.isVisible()) {
      await buyBtn.click();
      await expect(
        card.getByRole("button", { name: "Im Inventar" }),
      ).toBeVisible();
    }
  }

  // 5. Kosmetik auf dem Profil prüfen (Rahmen + Namensfarbe) und Inventar-Reiter + fremdes Profil
  await page.goto("/profil/grill#inventar");
  await expect(page.getByRole("tab", { name: "Inventar" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator("#inventar")).toContainText("Bronzerahmen");
  await expect(
    page.locator('section[aria-label="Akte von Grill"] h1'),
  ).toHaveAttribute("data-coin-name-color", "orange");
  await expect(
    page.locator(
      'section[aria-label="Akte von Grill"] [data-coin-frame="bronze"]',
    ),
  ).toBeVisible();

  // Fremdes Profil: Kontoauszug & Inventar ausgeblendet, ungültiger/gesperrter Anker fällt auf Normen zurück
  await page.goto("/profil/tom#inventar");
  await expect(page.getByRole("tab", { name: "Normen" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tab", { name: "Inventar" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Kontoauszug" })).toHaveCount(0);

  // 6. Kosmetik im Feed prüfen (Beitrag schreiben -> Name & Avatar tragen Kosmetik)
  const postRes = await page.request.post("/api/feed/posts", {
    data: { body: `Münzstelle aktiv (${tag})` },
  });
  expect(postRes.status()).toBe(201);
  const createdPost = (await postRes.json()) as { id: number };
  await page.goto("/feed");
  const feedPost = page
    .locator("article", { hasText: `Münzstelle aktiv (${tag})` })
    .first();
  await expect(feedPost).toBeVisible();
  await expect(
    feedPost.locator('[data-coin-name-color="orange"]').first(),
  ).toBeVisible();
  await expect(
    feedPost.locator('[data-coin-frame="bronze"]').first(),
  ).toBeVisible();
  await page.request.delete(`/api/feed/posts/${createdPost.id}`);

  // 7. Rangliste als Daten-Tafel prüfen
  await page.goto("/muenztafel");
  await expect(
    page.getByRole("heading", { name: "Münztafel", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Live-Daten-Tafel")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Grill", exact: true }).first(),
  ).toBeVisible();

  // 8. Druckseite Zertifikat „Mitarbeiter des Monats“ prüfen
  await page.goto("/shop/druck/employee");
  await expect(
    page.getByRole("heading", { name: "Mitarbeiter des Monats", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".coin-print-sheet").getByText("Grill", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Dokument drucken" }),
  ).toBeVisible();

  // 9. Hell & Dunkel und 320 px / 1920 px ohne horizontalen Überlauf prüfen
  const originalViewport = page.viewportSize();
  const checkNoOverflow = async (width: number) => {
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(width);
  };

  for (const route of ["/shop", "/muenztafel", "/profil/grill"]) {
    await page.goto(route);
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 640 });
      await checkNoOverflow(320);
    } else {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await checkNoOverflow(1920);
      await page.setViewportSize({ width: 320, height: 640 });
      await checkNoOverflow(320);
    }
  }
  if (!isMobile) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page
      .getByRole("banner")
      .getByRole("button", { name: /Modus wechseln/ })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await checkNoOverflow(1280);
  }
  if (originalViewport) {
    await page.setViewportSize(originalViewport);
  }

  // 10. Abmelden und neu anmelden -> einmaliger Konfetti-Effekt beim nächsten Login!
  await page.getByRole("button", { name: "Benutzerkonto: Grill" }).click();
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(
    page.getByRole("heading", { name: "Anmeldung", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Grill", exact: true }).click();
  await enterPin(
    page.getByRole("region", { name: "PIN für Grill" }),
    startPin,
    isMobile,
  );
  const confettiDialog = page.getByRole("dialog", { name: "Konfettifreigabe" });
  await expect(confettiDialog).toBeVisible();
  await confettiDialog
    .getByRole("button", { name: "Weiter zum Dienst" })
    .click();
  await expect(confettiDialog).toBeHidden();
});

test("Dienstzeitanzeige folgt dem Serverimpuls und behält ihren Platz", async ({
  page,
  isMobile,
}) => {
  let awarded = false;
  let pulses = 0;
  await page.route("**/api/coins/visibility", async (route) => {
    const visible = route.request().postDataJSON().visible;
    const credit = visible && !awarded && pulses > 0;
    if (visible) pulses++;
    if (credit) awarded = true;
    await route.fulfill({
      json: {
        awarded: credit,
        elapsed: visible && !awarded ? 105000 : 0,
        dailyLimitReached: false,
      },
    });
  });
  await page.route("**/api/coins/profiles/grill", async (route) => {
    const response = await route.fetch();
    const account = await response.json();
    const id = (account.statement[0]?.id ?? 0) + 1;
    if (awarded)
      account.statement.unshift({
        id,
        amount: 1,
        kind: "tafel",
        memo: "Tafel-Dienstzeit",
        createdAt: new Date().toISOString(),
      });
    account.balance = awarded ? 100 : 99;
    await route.fulfill({ json: account });
  });
  await page.clock.install();
  await loginAsGrill(page, isMobile);
  const control = page.getByRole("button", { name: /^Kontostand/ });
  await expect(control).toHaveAccessibleName(/^Kontostand 99 Coins/);
  const bar = control.getByRole("progressbar");
  await expect
    .poll(() => bar.evaluate((el) => (el as HTMLProgressElement).value))
    .toBeGreaterThanOrEqual(105000);
  for (const width of [320, 390, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(control).toBeInViewport();
    const header = page.getByRole("banner");
    await expect
      .poll(() => header.evaluate((el) => el.scrollWidth - el.clientWidth), {
        message: `Überlauf bei ${width} px`,
      })
      .toBeLessThanOrEqual(0);
  }
  if (isMobile) await control.tap();
  else await control.hover();
  const popup = page.getByRole("region", { name: "Dienstzeit" });
  await expect(popup).toBeVisible();
  const originalPopup = await popup.elementHandle();
  const beforeTick = await popup
    .getByText(/Nächster Dienstzeit-Coin/)
    .textContent();
  await page.clock.runFor(3000);
  await expect(popup.getByText(/Nächster Dienstzeit-Coin/)).not.toHaveText(
    beforeTick ?? "",
  );
  expect(
    await popup.evaluate(
      (element, original) => element === original,
      originalPopup,
    ),
  ).toBe(true);
  if (!isMobile)
    await expect(control.locator(".coin-duty rect")).not.toHaveAttribute(
      "stroke-dasharray",
      "0 100",
    );
  else
    await expect(control.locator(".coin-duty rect")).toHaveCSS(
      "stroke-dasharray",
      "none",
    );
  const neighbor = page.getByRole("button", { name: "Benutzerkonto: Grill" });
  const before = await neighbor.boundingBox();
  await page.clock.fastForward(15000);
  await expect(control.getByRole("status")).toHaveText("+1");
  await expect(control).toHaveAccessibleName(/^Kontostand 100 Coins/);
  expect(await neighbor.boundingBox()).toEqual(before);
  if (isMobile) {
    await expect(control.getByRole("status")).toHaveCSS(
      "animation-name",
      "none",
    );
    await expect(control).toContainText("100");
  }
  await page.clock.runFor(5000);
  expect(
    await bar.evaluate((el) => (el as HTMLProgressElement).value),
  ).toBeGreaterThan(0);
  await expect(control.getByRole("status")).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(popup).toContainText(/Tab im Hintergrund/);
  await page.clock.fastForward(16000);
  await expect(bar).toHaveJSProperty("value", 0);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(popup).toContainText(/Nächster Dienstzeit-Coin/);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-tafeln", "off"),
  );
  await expect(popup).toContainText(/Tafeln ausgeschaltet/);
  await page.clock.runFor(16000);
  await expect(bar).toHaveJSProperty("value", 0);
});

test("Eigene 24-h-Tafel gestalten und zusammen mit der Rangliste auf den Desktop-Masten anzeigen", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop-Masten erscheinen erst ab 1600×800 px.");

  await page.setViewportSize({ width: 1680, height: 900 });
  await loginAsGrill(page, false);

  // Zusätzliche Normen für genügend Coins (Format S = 60 Coins)
  const seriesRes = await page.request.get("/api/normen/series");
  const seriesList = (await seriesRes.json()) as Array<{ code: number }>;
  const targetSeries = seriesList[0]?.code ?? 1100;
  for (let i = 1; i <= 3; i += 1) {
    const createRes = await page.request.post("/api/normen/norms", {
      data: {
        seriesCode: targetSeries,
        title: `Mast-Tafel-Norm ${i}`,
        blueprintName: `BP-MAST-${i}`,
        description: "Für 24-h-Tafel auf den Masten.",
      },
    });
    expect(createRes.status()).toBe(201);
  }

  // Format S im Shop kaufen -> Gestaltungsdialog öffnet sich automatisch mit Live-Vorschau
  await page.goto("/shop");
  const cardS = page.locator('[data-shop-item="tafel-s"]');
  await expect(cardS).toBeVisible();
  await cardS
    .getByRole("textbox", { name: /Text für die Tafel/ })
    .fill("Erster Mast-Test");
  await cardS.getByRole("button", { name: "Kaufen" }).click();

  const dialog = page.getByRole("dialog", { name: "Eigene Tafel gestalten" });
  await expect(dialog).toBeVisible();

  await dialog.locator('[data-tafel-color-option="blueprint"]').click();
  await dialog.locator('[data-tafel-pattern-option="grid"]').click();
  await dialog.locator('[data-tafel-icon-option="rocket"]').click();
  await dialog
    .getByRole("textbox", { name: /Text für die Tafel/ })
    .fill("Sektor Nord meldet Vollbetrieb!");

  const preview = dialog.locator("[data-tafel-preview]");
  await expect(preview).toHaveAttribute("data-tafel-color", "blueprint");
  await expect(preview).toHaveAttribute("data-tafel-pattern", "grid");
  await expect(preview).toContainText("Sektor Nord meldet Vollbetrieb!");

  await dialog.getByRole("button", { name: "Gestaltung speichern" }).click();
  await expect(dialog).toBeHidden();

  // Vollständiger Seitenwechsel prüft Persistenz und frischen 12-s-Takt auf den Desktop-Masten (1680×900)
  await page.goto("/muenztafel");
  const leftMast = page.locator('aside[aria-label="Tafeln links"]');
  await expect(leftMast).toBeVisible();
  const mastBoxDark = await leftMast.boundingBox();
  expect(mastBoxDark).not.toBeNull();

  const customCard = leftMast.locator('[data-tafel-kind="custom"]');
  await expect(customCard).toBeVisible();
  await expect(customCard).toHaveAttribute("data-tafel-color", "blueprint");
  await expect(customCard).toHaveAttribute("data-tafel-pattern", "grid");
  await expect(customCard).toContainText("Sektor Nord meldet Vollbetrieb!");
  await expect(customCard).toContainText("Von Grill");

  const rankingCard = page.locator('.tafel-mast [data-tafel-kind="ranking"]');
  await expect(rankingCard).toBeVisible();
  await expect(rankingCard).toContainText("Coin-Rangliste");
  await expect(
    rankingCard.locator(".tafel-ranking__row").first(),
  ).toContainText("Grill");

  // Hellmodus umschalten: Mast bleibt ohne Layout-Sprung an exakt derselben Position
  await page
    .getByRole("banner")
    .getByRole("button", { name: /Modus wechseln/ })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(customCard).toBeVisible();
  await expect(rankingCard).toBeVisible();
  const mastBoxLight = await leftMast.boundingBox();
  expect(mastBoxLight).toEqual(mastBoxDark);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("Eine neue Norm löst sofort Coin-Flug und Kontoabgleich aus", async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 1080 });
  await loginAsGrill(page, isMobile);
  await page.goto("/neu");
  const accountUrl = "/api/coins/profiles/grill";
  const before = await (await page.request.get(accountUrl)).json();
  const control = page.getByRole("button", { name: /^Kontostand/ });
  await expect(control).toHaveAccessibleName(
    `Kontostand ${before.balance} Coins`,
  );
  await page.getByLabel("Titel der Norm").fill("Norm für den Coin-Flug");
  await page.getByRole("button", { name: /Norm anlegen.*ID vergeben/ }).click();
  if (!isMobile) {
    await expect
      .poll(() =>
        control
          .locator(".coin-flight")
          .first()
          .evaluate((el) => el.getAnimations().length),
      )
      .toBe(1);
  }
  await expect(control.getByRole("status")).toHaveText("+30");
  const after = await (await page.request.get(accountUrl)).json();
  expect(after.statement[0]).toMatchObject({ kind: "norm", amount: 30 });
  expect(after.balance).toBe(before.balance + 30);
  await expect(control).toHaveAccessibleName(
    `Kontostand ${after.balance} Coins`,
  );
  await expect(control).toContainText(String(after.balance));
});
