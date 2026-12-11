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

/** Desktop prüft bei 1280 px, Handy bei 390 px (Mast bleibt gleich schmal). */
async function openPruefstand(page: Page, isMobile: boolean) {
  await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 800 });
  await loginAsGrill(page, isMobile);
  await page.goto("/tafeln/pruefstand");
  await expect(
    page.getByRole("heading", { name: "Tafel-Prüfstand" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Die Schriftstufen setzen nach dem Laden der Schrift; zwei Frames abwarten.
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
}

test("Tafeln: kein Wort bricht und nichts läuft horizontal über (alle Tafeln, S/M/L, schmalster Mast)", async ({
  page,
  isMobile,
}) => {
  await openPruefstand(page, isMobile);

  const slots = page.locator("[data-pruefstand-tafel]");
  expect(await slots.count()).toBeGreaterThanOrEqual(30);

  const problems = await page.evaluate(() => {
    const found: string[] = [];
    for (const slot of document.querySelectorAll("[data-pruefstand-tafel]")) {
      const name = slot.getAttribute("data-pruefstand-tafel");
      const card = slot.querySelector<HTMLElement>(".tafel");
      if (!card) {
        found.push(`${name}: keine Tafel`);
        continue;
      }
      const bounds = card.getBoundingClientRect();
      const targets = [card, ...card.querySelectorAll<HTMLElement>("*")];
      for (const el of targets) {
        if (el.closest('[aria-hidden="true"], .tafel__snow')) continue;
        // Die Tafel selbst trägt dekorative Schimmer-Ebenen; geprüft werden ihre Inhalte.
        if (el !== card && el.scrollWidth > el.clientWidth) {
          found.push(
            `${name}: ${el.className} scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}`,
          );
        }
        const box = el.getBoundingClientRect();
        if (
          box.width > 0 &&
          (box.right > bounds.right + 1 || box.left < bounds.left - 1)
        ) {
          found.push(`${name}: ${el.className} ragt seitlich aus der Tafel`);
        }
      }
    }
    return found;
  });
  expect(problems).toEqual([]);

  // „SCHLON…“ steht in einer Zeile (Höhe einer Zeile, nicht mehrere).
  const name = page.locator('[data-pruefstand-tafel="mdm"] .tafel__big');
  const lineCount = await name.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = new Set(
      [...range.getClientRects()].map((rect) => Math.round(rect.top)),
    );
    return tops.size;
  });
  expect(lineCount).toBe(1);
});

test("Tafeln: „Mitgehört“ steht feststehend, gekürzt mit „…“, voller Text per title", async ({
  page,
  isMobile,
}) => {
  await openPruefstand(page, isMobile);
  const line = page.locator(
    '[data-pruefstand-tafel="contrib:mitgehoert"] .tafel-info__line',
  );
  await expect(line).toHaveAttribute("title", /Förderbänderbesichtigung/);
  const before = await line.boundingBox();
  await page.waitForTimeout(500);
  const after = await line.boundingBox();
  expect(after).toEqual(before);
  await expect(line).toHaveCSS("overflow", "hidden");
  expect(await line.evaluate((el) => el.textContent)).toBe(
    await line.getAttribute("title"),
  );
});

test("Tafeln: Laufband läuft mit dem Tempo-Token in Pixel pro Sekunde", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Handy läuft mit reduzierter Bewegung, ohne Laufband");
  await openPruefstand(page, isMobile);
  const track = page.locator(".tafel-laufband__track");
  await expect(track).toBeVisible();
  const measured = await track.evaluate((el) => {
    const speed = Number.parseFloat(
      getComputedStyle(el).getPropertyValue("--tafel-laufband-speed"),
    );
    const group = el.firstElementChild as HTMLElement;
    const duration = Number.parseFloat(getComputedStyle(el).animationDuration);
    return { speed, pxPerSecond: group.offsetWidth / duration };
  });
  expect(measured.speed).toBeGreaterThan(0);
  expect(measured.pxPerSecond).toBeCloseTo(measured.speed, 0);
  expect(measured.speed).toBeLessThanOrEqual(30);

  await page.locator(".tafel-laufband").hover();
  await expect(track).toHaveCSS("animation-play-state", "paused");
});
