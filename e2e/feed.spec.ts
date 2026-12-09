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

async function openFeed(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole("button", { name: "Alle Apps und Menü öffnen" }).tap();
    const launcher = page.getByRole("dialog", {
      name: "Alle Apps",
      exact: true,
    });
    await launcher.getByRole("link", { name: /Feed/ }).click();
  } else {
    const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
    const normenTrigger = nav.getByRole("button", { name: "Normensystem" });
    const membersTrigger = nav.getByRole("button", { name: "Mitglieder" });
    const feedLink = nav.getByRole("link", { name: "Feed", exact: true });
    const newNormLink = nav.getByRole("link", {
      name: "+ Neue Norm",
      exact: true,
    });
    await expect(normenTrigger).toBeVisible();
    await expect(membersTrigger).toBeVisible();
    await expect(feedLink).toBeVisible();
    await expect(newNormLink).toBeVisible();
    await expect(nav.getByRole("link", { name: "Bausteine" })).toHaveCount(0);

    const normenBox = await normenTrigger.boundingBox();
    const membersBox = await membersTrigger.boundingBox();
    const feedBox = await feedLink.boundingBox();
    const newNormBox = await newNormLink.boundingBox();
    expect(normenBox && membersBox && feedBox && newNormBox).toBeTruthy();
    if (normenBox && membersBox && feedBox && newNormBox) {
      expect(normenBox.x).toBeLessThan(feedBox.x);
      expect(feedBox.x).toBeLessThan(membersBox.x);
      expect(membersBox.x).toBeLessThan(newNormBox.x);
    }

    await feedLink.click();
  }
  await expect(
    page.getByRole("heading", { name: "Feed", exact: true }),
  ).toBeVisible();
}

test("Feed: Beitrag (140/141 Zeichen), Antwort, Bearbeiten, Reaktionen, Reiterwechsel, Hell/Dunkel, 320-1920 px", async ({
  page,
  isMobile,
}) => {
  await loginAsGrill(page, isMobile);

  // Automatisches Ereignis über die Team-API erzeugen (ohne Cross-Modul-Kopplung)
  const profileUpdateRes = await page.request.put("/api/team/profiles/grill", {
    data: { status: "im Dienst", title: "Schichtleitung" },
  });
  expect(profileUpdateRes.status()).toBe(200);

  await openFeed(page, isMobile);

  // 141 Zeichen werden mit deutscher Fehlermeldung abgelehnt
  const countBefore = await page.locator("article").count();
  const composer = page.getByRole("textbox", { name: "Neuer Beitrag" });
  await composer.fill("A".repeat(141));
  await expect(
    page.getByText("Ein Beitrag darf höchstens 140 Zeichen lang sein."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.locator("article")).toHaveCount(countBefore);

  // Gültiger Beitrag mit @Erwähnung, #1101 und HTML-Zeichen (Maskierung)
  const uniqueTag = isMobile ? "Mobil" : "Desktop";
  const postText = `Hallo @Tom, prüf #1101 (${uniqueTag}) <b>safe</b>`;
  await composer.fill(postText);
  await page.getByRole("button", { name: "Veröffentlichen" }).click();

  const article = page
    .locator("article", { hasText: `(${uniqueTag})` })
    .first();
  await expect(article).toBeVisible();
  await expect(
    article.getByRole("link", { name: "@Tom", exact: true }),
  ).toHaveAttribute("href", "/profil/tom");
  await expect(
    article.getByRole("link", { name: "#1101", exact: true }),
  ).toHaveAttribute("href", /^(\/norm\/\d+|\/verzeichnis\?q=1101)$/);
  await expect(article).toContainText("<b>safe</b>");
  await expect(article.locator("b")).toHaveCount(0);

  // Reaktion umschalten
  const normgerechtBtn = article.getByRole("button", {
    name: /^Normgerecht/,
  });
  await expect(
    article.getByRole("button", { name: /^Nicht konform/ }),
  ).toBeVisible();
  await normgerechtBtn.click();
  await expect(normgerechtBtn).toHaveAttribute("aria-pressed", "true");
  await expect(normgerechtBtn).toContainText("1");

  // Antwort schreiben
  await article.getByRole("button", { name: "Antworten" }).click();
  await article
    .getByRole("textbox", { name: "Antwort an Grill" })
    .fill(`Antwort ${uniqueTag}`);
  await article.getByRole("button", { name: "Antwort senden" }).click();
  await expect(page.getByText(`Antwort ${uniqueTag}`)).toBeVisible();

  // Beitrag bearbeiten -> „bearbeitet“ wird angezeigt
  await article.getByRole("button", { name: "Beitragsmenü" }).click();
  await page.getByRole("menuitem", { name: "Bearbeiten" }).click();
  const editBox = article.getByRole("textbox", { name: "Beitrag bearbeiten" });
  await editBox.fill(`Bearbeitet @Tom #1101 (${uniqueTag})`);
  await article.getByRole("button", { name: "Speichern" }).click();
  await expect(article).toContainText(`Bearbeitet @Tom #1101 (${uniqueTag})`);
  await expect(article).toContainText("bearbeitet");

  // Automatische Meldungen erscheinen NICHT im Menschen-Feed
  await expect(page.getByText("Automatische Meldungen")).toHaveCount(0);

  // Reiterwechsel auf automatische Meldungen
  await page.getByRole("radio", { name: "Meldungen" }).click();
  await expect(
    page.getByRole("heading", { name: "Automatische Meldungen" }),
  ).toBeVisible();
  await expect(
    page.getByText(/hat die Akte von Grill aktualisiert/).first(),
  ).toBeVisible();
  await expect(
    page.getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
  ).toHaveCount(0);

  // Zurück zum Menschen-Feed
  await page.getByRole("radio", { name: "Beiträge" }).click();
  await expect(
    page.getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
  ).toBeVisible();

  // Hell & Dunkel und 320 px / 1920 px ohne horizontalen Überlauf prüfen
  const originalViewport = page.viewportSize();
  const checkNoOverflow = async (width: number) => {
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(width);
  };

  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 640 });
    await checkNoOverflow(320);
    // Modus wechseln im Handy-Menü
    await page.getByRole("button", { name: "Alle Apps und Menü öffnen" }).tap();
    const launcher = page.getByRole("dialog", {
      name: "Alle Apps",
      exact: true,
    });
    const themeBefore = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    await launcher.getByRole("button", { name: /Modus wechseln/ }).click();
    const themeAfter = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(themeAfter).not.toBe(themeBefore);
    await page.keyboard.press("Escape");
    await checkNoOverflow(320);
  } else {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await checkNoOverflow(1920);
    const themeBtn = page
      .getByRole("banner")
      .getByRole("button", { name: /Modus wechseln/ });
    const themeBefore = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    await themeBtn.click();
    const themeAfter = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(themeAfter).not.toBe(themeBefore);
    await checkNoOverflow(1920);
    await page.setViewportSize({ width: 320, height: 640 });
    await checkNoOverflow(320);
  }

  if (originalViewport) {
    await page.setViewportSize(originalViewport);
  }

  // Beitrag löschen
  const updatedArticle = page
    .locator("article", { hasText: `Bearbeitet @Tom #1101 (${uniqueTag})` })
    .first();
  await updatedArticle.getByRole("button", { name: "Beitragsmenü" }).click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(
    page.getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
  ).toHaveCount(0);
});
