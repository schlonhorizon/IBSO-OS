// @vitest-environment jsdom
import type { Werk, WerkRecipe } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlannerPage } from "./planner-page";
import { PlansPanel } from "./plans-panel";

const ironPlate = "Desc_IronPlate_C";
const progress = {
  recipeIds: ["Recipe_IronPlate_C", "Recipe_IngotIron_C"],
  buildingIds: [
    "Build_MinerMk1_C",
    "Build_ConstructorMk1_C",
    "Build_SmelterMk1_C",
  ],
};
const input = {
  version: 2,
  mode: "targets",
  targets: [{ itemId: ironPlate, perMinute: 20 }],
  recipeChoices: {},
  modifiers: { stages: {} },
  sources: [
    {
      itemId: "Desc_OreIron_C",
      extractorId: "Build_MinerMk1_C",
      purity: "normal",
      count: 4,
      clock: 1,
    },
  ],
  existingInputs: [],
};
const totals = {
  status: "complete",
  delivered: { [ironPlate]: 20 },
  rawMaterials: {},
  byproducts: {},
  surplus: {},
  shortfall: {},
  unusedInputs: {},
  powerMw: { min: 4, max: 4 },
  powerShards: 0,
  somersloops: 0,
  machineCount: 3,
};
const savedPlan = (id: number, name: string) => ({
  id,
  name,
  createdBy: 1,
  creatorName: "Tom",
  createdAt: "2026-12-08T10:00:00.000Z",
  input,
  progress,
  totals,
});

const werk = (id: number, name: string): Werk => ({
  id,
  name,
  description: "",
  status: "in_betrieb",
  responsible: null,
  imageUrl: null,
  createdBy: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  archivedAt: null,
});

function recipe(
  werkId: number,
  overrides: Partial<WerkRecipe> = {},
): WerkRecipe {
  return {
    werkId,
    mode: "simple",
    plan: null,
    power: { consumptionMw: 0, generationMw: 30 },
    inputs: [],
    deliveries: [],
    outputs: [],
    orphanDeliveries: [],
    ...overrides,
  };
}

interface Call {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

class Reply {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown) {
    this.status = status;
    this.body = body;
  }
}
const reply = (status: number, body: unknown) => new Reply(status, body);

/** Ein Server aus Handlern: `METHOD /pfad` → Antwort. Merkt sich alle Aufrufe. */
function stubServer(handlers: Record<string, (call: Call) => unknown>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        request instanceof Request ? request.url : String(request),
        "http://localhost",
      );
      const method = (
        init?.method ?? (request instanceof Request ? request.method : "GET")
      ).toUpperCase();
      const raw =
        typeof init?.body === "string"
          ? init.body
          : request instanceof Request
            ? await request.text()
            : "";
      const call: Call = {
        method,
        path: url.pathname,
        body: raw ? JSON.parse(raw) : undefined,
      };
      calls.push(call);
      const handler = handlers[`${method} ${url.pathname}`];
      if (!handler) {
        return Response.json(
          { error: { code: "not_stubbed", message: "Nicht gestubbt." } },
          { status: 404 },
        );
      }
      const answer = handler(call);
      return answer instanceof Reply
        ? Response.json(answer.body, { status: answer.status })
        : Response.json(answer);
    }),
  );
  return {
    calls,
    find: (method: string, path: string) =>
      calls.filter((call) => call.method === method && call.path === path),
  };
}

const baseHandlers = {
  "GET /api/planer/progress": () => ({ entries: [], lastUpload: null }),
  "GET /api/spielstand/saves": () => ({ saves: [] }),
  "GET /api/werke/3": () => werk(3, "Eisenwerk"),
  "GET /api/werke/3/rezept": () => recipe(3),
  "GET /api/werke": () => [werk(3, "Eisenwerk")],
  "GET /api/planer/plans/7": () => ({ plan: savedPlan(7, "Eisenplatten") }),
};

// jsdom kennt diese Browser-Funktionen nicht, Radix Select braucht sie.
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

let mounted: { unmount: () => void } | undefined;
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.unstubAllGlobals();
});

async function mount(ui: React.ReactNode, route = "/planer") {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[route]}>
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </MemoryRouter>,
    );
  });
  const view = {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
  mounted = view;
  return view;
}

