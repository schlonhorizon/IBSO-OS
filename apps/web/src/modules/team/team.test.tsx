// @vitest-environment jsdom
import type { TeamMember } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

import { ToastProvider } from "../../ui";
import { normsForMember, type TeamNorm } from "./api";
import { TeamNavMenu } from "./components/team-nav-menu";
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

  it("zeigt TeamPage sauber mit leerer Normen-Liste an, solange #5 nicht eingehängt ist", () => {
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
    expect(html).toContain("Noch keine Normen aus dem Normen-Modul vorhanden");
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
  });

  it("öffnet das Team-Menü mit allen Profilen und Alle-Mitarbeiter-Link", async () => {
    const client = createSeededClient();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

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
      button?.click();
    });

    expect(button?.getAttribute("aria-expanded")).toBe("true");
    const links = Array.from(container.querySelectorAll("a")).map((link) => ({
      href: link.getAttribute("href"),
      text: link.textContent,
    }));
    expect(links).toEqual([
      { href: "/team", text: "Alle Mitarbeiter" },
      { href: "/profil/tom", text: "Tom" },
      { href: "/profil/rudolf", text: "Rudolf der SchneemannSpaß" },
    ]);

    await act(async () => {
      root.unmount();
    });
    container.remove();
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
});
