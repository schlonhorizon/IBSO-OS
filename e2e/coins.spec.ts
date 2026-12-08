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

  // 3. Profil von Grill prüfen: Kontostand, Titel, Kontoauszug
  await page.goto("/profil/grill");
  const accountSection = page.locator("#muenzkonto");
  await expect(accountSection).toBeVisible();
  await expect(accountSection).toContainText(
    /(Sachbearbeiter der Münzstelle|Oberrevisor für Normenertrag)/,
  );
  await expect(accountSection).toContainText("Kontoauszug");
  await expect(accountSection).toContainText("Norm angelegt");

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

  // 5. Kosmetik auf dem Profil prüfen (Rahmen + Namensfarbe)
  await page.goto("/profil/grill");
  await expect(page.locator("#muenzkonto")).toContainText("Bronzerahmen");
  await expect(
    page.locator('section[aria-label="Akte von Grill"] h1'),
  ).toHaveAttribute("data-coin-name-color", "orange");
  await expect(
    page.locator(
      'section[aria-label="Akte von Grill"] [data-coin-frame="bronze"]',
    ),
  ).toBeVisible();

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
    page.getByRole("link", { name: "Grill", exact: true }),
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
