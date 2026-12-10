// @vitest-environment jsdom
import type { TeamMember } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

import {
  ProfileTabsProvider,
  useRegisterProfileTabs,
} from "../../core/profile-tabs";
import { ToastProvider } from "../../ui";
import { fetchTeamNorms, normsForMember, type TeamNorm } from "./api";
import { TeamNavMenu } from "./components/team-nav-menu";
import { TeamStats } from "./components/team-stats";
import { ProfilePage } from "./routes/profile-page";
import { TeamPage } from "./routes/team-page";

const SAMPLE_MEMBERS: TeamMember[] = [
  {
    id: 1,
    slug: "tom",
    name: "Tom",
    photo: "/team/tom.jpg",
    isAdmin: false,
    isFun: false,
    personnelNumber: "IBSO-PN-0001",
    title: "Leiter Logistik",
    specialty: "Zugnetze",
    favoritePart: "Fließband Mk5",
    motto: "Alles auf Schiene.",
    bio: "Baut zweigleisige Haupttrassen.",
    payGrade: "IBSO-E4",
    clearanceLevel: 4,
    favoriteResource: "Caterium-Erz",
    status: "im Dienst",
    updatedAt: "2026-12-07T12:00:00.000Z",
  },
  {
    id: 5,
    slug: "rudolf",
    name: "Rudolf der Schneemann",
    photo: "/team/rudolf.jpg",
    isAdmin: false,
    isFun: true,
    personnelNumber: "IBSO-PN-0005",
    title: "Spaßmitarbeiter",
    specialty: "Winter-Moral",
    favoritePart: "Schneekanone",
    motto: "Ich bleibe cool.",
    bio: "Steht im Hauptquartier und beobachtet die Förderbänder.",
    payGrade: "Keks-Tarif",
    clearanceLevel: 1,
    favoriteResource: "Quarz",
    status: "in der Kantine",
    updatedAt: "2026-12-07T12:00:00.000Z",
  },
];

const SAMPLE_NORMS: TeamNorm[] = [
  {
    id: 10,
    number: 1101,
    part: 0,
    ibsoId: "IBSO 1101",
    seriesCode: 1100,
    title: "Eisenplatten-Basismodul",
    blueprintName: "IBSO 1101 - Eisenplatten-Basismodul",
    createdById: 1,
    createdByName: "Tom",
    createdBy: { id: 1, slug: "tom", name: "Tom" },
  },
];

function createSeededClient(norms: readonly TeamNorm[] = SAMPLE_NORMS) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
  client.setQueryData(["team", "profiles"], SAMPLE_MEMBERS);
  for (const member of SAMPLE_MEMBERS) {
    client.setQueryData(["team", "profile", member.slug], member);
  }
  client.setQueryData(["team", "norms"], norms);
  return client;
}

const FIXTURE_PUBLIC_TABS = [
  {
    id: "muenzkonto",
    label: "Münzkonto",
    order: 20,
    render: ({ memberName }: { memberName: string }) => (
      <div data-testid="tab-muenzkonto">Münzkonto-Inhalt für {memberName}</div>
    ),
  },
];

const FIXTURE_PRIVATE_TABS = [
  ...FIXTURE_PUBLIC_TABS,
  {
    id: "inventar",
    label: "Inventar",
    order: 50,
    render: () => <div data-testid="tab-inventar">Inventar</div>,
  },
];

