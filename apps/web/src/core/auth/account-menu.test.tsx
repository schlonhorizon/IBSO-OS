// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ToastProvider } from "../../ui";
import { AccountMenu } from "./account-menu";

describe("AccountMenu", () => {
  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("öffnet das Profilmenü und navigiert über „Mein Profil“ zu /profil/<slug>", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const queryClient = new QueryClient();

    try {
      act(() => {
        root.render(
          <MemoryRouter initialEntries={["/"]}>
            <QueryClientProvider client={queryClient}>
              <ToastProvider>
                <AccountMenu
                  profile={{
                    id: 1,
                    slug: "grill",
                    name: "Grill",
                    photo: "/team/grill.jpg",
                    skin: "standard",
                    isAdmin: false,
                    pinMustChange: false,
                  }}
                  onLogout={async () => {}}
                  onSwitch={async () => {}}
                  onPinChanged={() => {}}
                  onSessionRevoked={async () => {}}
                />
                <Routes>
                  <Route path="/" element={<div>Startseite</div>} />
                  <Route
                    path="/profil/:slug"
                    element={<div data-testid="profil-ziel">Profilseite</div>}
                  />
                </Routes>
              </ToastProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });

      const trigger = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Benutzerkonto: Grill"]',
      );
      expect(trigger).not.toBeNull();

      act(() => {
        trigger?.click();
      });

      const dialog = document.body.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();

      const profileLink = dialog?.querySelector<HTMLAnchorElement>(
        'a[href="/profil/grill"]',
      );
      expect(profileLink).not.toBeNull();
      expect(profileLink?.textContent).toBe("Mein Profil");
      expect(dialog?.textContent).toContain("Benutzer wechseln");
      expect(dialog?.textContent).toContain("Abmelden");

      act(() => {
        profileLink?.click();
      });

      expect(
        container.querySelector('[data-testid="profil-ziel"]')?.textContent,
      ).toBe("Profilseite");
      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
