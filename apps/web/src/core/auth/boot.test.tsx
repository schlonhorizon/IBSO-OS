import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Boot } from "./boot";

describe("Boot", () => {
  it("nennt den Mainframe-Knoten aus MAINFRAME_NODE", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <Boot onFinish={() => undefined} />
      </QueryClientProvider>,
    );
    expect(html).toContain("VERBINDE MIT MAINFRAME IBSO-01 …");
    expect(html).not.toContain("FFM-01");
  });
});
