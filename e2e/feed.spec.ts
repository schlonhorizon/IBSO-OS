import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";

const startPin = process.env.IBSO_E2E_START_PIN ?? "";
const personalPin = process.env.IBSO_E2E_PERSONAL_PIN ?? "";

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
  const header = page.getByRole("banner");
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
  if (!isMobile) {
    const normenTrigger = nav.getByRole("button", { name: "Normensystem" });
    const membersTrigger = nav.getByRole("button", { name: "Mitglieder" });
    const constructionTrigger = nav.getByRole("button", {
      name: "Konstruktion",
    });
    const newNormLink = nav.getByRole("button", {
      name: "+ Neu",
      exact: true,
    });
    await expect(normenTrigger).toBeVisible();
    await expect(membersTrigger).toBeVisible();
    await expect(constructionTrigger).toBeVisible();
    await expect(newNormLink).toBeVisible();
    await expect(nav.getByRole("link", { name: "Bausteine" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: /^Feed/ })).toHaveCount(0);
  }
  // Der Feed-Eintrag sitzt rechts im Kopf und ist auch auf dem Handy sichtbar.
  const feedLink = header.getByRole("link", { name: /^Feed/ });
  await expect(feedLink).toBeVisible();
  await feedLink.click();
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
  // Nur im Hauptbereich prüfen: die Tafel „Mitgehört“ zeigt den letzten Beitrag bewusst.
  await expect(
    page.getByRole("main").getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
  ).toHaveCount(0);

  // Zurück zum Menschen-Feed
  await page.getByRole("radio", { name: "Beiträge" }).click();
  await expect(
    page.getByRole("main").getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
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
    page.getByRole("main").getByText(`Bearbeitet @Tom #1101 (${uniqueTag})`),
  ).toHaveCount(0);
});

/** Zweites Profil (Schlon) per API, damit Grill Beiträge „anderer“ sieht. */
async function loginAsSchlonApi(
  playwright: {
    request: { newContext: (o: object) => Promise<APIRequestContext> };
  },
  baseURL: string | undefined,
) {
  const api = await playwright.request.newContext({
    baseURL,
    httpCredentials: {
      username: "ibso-e2e",
      password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
    },
  });
  let login = await api.post("/api/auth/login", {
    data: { slug: "schlon", pin: startPin },
  });
  if (login.status() === 200) {
    const changed = await api.post("/api/auth/pin", {
      data: { pin: personalPin },
    });
    expect(changed.status()).toBe(200);
  } else {
    login = await api.post("/api/auth/login", {
      data: { slug: "schlon", pin: personalPin },
    });
    expect(login.status()).toBe(200);
  }
  return api;
}

test("Feed: Ungelesen-Zähler am Feed-Symbol (eigene und automatische Meldungen zählen nicht, 3, 9+, Öffnen setzt zurück)", async ({
  page,
  isMobile,
  playwright,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const schlon = await loginAsSchlonApi(playwright, baseURL);
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: startPin },
  });
  expect(login.status()).toBe(200);
  await page.addInitScript(() => {
    sessionStorage.setItem("ibso.booted", "1");
    // Die Tafel-Einblendung würde den Kopf während des Wartens auf das Polling sperren.
    localStorage.setItem("ibso.tafeln", "off");
  });
  // Lesestand von Grill auf „jetzt“ setzen, damit frühere Beiträge nicht zählen.
  expect((await page.request.post("/api/feed/read")).status()).toBe(200);

  const badge = page
    .getByRole("banner")
    .getByRole("link", { name: /^Feed/ })
    .locator("[data-feed-unread]");
  const createdIds: number[] = [];
  const postAs = async (api: APIRequestContext, body: string) => {
    const res = await api.post("/api/feed/posts", { data: { body } });
    expect(res.status()).toBe(201);
    createdIds.push(((await res.json()) as { id: number }).id);
  };

  try {
    await page.goto("/");
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(badge).toHaveCount(0);

    // Eigener Beitrag und automatische Meldung erhöhen den Zähler nicht.
    await postAs(page.request, "Eigener Beitrag (Zähler)");
    const notice = await schlon.put("/api/team/profiles/schlon", {
      data: { status: "im Dienst", title: "Zählerprüfung" },
    });
    expect(notice.status()).toBe(200);
    await page.reload();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(badge).toHaveCount(0);

    // Drei Beiträge eines anderen Profils: Zähler zeigt 3.
    for (const n of [1, 2, 3]) {
      await postAs(schlon, `Fremder Beitrag ${n} (Zähler)`);
    }
    await page.reload();
    await expect(badge).toHaveText("3");
    await expect(
      page
        .getByRole("banner")
        .getByRole("link", { name: "Feed, 3 ungelesene Beiträge" }),
    ).toBeVisible();

    // Weitere Beiträge: ab zehn „9+“, ohne Neuladen über das Polling.
    for (let n = 4; n <= 12; n++) {
      await postAs(schlon, `Fremder Beitrag ${n} (Zähler)`);
    }
    await expect(badge).toHaveText("9+", { timeout: 45_000 });

    // Feed öffnen: Abzeichen verschwindet und bleibt weg.
    await page.getByRole("banner").getByRole("link", { name: /^Feed/ }).click();
    await expect(
      page.getByRole("heading", { name: "Feed", exact: true }),
    ).toBeVisible();
    await expect(badge).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(badge).toHaveCount(0);
    if (isMobile) {
      await expect(
        page.getByRole("banner").getByRole("link", { name: /^Feed/ }),
      ).toBeVisible();
    }
  } finally {
    for (const id of createdIds) {
      await schlon.delete(`/api/feed/posts/${id}`);
      await page.request.delete(`/api/feed/posts/${id}`);
    }
    await schlon.dispose();
  }
});
