// @vitest-environment jsdom
import {
  FEED_REACTION_TYPES,
  type FeedActivityItem,
  type FeedNormRef,
  type FeedPostsResponse,
  type FeedProfile,
  type FeedReactionSummary,
  type FeedThread,
  type SessionProfile,
} from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

import { sessionQueryKey } from "../../core/auth/gate";
import { FeedActionContext } from "../../core/feed-action";
import { ToastProvider } from "../../ui";
import { feedKeys } from "./api";
import { PostComposer } from "./components/post-composer";
import { PostItem } from "./components/post-item";
import { ReactionBar } from "./components/reaction-bar";
import { FeedPage } from "./routes/feed-page";
import { ThreadPage } from "./routes/thread-page";

const SAMPLE_PROFILES: FeedProfile[] = [
  {
    id: 1,
    slug: "tom",
    name: "Tom",
    photo: "/team/tom.jpg",
    isAdmin: false,
    isFun: false,
  },
  {
    id: 2,
    slug: "grill",
    name: "Grill",
    photo: "/team/grill.jpg",
    isAdmin: false,
    isFun: false,
  },
  {
    id: 3,
    slug: "schlon",
    name: "Schlon",
    photo: "/team/schlon.jpg",
    isAdmin: true,
    isFun: false,
  },
];

const SAMPLE_NORMS: FeedNormRef[] = [
  {
    id: 42,
    number: 1101,
    part: 0,
    ibsoId: "IBSO 1101",
    title: "Eisenplatten-Basismodul",
  },
];

function emptyReactions(): FeedReactionSummary[] {
  return FEED_REACTION_TYPES.map((type) => ({
    type,
    count: 0,
    reactedByMe: false,
    reactors: [],
  }));
}

const SAMPLE_THREADS: FeedThread[] = [
  {
    id: 10,
    parentId: null,
    body: "Hallo @Schlon, schau in #1101 und #9999! <script>alert(1)</script>",
    createdAt: "2026-12-07T12:00:00.000Z",
    editedAt: "2026-12-07T12:05:00.000Z",
    author: SAMPLE_PROFILES[0],
    replyToAuthor: null,
    mentions: [{ id: 3, slug: "schlon", name: "Schlon" }],
    reactions: [
      {
        type: "normgerecht",
        count: 2,
        reactedByMe: true,
        reactors: [
          { id: 1, slug: "tom", name: "Tom" },
          { id: 3, slug: "schlon", name: "Schlon" },
        ],
      },
      { type: "abweichung", count: 0, reactedByMe: false, reactors: [] },
    ],
    replies: [
      {
        id: 11,
        parentId: 10,
        body: "Wird sofort geprüft @Tom!",
        createdAt: "2026-12-07T12:10:00.000Z",
        editedAt: null,
        author: SAMPLE_PROFILES[2],
        replyToAuthor: null,
        mentions: [{ id: 1, slug: "tom", name: "Tom" }],
        reactions: emptyReactions(),
      },
    ],
  },
];

const SAMPLE_ACTIVITY: FeedActivityItem[] = [
  {
    id: 501,
    type: "norm.created",
    category: "norm",
    categoryLabel: "Norm",
    summary: "hat die Norm IBSO 1101 „<img src=x onerror=alert(1)>“ angelegt.",
    targetLabel: "IBSO 1101",
    targetPath: "/norm/42",
    actor: SAMPLE_PROFILES[0],
    createdAt: "2026-12-07T11:30:00.000Z",
  },
];

