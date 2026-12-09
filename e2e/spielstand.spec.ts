import { createRequire } from "node:module";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

function syntheticSave(sessionName: string, savedAt: string) {
  const requireWeb = createRequire(
    resolve(__dirname, "../apps/web/package.json"),
  );
  const {
    Parser,
    SatisfactorySave,
    SaveCustomVersion,
    SaveHeaderType,
    SaveBodyChunks,
  } = requireWeb("@etothepii/satisfactory-file-parser");
  const mapName = "Persistent_Level";
  const save = new SatisfactorySave(sessionName, {
    saveHeaderType: SaveHeaderType.AddedModdingParams,
    saveVersion: SaveCustomVersion.IntroducedWorldPartition,
    buildVersion: 200000,
    mapName,
    mapOptions: "",
    sessionName,
    playDurationSeconds: 100,
    saveDateTime: String(Date.parse(savedAt)),
    sessionVisibility: 0,
    fEditorObjectVersion: 0,
    rawModMetadataString: "",
    isModdedSave: 0,
  });
  save.levels[mapName] = { name: mapName, objects: [], collectables: [] };
  save.compressionInfo = {
    chunkHeaderVersion: SaveBodyChunks.HEADER_V1,
    packageFileTag: 0x9e2a83c1,
    maxUncompressedChunkContentSize: 131072,
  };
  const chunks: Uint8Array[] = [];
  const append = (bytes: Uint8Array) => chunks.push(bytes);
  Parser.WriteSave(save, append, append);
  return Buffer.concat(chunks).toString("base64");
}

test("Spielstand-Upload verarbeitet eine abgelegte Datei und aktualisiert das Archiv", async ({
  page,
  isMobile,
}) => {
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  await page.addInitScript(() => {
    sessionStorage.setItem("ibso.booted", "1");
    localStorage.setItem("ibso.tafeln", "off");
  });
  await page.goto("/spielstand?tab=archiv");
  const upload = page
    .getByRole("heading", { name: "Spielstände hochladen" })
    .locator("..");
  const newer = isMobile ? "Neu Handy.sav" : "Neu Desktop.sav";
  const older = isMobile ? "Alt Handy.sav" : "Alt Desktop.sav";
  const files = [
    { name: newer, bytes: syntheticSave(newer, "2026-12-06T00:00:00Z") },
    { name: "Kaputt.sav", bytes: btoa("kurz") },
    { name: older, bytes: syntheticSave(older, "2026-12-05T00:00:00Z") },
  ];
  const transfer = await page.evaluateHandle((batch) => {
    const data = new DataTransfer();
    for (const { name, bytes } of batch) {
      data.items.add(
        new File(
          [Uint8Array.from(atob(bytes), (char) => char.charCodeAt(0))],
          name,
        ),
      );
    }
    return data;
  }, files);
  await upload.dispatchEvent("drop", { dataTransfer: transfer });
  await expect(upload.getByRole("alert")).toHaveText(
    "Die Spielstanddatei ist beschädigt oder unvollständig.",
  );
  await expect(upload.getByText("Archiviert", { exact: true })).toHaveCount(2);
  const links = page.getByRole("link").filter({
    hasText: isMobile ? /^(Neu|Alt) Handy\.sav$/ : /^(Neu|Alt) Desktop\.sav$/,
  });
  await expect(links).toHaveText([newer, older]);
  await page.getByLabel("Spielstanddateien").setInputFiles({
    name: newer,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(files[0].bytes, "base64"),
  });
  await expect(
    upload.getByText("Bereits im Archiv", { exact: true }),
  ).toBeVisible();
  await expect(upload.getByRole("alert")).toHaveCount(0);
  await expect(links).toHaveText([newer, older]);

  const referenceSave = process.env.IBSO_E2E_REFERENCE_SAVE;
  if (!referenceSave || isMobile) return;

  const input = page.getByLabel("Spielstanddateien");
  await input.setInputFiles(referenceSave);
  await expect(upload.getByText("Archiviert", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await input.setInputFiles(referenceSave);
  await expect(
    upload.getByText("Bereits im Archiv", { exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(upload.getByRole("alert")).toHaveCount(0);
  const archiveEntry = page.getByRole("link", {
    name: "RECO6_071226-011324.sav",
  });
  await expect(archiveEntry).toHaveCount(1);
  await archiveEntry.click();
  await expect(page).toHaveURL(/\/spielstand\/\d+\?tab=archiv$/);
  const archiveId = new URL(page.url()).pathname.split("/").at(-1);
  const detail = await page.request.get(`/api/spielstand/saves/${archiveId}`);
  expect(detail.ok()).toBe(true);
  const { save } = await detail.json();
  expect(save.stats.players).toHaveLength(4);
  expect(
    save.stats.players.every(
      ({ accountKey }: { accountKey: string | null }) =>
        typeof accountKey === "string" && /^[a-f0-9]{64}$/.test(accountKey),
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Detailtabellen des angezeigten Spielstands" })
    .click();
  const progress = page.getByRole("table", {
    name: "Spielstand und Fortschritt",
  });
  for (const [label, expected] of [
    ["Abgeschlossene Phase", "2"],
    ["Höchste HUB-Stufe verfügbar", "6"],
    ["HUB-Meilensteine", "33"],
    ["MAM-Knoten", "55"],
    ["Alternativrezepte", "7"],
  ]) {
    await expect(
      progress.getByRole("row").filter({ hasText: label }).getByRole("cell"),
    ).toHaveText(expected);
  }
  await page.goto("/planer");
  await expect(
    page.getByRole("heading", { name: "Übernommener Spielstand" }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Letzte abgeschlossene Phase" }),
  ).toHaveText("Phase 2 abgeschlossen");
  await expect(
    page.getByText("33 HUB-Meilensteine · 55 MAM-Knoten · 7 Alternativrezepte"),
  ).toBeVisible();
  await expect(page.getByText("6 gekauft · 6 verfügbar")).toBeVisible();
  await page.getByRole("button", { name: "Mit Spielstand abgleichen" }).click();
  await expect(page.getByText("Spielstand abgeglichen.")).toBeVisible();
});