function ProfileTabsFixture({ showPrivate }: { showPrivate: boolean }) {
  useRegisterProfileTabs(
    "fixture",
    showPrivate ? FIXTURE_PRIVATE_TABS : FIXTURE_PUBLIC_TABS,
  );
  return null;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Modul Team", () => {
  it("rendert TeamPage mit Karten, Rudolf als Spaßmitarbeiter und Normen-Statistik", () => {
    const client = createSeededClient();
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/team"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TeamPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Das Team");
    expect(html).toContain("Tom");
    expect(html).toContain("IBSO-PN-0001");
    expect(html).toContain("Rudolf der Schneemann");
    expect(html).toContain("Spaßmitarbeiter");
    expect(html).toContain("Normen je Mitarbeiter");
    expect(html).toContain("1 Norm gesamt");
  });

  it("zeigt am Ende der TeamPage das Gruppenbild mit srcset, Alt-Text und Bildunterschrift", () => {
    const client = createSeededClient();
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/team"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TeamPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const img = doc.querySelector('img[src="/team/gruppe-hq.webp"]');

    expect(img).not.toBeNull();
    expect(img?.getAttribute("srcset")).toContain(
      "/team/gruppe-hq-1200.webp 1200w",
    );
    expect(img?.getAttribute("srcset")).toContain("/team/gruppe-hq.webp 2400w");
    expect(img?.getAttribute("sizes")).toBeTruthy();
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(img?.getAttribute("width")).toBe("2400");
    expect(img?.getAttribute("height")).toBe("1340");
    expect(img?.getAttribute("alt")).toContain("Rudolf");
    expect(img?.hasAttribute("style")).toBe(false);
    expect(html).not.toContain("gruppe-studio");
    expect(doc.querySelector("figcaption")?.textContent).toContain(
      "Mitarbeiter ehrenhalber",
    );
    expect(html.lastIndexOf("gruppe-hq.webp")).toBeGreaterThan(
      html.lastIndexOf("/profil/"),
    );
  });

  it("zeigt TeamPage sauber mit leerer Normen-Liste an", () => {
    const client = createSeededClient([]);
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/team"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TeamPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("0 Normen gesamt");
    expect(html).toContain("Noch keine Normen vorhanden");
  });

  it("rendert ProfilePage mit Akte, neuen Feldern, Normen und Wechsler", () => {
    const client = createSeededClient();
    const tomHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/tom"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <Routes>
              <Route path="/profil/:slug" element={<ProfilePage />} />
            </Routes>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(tomHtml).toContain("Tom");
    expect(tomHtml).toContain("IBSO-PN-0001");
    expect(tomHtml).toContain("IBSO-E4");
    expect(tomHtml).toContain("Stufe 4 von 5");
    expect(tomHtml).toContain("Caterium-Erz");
    expect(tomHtml).toContain("im Dienst");
    expect(tomHtml).toContain("IBSO 1101");
    expect(tomHtml).toContain("Eisenplatten-Basismodul");
    expect(tomHtml).toContain("Akte bearbeiten");
    expect(tomHtml).toContain('aria-label="Mitarbeiter wechseln"');

    const rudolfHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/rudolf"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <Routes>
              <Route path="/profil/:slug" element={<ProfilePage />} />
            </Routes>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(rudolfHtml).toContain("Rudolf der Schneemann");
    expect(rudolfHtml).toContain("Spaßmitarbeiter");
    expect(rudolfHtml).toContain("Rudolf denkt noch nach. Das kann dauern.");
    expect(rudolfHtml).not.toContain("Erste Norm anlegen");

    const emptyClient = createSeededClient([]);
    const emptyTomHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/tom"]}>
        <QueryClientProvider client={emptyClient}>
          <ToastProvider>
            <Routes>
              <Route path="/profil/:slug" element={<ProfilePage />} />
            </Routes>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(emptyTomHtml).toContain("Noch keine Normen");
    expect(emptyTomHtml).toContain("Erste Norm anlegen");
    expect(emptyTomHtml).toContain('href="/neu"');
    expect(emptyTomHtml).toContain('href="/verzeichnis"');
  });

  it("öffnet das Team-Menü mit Tastatur, navigiert per Pfeiltaste und gibt Fokus bei Escape zurück", async () => {
    const client = createSeededClient();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/team"]}>
            <QueryClientProvider client={client}>
              <TeamNavMenu label="Team" />
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });

      const button = container.querySelector("button");
      expect(button?.textContent).toContain("Team");
      expect(button?.getAttribute("aria-expanded")).toBe("false");

      await act(async () => {
        button?.focus();
        button?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      });

      expect(button?.getAttribute("aria-expanded")).toBe("true");
      const menu = document.body.querySelector('[role="menu"]');
      expect(menu).not.toBeNull();

      const links = Array.from(
        menu?.querySelectorAll<HTMLAnchorElement>('a[role="menuitem"]') ?? [],
      );
      expect(
        links.map((link) => ({
          href: link.getAttribute("href"),
          text: link.textContent,
        })),
      ).toEqual([
        { href: "/team", text: "Alle Mitarbeiter" },
        { href: "/profil/tom", text: "Tom" },
        { href: "/profil/rudolf", text: "Rudolf der SchneemannSpaß" },
      ]);
      expect(document.activeElement).toBe(links[0]);

      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(document.activeElement).toBe(links[1]);

      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      expect(button?.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(button);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("gibt beim Schließen des Akten-Dialogs den Fokus an Akte bearbeiten zurück", async () => {
    const client = createSeededClient();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/profil/tom"]}>
            <QueryClientProvider client={client}>
              <ToastProvider>
                <Routes>
                  <Route path="/profil/:slug" element={<ProfilePage />} />
                </Routes>
              </ToastProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });

      const editButton = Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.includes("Akte bearbeiten"),
      );
      expect(editButton).toBeDefined();

      await act(async () => {
        editButton?.focus();
        editButton?.click();
      });

      const dialog = document.body.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();

      const cancelButton = Array.from(
        dialog?.querySelectorAll("button") ?? [],
      ).find((btn) => btn.textContent?.includes("Abbrechen"));
      expect(cancelButton).toBeDefined();

      await act(async () => {
        cancelButton?.click();
      });

      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(editButton);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("behandelt beim Normenabruf nur 404 als leer und meldet Server-, Format- oder Netzfehler weiter", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    );
    await expect(fetchTeamNorms()).resolves.toEqual([]);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "server_error", message: "Datenbank defekt." },
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(fetchTeamNorms()).rejects.toThrow("Datenbank defekt.");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(fetchTeamNorms()).rejects.toThrow(
      "Die Normen-Antwort hatte ein unerwartetes Format.",
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([SAMPLE_NORMS[0], { kaputt: true }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(fetchTeamNorms()).rejects.toThrow(
      "Die Normen-Antwort enthält ungültige Einträge.",
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([{ id: "falsch" }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(fetchTeamNorms()).rejects.toThrow(
      "Die Normen-Antwort enthält ungültige Einträge.",
    );

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("Verbindung verloren"),
    );
    await expect(fetchTeamNorms()).rejects.toThrow("Verbindung verloren");

    const errorHtml = renderToStaticMarkup(
      <MemoryRouter>
        <TeamStats
          members={SAMPLE_MEMBERS}
          norms={[]}
          normsError={new Error("Datenbank defekt.")}
        />
      </MemoryRouter>,
    );
    expect(errorHtml).toContain("Normenstatistik nicht verfügbar");
    expect(errorHtml).toContain("Datenbank defekt.");
  });

  it("ordnet Normen per ID, Slug oder Namen dem richtigen Mitarbeiter zu", () => {
    const norms: TeamNorm[] = [
      ...SAMPLE_NORMS,
      {
        id: 11,
        number: 1102,
        part: 0,
        ibsoId: "IBSO 1102",
        seriesCode: 1100,
        title: "Nach Name zugeordnet",
        blueprintName: "",
        createdById: null,
        createdByName: "tom",
        createdBy: null,
      },
    ];

    expect(normsForMember(norms, SAMPLE_MEMBERS[0]).map((n) => n.id)).toEqual([
      10, 11,
    ]);
    expect(normsForMember(norms, SAMPLE_MEMBERS[1])).toEqual([]);
  });

  it("öffnet Direktlinks per URL-Anker, fällt bei unbekannten Ankern zurück und unterstützt Browser-Verlauf sowie Tastatursteuerung", async () => {
    const client = createSeededClient();

    const router = createMemoryRouter(
      [
        {
          path: "/profil/:slug",
          element: (
            <ProfileTabsProvider>
              <ProfileTabsFixture showPrivate={false} />
              <ProfilePage />
            </ProfileTabsProvider>
          ),
        },
      ],
      { initialEntries: ["/profil/tom#muenzkonto"] },
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={client}>
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </QueryClientProvider>,
        );
      });

      // 1. Direktlink #muenzkonto aktiviert sofort den Reiter Münzkonto
      const muenzTab = container.querySelector<HTMLButtonElement>(
        'button[role="tab"][id$="trigger-muenzkonto"]',
      );
      const normenTab = container.querySelector<HTMLButtonElement>(
        'button[role="tab"][id$="trigger-normen"]',
      );
      expect(muenzTab?.getAttribute("aria-selected")).toBe("true");
      expect(normenTab?.getAttribute("aria-selected")).toBe("false");
      expect(
        container.querySelector('[data-testid="tab-muenzkonto"]')?.textContent,
      ).toContain("Münzkonto-Inhalt für Tom");

      // 2. Wechsel auf Normen (inkl. mousedown + focus + erneutem Klick) legt nur genau einen History-Eintrag an
      await act(async () => {
        normenTab?.dispatchEvent(
          new MouseEvent("mousedown", { bubbles: true, button: 0 }),
        );
        normenTab?.focus();
        normenTab?.click();
      });
      expect(router.state.location.hash).toBe("#normen");
      expect(normenTab?.getAttribute("aria-selected")).toBe("true");

      // Erneuter Klick auf bereits aktiven Reiter #normen darf keinen zweiten Eintrag pushen
      await act(async () => {
        normenTab?.dispatchEvent(
          new MouseEvent("mousedown", { bubbles: true, button: 0 }),
        );
        normenTab?.click();
      });
      expect(router.state.location.hash).toBe("#normen");

      // 3. Ein einzelner Browser-Zurück-Schritt wechselt direkt zurück zu #muenzkonto
      await act(async () => {
        await router.navigate(-1);
      });
      expect(router.state.location.hash).toBe("#muenzkonto");
      expect(
        container
          .querySelector('button[role="tab"][id$="trigger-muenzkonto"]')
          ?.getAttribute("aria-selected"),
      ).toBe("true");

      await act(async () => {
        await router.navigate(1);
      });
      expect(router.state.location.hash).toBe("#normen");
      expect(
        container
          .querySelector('button[role="tab"][id$="trigger-normen"]')
          ?.getAttribute("aria-selected"),
      ).toBe("true");

      // 4. Ungültiger / ausgeblendeter Anker (#inventar) fällt sauber auf Normen zurück
      await act(async () => {
        await router.navigate("/profil/tom#inventar");
      });
      expect(
        container
          .querySelector('button[role="tab"][id$="trigger-normen"]')
          ?.getAttribute("aria-selected"),
      ).toBe("true");
      expect(container.textContent).toContain("Eisenplatten-Basismodul");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
