import { expect, test } from "@playwright/test";

test("Browser-Passwort wird bis zur erfolgreichen PIN-Anmeldung einmal abgefragt", async ({
  page,
  context,
}) => {
  const password = process.env.IBSO_E2E_BROWSER_PASSWORD;
  if (!password) throw new Error("Das Browser-Testpasswort fehlt.");
  const startPin = process.env.IBSO_E2E_START_PIN;
  const wrongPin = process.env.IBSO_E2E_PERSONAL_PIN;
  if (!startPin || !wrongPin) throw new Error("Die Test-PINs fehlen.");

  const cdp = await context.newCDPSession(page);
  const challenges: { path: string; resource: string; scheme: string }[] = [];
  const answered = new Set<string>();

  // Nach Testende kann das Target schon geschlossen sein; das ist kein Fehler.
  const ignoreClosedTarget = (error: unknown) => {
    if (
      error instanceof Error &&
      /Target page, context or browser has been closed|Target closed|Session closed|Fetch domain is not enabled/.test(
        error.message,
      )
    ) {
      return;
    }
    throw error;
  };

  // Use Chromium's own auth cache instead of Playwright's httpCredentials.
  cdp.on("Fetch.requestPaused", ({ requestId }) =>
    cdp.send("Fetch.continueRequest", { requestId }).catch(ignoreClosedTarget),
  );
  cdp.on(
    "Fetch.authRequired",
    ({ requestId, request, resourceType, authChallenge }) => {
      challenges.push({
        path: new URL(request.url).pathname,
        resource: resourceType,
        scheme: authChallenge.scheme,
      });
      const authChallengeResponse = answered.has(requestId)
        ? { response: "CancelAuth" as const }
        : {
            response: "ProvideCredentials" as const,
            username: "ibso-e2e",
            password,
          };
      answered.add(requestId);
      return cdp
        .send("Fetch.continueWithAuth", {
          requestId,
          authChallengeResponse,
        })
        .catch(ignoreClosedTarget);
    },
  );
  await cdp.send("Fetch.enable", { handleAuthRequests: true });

  await page.goto("/");
  await page
    .getByRole("button", { name: /^(Boot überspringen|Zur Anmeldung)$/ })
    .click();
  const profile = page.getByRole("button", { name: "Grill", exact: true });
  await expect(profile).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, (image) => image.decode()));
  });

  await profile.click();
  const keypad = page.getByRole("region", { name: "PIN für Grill" });
  await keypad.pressSequentially(wrongPin);
  await expect(keypad).toHaveAttribute("data-pin-status", "error");
  await keypad.pressSequentially(startPin);
  await expect(
    page.getByRole("button", { name: "Benutzerkonto: Grill" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("complementary", { name: "Mainframe-Verbindung" })
      .getByRole("status"),
  ).toContainText(/\bVERBUNDEN\b/);

  expect(challenges).toEqual([
    { path: "/", resource: "Document", scheme: "basic" },
  ]);
  await cdp.send("Fetch.disable");
});
