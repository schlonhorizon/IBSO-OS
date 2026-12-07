import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { App } from "./app";

it("zeigt IBSO-OS und das erfolgreiche Ping-Ergebnis", () => {
  const client = new QueryClient();
  client.setQueryData(["ping"], { status: "ok" });

  const html = renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    </MemoryRouter>,
  );

  expect(html).toContain("IBSO-OS</h1>");
  expect(html).toContain("Server verbunden.");
});