function createSeededClient(session: SessionProfile | null) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
  client.setQueryData(sessionQueryKey, session);
  const postsPayload: FeedPostsResponse = {
    threads: SAMPLE_THREADS,
    profiles: SAMPLE_PROFILES,
  };
  client.setQueryData(feedKeys.posts, postsPayload);
  client.setQueryData(feedKeys.thread(10), SAMPLE_THREADS[0]);
  client.setQueryData(feedKeys.activity, { items: SAMPLE_ACTIVITY });
  client.setQueryData(feedKeys.norms, SAMPLE_NORMS);
  return client;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Modul Feed", () => {
  it("rendert Menschen-Feed mit @Erwähnung, #Norm-Link, bearbeitet-Kennzeichnung, Reaktionen und sicherer Maskierung", () => {
    const tomSession: SessionProfile = {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isAdmin: false,
      pinMustChange: false,
    };
    const client = createSeededClient(tomSession);
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <FeedPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Feed");
    expect(html).toContain("Beiträge");
    expect(html).toContain("Meldungen");
    // Kein Bild-Upload (nur Text)
    expect(html).not.toContain('type="file"');
    // @Erwähnung verlinkt aufs Profil
    expect(html).toContain('href="/profil/schlon"');
    expect(html).toContain("@Schlon");
    // #1101 verlinkt direkt auf /norm/42, #9999 auf Verzeichnis-Fallback
    expect(html).toContain('href="/norm/42"');
    expect(html).toContain("#1101");
    expect(html).toContain('href="/verzeichnis?q=9999"');
    // Maskierung von HTML/Script
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    // Bearbeitet-Kennzeichnung & die 2 Daumen-Reaktionen (Normgerecht / Nicht konform)
    expect(html).toContain("bearbeitet");
    expect(html).toContain("Normgerecht");
    expect(html).toContain("Nicht konform");
    expect(html).not.toContain("Abweichung gemeldet");
    expect(html).not.toContain("Spaghetti");
    expect(html).not.toContain("Rudolf schmilzt");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="Normgerecht (2)"');
    expect(html).toContain('aria-label="Nicht konform"');
    // Antwort-Button vorhanden
    expect(html).toContain("Antworten");
    // Tom ist Autor von Beitrag 10, aber nicht von Antwort 11 -> genau 1 Beitragsmenü
    expect(html.match(/aria-label="Beitragsmenü"/g)).toHaveLength(1);
    // Antwort im Diskussionsfaden
    expect(html).toContain("1 Antwort");
    expect(html).toContain("Wird sofort geprüft");
    // Automatische Meldungen erscheinen NICHT im Menschen-Feed
    expect(html).not.toContain("Automatische Meldungen");
    expect(html).not.toContain("Ereignisprotokoll");
  });

  it("zeigt das Beitragsmenü nur für Autor und Admin, nicht für fremde Nicht-Admins", () => {
    const grillSession: SessionProfile = {
      id: 2,
      slug: "grill",
      name: "Grill",
      photo: "/team/grill.jpg",
      isAdmin: false,
      pinMustChange: false,
    };
    const grillHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed"]}>
        <QueryClientProvider client={createSeededClient(grillSession)}>
          <ToastProvider>
            <FeedPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(grillHtml).not.toContain('aria-label="Beitragsmenü"');

    const adminSession: SessionProfile = {
      id: 3,
      slug: "schlon",
      name: "Schlon",
      photo: "/team/schlon.jpg",
      isAdmin: true,
      pinMustChange: false,
    };
    const adminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed"]}>
        <QueryClientProvider client={createSeededClient(adminSession)}>
          <ToastProvider>
            <FeedPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    // Admin sieht das Beitragsmenü sowohl am Hauptbeitrag als auch an der Antwort
    expect(adminHtml.match(/aria-label="Beitragsmenü"/g)).toHaveLength(2);
  });

  it("rendert den Reiter für automatische Meldungen getrennt vom Menschen-Feed und maskiert Daten", () => {
    const tomSession: SessionProfile = {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isAdmin: false,
      pinMustChange: false,
    };
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed?reiter=meldungen"]}>
        <QueryClientProvider client={createSeededClient(tomSession)}>
          <ToastProvider>
            <FeedPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Automatische Meldungen");
    expect(html).toContain("Ereignisprotokoll");
    expect(html).toContain("IBSO 1101");
    expect(html).toContain('href="/norm/42"');
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    // Kein Menschen-Composer im Systemmeldungen-Reiter
    expect(html).not.toContain("Veröffentlichen");
    expect(html).not.toContain("Hallo @Schlon");
    // Normale Nutzer sehen kein Meldungsmenü zum Löschen
    expect(html).not.toContain('aria-label="Meldungsmenü"');

    // Admin sieht im Reiter „Meldungen“ das Drei-Punkte-Menü an jedem Eintrag
    const schlonSession: SessionProfile = {
      id: 2,
      slug: "schlon",
      name: "Schlon",
      photo: "/team/schlon.jpg",
      isAdmin: true,
      pinMustChange: false,
    };
    const adminHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed?reiter=meldungen"]}>
        <QueryClientProvider client={createSeededClient(schlonSession)}>
          <ToastProvider>
            <FeedPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(adminHtml.match(/aria-label="Meldungsmenü"/g)).toHaveLength(1);
  });

  it("rendert ThreadPage für einen einzelnen Diskussionsfaden", () => {
    const tomSession: SessionProfile = {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isAdmin: false,
      pinMustChange: false,
    };
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/feed/10"]}>
        <QueryClientProvider client={createSeededClient(tomSession)}>
          <ToastProvider>
            <Routes>
              <Route path="/feed/:id" element={<ThreadPage />} />
            </Routes>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Diskussionsfaden");
    expect(html).toContain("Zurück zum Feed");
    expect(html).toContain("Wird sofort geprüft");
  });

  it("zeigt deutsche Fehlermeldung bei 141 Zeichen und blockiert das Absenden", async () => {
    const onSubmit = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <PostComposer
            label="Neuer Beitrag"
            placeholder="Text"
            submitLabel="Veröffentlichen"
            onSubmit={onSubmit}
          />,
        );
      });

      const textarea = container.querySelector("textarea");
      const form = container.querySelector("form");
      expect(textarea).not.toBeNull();
      expect(form).not.toBeNull();

      // 141 Zeichen setzen
      const nativeSetter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      await act(async () => {
        nativeSetter?.call(textarea, "A".repeat(141));
        textarea?.dispatchEvent(new Event("input", { bubbles: true }));
      });

      expect(container.textContent).toContain("141 / 140 Zeichen");
      expect(container.textContent).toContain(
        "Ein Beitrag darf höchstens 140 Zeichen lang sein.",
      );

      await act(async () => {
        form?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
      });
      expect(onSubmit).not.toHaveBeenCalled();

      // 140 Zeichen sind zulässig
      const validText = "B".repeat(140);
      await act(async () => {
        nativeSetter?.call(textarea, validText);
        textarea?.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        form?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
      });
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(validText);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("rendert zwei Daumen-Reaktionen mit Tooltip, aria-pressed und Klick-Umschaltung", async () => {
    const onToggle = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <ReactionBar
            reactions={[
              {
                type: "normgerecht",
                count: 2,
                reactedByMe: true,
                reactors: [
                  { id: 1, slug: "tom", name: "Tom" },
                  { id: 3, slug: "schlon", name: "Schlon" },
                ],
              },
              {
                type: "abweichung",
                count: 1,
                reactedByMe: false,
                reactors: [{ id: 2, slug: "grill", name: "Grill" }],
              },
            ]}
            onToggle={onToggle}
          />,
        );
      });

      const buttons = Array.from(container.querySelectorAll("button"));
      expect(buttons).toHaveLength(2);

      const upBtn = buttons[0];
      const downBtn = buttons[1];
      expect(upBtn?.getAttribute("aria-pressed")).toBe("true");
      expect(upBtn?.getAttribute("aria-label")).toBe("Normgerecht (2)");
      expect(upBtn?.getAttribute("title")).toBe("Normgerecht: Tom, Schlon");
      expect(upBtn?.textContent).toBe("2");

      expect(downBtn?.getAttribute("aria-pressed")).toBe("false");
      expect(downBtn?.getAttribute("aria-label")).toBe("Nicht konform (1)");
      expect(downBtn?.getAttribute("title")).toBe("Nicht konform: Grill");
      expect(downBtn?.textContent).toBe("1");

      await act(async () => {
        upBtn?.click();
        downBtn?.click();
      });
      expect(onToggle).toHaveBeenNthCalledWith(1, "normgerecht");
      expect(onToggle).toHaveBeenNthCalledWith(2, "abweichung");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("öffnet das Drei-Punkte-Menü per Tastatur, hebt Löschen rot hervor und gibt Fokus bei Esc zurück", async () => {
    const tomSession: SessionProfile = {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isAdmin: false,
      pinMustChange: false,
    };
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter>
            <QueryClientProvider client={createSeededClient(tomSession)}>
              <ToastProvider>
                <PostItem
                  post={SAMPLE_THREADS[0]}
                  currentProfile={tomSession}
                  profiles={SAMPLE_PROFILES}
                  norms={SAMPLE_NORMS}
                />
              </ToastProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });

      const trigger = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Beitragsmenü"]',
      );
      expect(trigger).not.toBeNull();
      trigger?.focus();

      // Radix DropdownMenu öffnet auf PointerDown (oder Enter/ArrowDown)
      await act(async () => {
        trigger?.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            pointerType: "mouse",
          }),
        );
      });

      const items = Array.from(
        document.body.querySelectorAll('[role="menuitem"]'),
      );
      expect(items.map((el) => el.textContent)).toEqual([
        "Bearbeiten",
        "Löschen",
      ]);
      expect(items[1]?.className).toContain("text-danger");

      // Esc schließt das Menü und gibt den Fokus an den Menüknopf zurück
      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });

      expect(document.body.querySelectorAll('[role="menuitem"]')).toHaveLength(
        0,
      );
      expect(document.activeElement).toBe(trigger);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("zeigt Überweisungshinweise am Beitrag und übergibt Entwürfe über FeedActionContext", async () => {
    const tomSession: SessionProfile = {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isAdmin: false,
      pinMustChange: false,
    };

    const noticeHtml = renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={createSeededClient(tomSession)}>
          <ToastProvider>
            <PostItem
              post={{
                ...SAMPLE_THREADS[0],
                notice: {
                  kind: "success",
                  message: "20 Coins an Grill überwiesen.",
                },
              }}
              currentProfile={tomSession}
              profiles={SAMPLE_PROFILES}
              norms={SAMPLE_NORMS}
            />
            <PostItem
              post={{
                ...SAMPLE_THREADS[0],
                id: 99,
                notice: {
                  kind: "error",
                  message: "Empfänger @unbekannt ist unbekannt.",
                },
              }}
              currentProfile={tomSession}
              profiles={SAMPLE_PROFILES}
              norms={SAMPLE_NORMS}
            />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(noticeHtml).toContain(
      "Überweisung bestätigt · 20 Coins an Grill überwiesen.",
    );
    expect(noticeHtml).toContain(
      "Überweisung fehlgeschlagen · Empfänger @unbekannt ist unbekannt.",
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter>
            <QueryClientProvider client={createSeededClient(tomSession)}>
              <ToastProvider>
                <FeedActionContext.Provider
                  value={({ preferredSlug, onDraft, disabled }) => (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onDraft(`@${preferredSlug ?? "grill"} +12 Coins`)
                      }
                    >
                      Test-Aktion
                    </button>
                  )}
                >
                  <PostItem
                    post={{
                      ...SAMPLE_THREADS[0],
                      author: SAMPLE_PROFILES[1],
                    }}
                    currentProfile={tomSession}
                    profiles={SAMPLE_PROFILES}
                    norms={SAMPLE_NORMS}
                  />
                </FeedActionContext.Provider>
              </ToastProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });

      const actionBtn = Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent === "Test-Aktion",
      );
      expect(actionBtn).toBeDefined();

      await act(async () => {
        actionBtn?.click();
      });

      const textarea = container.querySelector("textarea");
      expect(textarea?.value).toBe("@grill +12 Coins");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