async function settle(times = 6) {
  for (let index = 0; index < times; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

const body = () => document.body;
function button(name: string | RegExp, root: ParentNode = document.body) {
  const found = [...root.querySelectorAll("button")].find((entry) =>
    typeof name === "string"
      ? entry.textContent === name
      : name.test(entry.textContent ?? ""),
  );
  if (!found) throw new Error(`Knopf „${name}“ fehlt.`);
  return found;
}
async function click(element: Element) {
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}
const dialog = (name: string) =>
  document
    .querySelector<HTMLElement>(`[role="dialog"]`)
    ?.textContent?.includes(name)
    ? document.querySelector<HTMLElement>(`[role="dialog"]`)
    : null;

describe("Werk-Kontext im Planer", () => {
  it("zeigt die Hinweisleiste und lädt die angehängte Planung in den Rechner", async () => {
    stubServer(baseHandlers);
    const view = await mount(<PlannerPage />, "/planer?werk=3&plan=7");
    await settle();
    expect(
      view.container.querySelector('[aria-label="Werk-Kontext"]')?.textContent,
    ).toContain("Planung für Werk „Eisenwerk“");
    expect(
      view.container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent?.trim(),
    ).toBe("Rechner");
    expect(view.container.textContent).toContain("Eisenplatten");
    expect(view.container.textContent).toContain("Vollständig");
    // Im Werk-Kontext heißt der Speicherknopf anders, „An Werk hängen“ entfällt.
    expect(button("Im Werk speichern")).toBeTruthy();
    expect(() => button("Plan speichern")).toThrow();
    const links = [...view.container.querySelectorAll("a")].map((link) =>
      link.getAttribute("href"),
    );
    expect(links).toEqual(expect.arrayContaining(["/werke/3", "/planer"]));
  });

  it("öffnet ohne Kontext keine Leiste und bietet „Plan speichern“", async () => {
    stubServer(baseHandlers);
    const view = await mount(<PlannerPage />, "/planer");
    await settle();
    expect(
      view.container.querySelector('[aria-label="Werk-Kontext"]'),
    ).toBeNull();
    expect(
      view.container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent?.trim(),
    ).toBe("Fortschritt");
  });

  it("meldet ein unbekanntes Werk und plant ohne Werk weiter", async () => {
    stubServer({
      ...baseHandlers,
      "GET /api/werke/9": () =>
        reply(404, {
          error: { code: "werk_not_found", message: "Werk nicht gefunden." },
        }),
      "GET /api/werke/9/rezept": () =>
        reply(404, {
          error: { code: "werk_not_found", message: "Werk nicht gefunden." },
        }),
    });
    const view = await mount(<PlannerPage />, "/planer?werk=9");
    await settle();
    const bar = view.container.querySelector('[aria-label="Werk-Kontext"]');
    expect(bar?.querySelector('[role="alert"]')?.textContent).toContain(
      "Werk nicht gefunden.",
    );
    expect(bar?.textContent).toContain("Ohne Werk planen");
    expect(() => button("Im Werk speichern")).toThrow();
  });

  it("speichert einen angehängten Plan neu, überträgt ihn und zeigt Warnungen", async () => {
    const server = stubServer({
      ...baseHandlers,
      "GET /api/werke/3/rezept": () =>
        recipe(3, {
          mode: "plan",
          plan: {
            id: 7,
            title: "Eisenplatten",
            stages: [],
            syncedAt: "2026-12-08T10:00:00.000Z",
          },
        }),
      "PUT /api/planer/plans/7": ({ body: json }) => ({
        plan: {
          ...savedPlan(7, String(json?.name)),
        },
      }),
      "PUT /api/werke/3/plan": () => ({
        werkId: 3,
        mode: "plan",
        planId: 7,
        syncedAt: "2026-12-10T10:00:00.000Z",
        warnings: [
          {
            status: "ueberbucht",
            message: "Eisenplatten sind überbucht.",
          },
        ],
      }),
    });
    const view = await mount(<PlannerPage />, "/planer?werk=3&plan=7");
    await settle();
    await click(button("Im Werk speichern"));
    const open = dialog("Im Werk speichern");
    expect(open).not.toBeNull();
    const name = open?.querySelector("input") as HTMLInputElement;
    expect(name.value).toBe("Eisenplatten");
    await click(button("Speichern", open as HTMLElement));

    // Angehängte Planung wird geändert, nicht neu angelegt.
    expect(server.find("POST", "/api/planer/plans")).toHaveLength(0);
    const update = server.find("PUT", "/api/planer/plans/7");
    expect(update).toHaveLength(1);
    expect(update[0].body).toMatchObject({
      name: "Eisenplatten",
      input: { targets: [{ itemId: ironPlate, perMinute: 20 }] },
    });
    const transfer = server.find("PUT", "/api/werke/3/plan");
    expect(transfer).toHaveLength(1);
    expect(transfer[0].body).toMatchObject({
      planId: 7,
      title: "Eisenplatten",
      outputs: [{ product: ironPlate, rate: 20, byproduct: false }],
      inputs: [{ product: "Desc_OreIron_C" }],
      deliveries: [],
      // Erzeugung bleibt, der Verbrauch kommt aus der Berechnung.
      power: { generationMw: 30 },
    });
    expect(
      ((transfer[0].body?.stages ?? []) as unknown[]).length,
    ).toBeGreaterThanOrEqual(2);
    const bar = view.container.querySelector('[aria-label="Werk-Kontext"]');
    expect(bar?.textContent).toContain(
      "„Eisenplatten“ ist im Werk gespeichert.",
    );
    expect(bar?.textContent).toContain("Eisenplatten sind überbucht.");
  });

  it("legt einen fremden Plan als eigene Kopie an und ändert diese beim zweiten Speichern", async () => {
    const server = stubServer({
      ...baseHandlers,
      "PUT /api/planer/plans/7": () =>
        reply(403, {
          error: {
            code: "plan_update_forbidden",
            message: "Nur der Ersteller darf diesen Plan ändern.",
          },
        }),
      "POST /api/planer/plans": ({ body: json }) =>
        reply(201, { plan: savedPlan(11, String(json?.name)) }),
      "PUT /api/planer/plans/11": ({ body: json }) => ({
        plan: savedPlan(11, String(json?.name)),
      }),
      "PUT /api/werke/3/plan": ({ body: json }) => ({
        werkId: 3,
        mode: "plan",
        planId: json?.planId,
        syncedAt: "2026-12-10T10:00:00.000Z",
        warnings: [],
      }),
    });
    const view = await mount(<PlannerPage />, "/planer?werk=3&plan=7");
    await settle();
    await click(button("Im Werk speichern"));
    await click(
      button("Speichern", dialog("Im Werk speichern") as HTMLElement),
    );
    expect(server.find("PUT", "/api/planer/plans/7")).toHaveLength(1);
    expect(server.find("POST", "/api/planer/plans")).toHaveLength(1);
    expect(server.find("PUT", "/api/werke/3/plan")[0].body).toMatchObject({
      planId: 11,
    });
    expect(
      view.container.querySelector('[aria-label="Werk-Kontext"]')?.textContent,
    ).toContain("als eigene Kopie angelegt");

    // Die Kopie gehört dem Profil: Jetzt wird sie geändert, nicht neu angelegt.
    await click(button("Im Werk speichern"));
    await click(
      button("Speichern", dialog("Im Werk speichern") as HTMLElement),
    );
    expect(server.find("PUT", "/api/planer/plans/11")).toHaveLength(1);
    expect(server.find("POST", "/api/planer/plans")).toHaveLength(1);
    expect(server.find("PUT", "/api/werke/3/plan")).toHaveLength(2);
  });

  it("zeigt einen Fehler der Übertragung im Dialog und ändert den Plan beim erneuten Versuch", async () => {
    let attempts = 0;
    const server = stubServer({
      ...baseHandlers,
      "PUT /api/planer/plans/7": ({ body: json }) => ({
        plan: savedPlan(7, String(json?.name)),
      }),
      "PUT /api/werke/3/plan": () => {
        attempts += 1;
        return attempts === 1
          ? reply(400, {
              error: {
                code: "supplier_not_found",
                message: "Das liefernde Werk existiert nicht.",
              },
            })
          : {
              werkId: 3,
              mode: "plan",
              planId: 7,
              syncedAt: "2026-12-10T10:00:00.000Z",
              warnings: [],
            };
      },
    });
    const view = await mount(<PlannerPage />, "/planer?werk=3&plan=7");
    await settle();
    await click(button("Im Werk speichern"));
    const open = dialog("Im Werk speichern") as HTMLElement;
    await click(button("Speichern", open));
    expect(open.querySelector('[role="alert"]')?.textContent).toContain(
      "ist gespeichert, konnte aber nicht ans Werk übertragen werden: Das liefernde Werk existiert nicht.",
    );
    expect(
      view.container.querySelector('[aria-label="Werk-Kontext"]')?.textContent,
    ).not.toContain("ist im Werk gespeichert");
    await click(button("Speichern", open));
    expect(server.find("PUT", "/api/planer/plans/7")).toHaveLength(2);
    expect(server.find("POST", "/api/planer/plans")).toHaveLength(0);
    expect(server.find("PUT", "/api/werke/3/plan")).toHaveLength(2);
    expect(
      view.container.querySelector('[aria-label="Werk-Kontext"]')?.textContent,
    ).toContain("ist im Werk gespeichert");
  });
});

describe("Plan an Werk hängen", () => {
  const plansList = {
    plans: [
      {
        id: 7,
        name: "Eisenplatten",
        createdBy: 1,
        creatorName: "Tom",
        createdAt: "2026-12-08T10:00:00.000Z",
        totals,
        canDelete: true,
      },
    ],
  };
  const lists = {
    "GET /api/planer/plans": () => plansList,
    "GET /api/planer/plans/7": () => ({ plan: savedPlan(7, "Eisenplatten") }),
    "GET /api/werke": () => [werk(3, "Eisenwerk"), werk(4, "Stahlwerk")],
    "GET /api/werke/3/rezept": () =>
      recipe(3, {
        outputs: [
          {
            id: 1,
            product: ironPlate,
            productName: "Eisenplatte",
            unit: "items",
            rate: 10,
            byproduct: false,
            reserve: 0,
            planned: 0,
            free: 10,
            status: "ok",
            deliveries: [],
          },
        ],
      }),
    "GET /api/werke/4/rezept": () => recipe(4),
  };

  it("legt ein neues Werk an und überträgt die Planung", async () => {
    const server = stubServer({
      ...lists,
      "POST /api/werke": ({ body: json }) =>
        reply(201, werk(9, String(json?.name))),
      "PUT /api/werke/9/plan": () => ({
        werkId: 9,
        mode: "plan",
        planId: 7,
        syncedAt: "2026-12-10T10:00:00.000Z",
        warnings: [],
      }),
    });
    await mount(<PlansPanel notice="" onNotice={() => {}} onOpen={() => {}} />);
    await settle();
    await click(button("An Werk hängen"));
    const open = dialog("An Werk hängen") as HTMLElement;
    const name = open.querySelector("input") as HTMLInputElement;
    expect(name.value).toBe("Eisenplatten");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(name, "Neues Eisenwerk");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(button("An Werk hängen", open));
    expect(server.find("POST", "/api/werke")[0].body).toMatchObject({
      name: "Neues Eisenwerk",
    });
    expect(server.find("PUT", "/api/werke/9/plan")[0].body).toMatchObject({
      planId: 7,
      title: "Eisenplatten",
      outputs: [{ product: ironPlate, rate: 20 }],
    });
    const done = dialog("hängt jetzt") as HTMLElement;
    expect(done.textContent).toContain(
      "„Eisenplatten“ hängt jetzt am Werk „Neues Eisenwerk“ (neu angelegt).",
    );
    expect(done.querySelector('a[href="/werke/9"]')).not.toBeNull();
  });

  it("fragt vor dem Ersetzen eines bestehenden Rezepts nach", async () => {
    const server = stubServer({
      ...lists,
      "PUT /api/werke/3/plan": () => ({
        werkId: 3,
        mode: "plan",
        planId: 7,
        syncedAt: "2026-12-10T10:00:00.000Z",
        warnings: [{ status: "reserve", message: "Reserve angegriffen." }],
      }),
    });
    await mount(<PlansPanel notice="" onNotice={() => {}} onOpen={() => {}} />);
    await settle();
    await click(button("An Werk hängen"));
    const open = dialog("An Werk hängen") as HTMLElement;
    await click(open.querySelector('[role="combobox"]') as Element);
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (entry) => entry.textContent === "Eisenwerk",
    );
    expect(option).toBeTruthy();
    await click(option as Element);
    expect(open.textContent).toContain("sein einfaches Rezept");
    await click(button("An Werk hängen", open));
    // Rückfrage statt Übertragung.
    expect(server.find("PUT", "/api/werke/3/plan")).toHaveLength(0);
    expect(open.textContent).toContain("hat bereits sein einfaches Rezept");
    await click(button("Zurück", open));
    expect(server.find("PUT", "/api/werke/3/plan")).toHaveLength(0);
    await click(button("An Werk hängen", open));
    await click(button("Rezept ersetzen", open));
    const sent = server.find("PUT", "/api/werke/3/plan");
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({
      planId: 7,
      power: { generationMw: 30 },
    });
    expect(dialog("hängt jetzt")?.textContent).toContain(
      "Reserve angegriffen.",
    );
  });

  it("ersetzt ein Werk ohne Rezept ohne Rückfrage", async () => {
    const server = stubServer({
      ...lists,
      "PUT /api/werke/4/plan": () => ({
        werkId: 4,
        mode: "plan",
        planId: 7,
        syncedAt: "2026-12-10T10:00:00.000Z",
        warnings: [],
      }),
    });
    await mount(<PlansPanel notice="" onNotice={() => {}} onOpen={() => {}} />);
    await settle();
    await click(button("An Werk hängen"));
    const open = dialog("An Werk hängen") as HTMLElement;
    await click(open.querySelector('[role="combobox"]') as Element);
    await click(
      [...document.querySelectorAll('[role="option"]')].find(
        (entry) => entry.textContent === "Stahlwerk",
      ) as Element,
    );
    await click(button("An Werk hängen", open));
    expect(server.find("PUT", "/api/werke/4/plan")).toHaveLength(1);
    expect(dialog("hängt jetzt")).not.toBeNull();
  });

  it("löst beim Löschen eines angehängten Plans erst die Verknüpfung", async () => {
    const order: string[] = [];
    const server = stubServer({
      ...lists,
      "GET /api/werke/3/rezept": () =>
        recipe(3, {
          mode: "plan",
          plan: {
            id: 7,
            title: "Eisenplatten",
            stages: [],
            syncedAt: "2026-12-08T10:00:00.000Z",
          },
        }),
      "DELETE /api/werke/3/plan": () => {
        order.push("unlink");
        return recipe(3);
      },
      "DELETE /api/planer/plans/7": () => {
        order.push("delete");
        return { id: 7 };
      },
    });
    const notices: string[] = [];
    const view = await mount(
      <PlansPanel
        notice=""
        onNotice={(text) => notices.push(text)}
        onOpen={() => {}}
      />,
    );
    await settle();
    expect(view.container.textContent).toContain("Am Werk");
    expect(
      view.container.querySelector('a[href="/werke/3"]')?.textContent,
    ).toBe("Eisenwerk");
    await click(button("Löschen"));
    const open = dialog("Plan löschen?") as HTMLElement;
    expect(open.textContent).toContain("hängt am Werk „Eisenwerk“");
    // Die Rückfrage steht, bevor irgendetwas gelöscht wird.
    expect(order).toEqual([]);
    await click(button("Plan löschen", open));
    expect(order).toEqual(["unlink", "delete"]);
    expect(server.find("DELETE", "/api/werke/4/plan")).toHaveLength(0);
    expect(notices).toContain("„Eisenplatten“ wurde gelöscht.");
  });

  it("löscht einen nicht angehängten Plan, ohne ein Werk anzufassen", async () => {
    const server = stubServer({
      ...lists,
      "DELETE /api/planer/plans/7": () => ({ id: 7 }),
    });
    await mount(<PlansPanel notice="" onNotice={() => {}} onOpen={() => {}} />);
    await settle();
    await click(button("Löschen"));
    const open = dialog("Plan löschen?") as HTMLElement;
    expect(open.textContent).not.toContain("hängt am Werk");
    await click(button("Plan löschen", open));
    expect(
      server.calls.filter(
        ({ method, path }) =>
          method === "DELETE" && path.startsWith("/api/werke"),
      ),
    ).toHaveLength(0);
    expect(server.find("DELETE", "/api/planer/plans/7")).toHaveLength(1);
  });

  it("blendet „An Werk hängen“ im Werk-Kontext aus", async () => {
    stubServer(lists);
    const view = await mount(
      <PlansPanel
        notice=""
        onNotice={() => {}}
        onOpen={() => {}}
        inWerkContext
      />,
    );
    await settle();
    expect(view.container.textContent).toContain("Eisenplatten");
    expect(() => button("An Werk hängen")).toThrow();
    expect(body().textContent).not.toBeNull();
  });
});
