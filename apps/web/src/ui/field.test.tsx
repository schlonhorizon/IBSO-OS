// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field } from "./field";
import { Input } from "./input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import { Textarea } from "./textarea";

describe("Field Barrierefreiheit", () => {
  it("verknüpft Hilfetext und required-Status mit Input", () => {
    const html = renderToStaticMarkup(
      <Field
        label="Norm-Kennung"
        htmlFor="norm-code"
        hint="Automatisch fortlaufend je Serie."
        required
      >
        <Input id="norm-code" defaultValue="IBSO-104" />
      </Field>,
    );

    expect(html).toContain('for="norm-code"');
    expect(html).toContain('id="norm-code-hint"');
    expect(html).toContain('aria-describedby="norm-code-hint"');
    expect(html).toContain("required");
  });

  it("verknüpft Fehlermeldung über aria-describedby, aria-errormessage und aria-invalid", () => {
    const html = renderToStaticMarkup(
      <Field
        label="Titel"
        htmlFor="norm-title"
        error="Mindestens 4 Zeichen erforderlich."
      >
        <Input id="norm-title" defaultValue="HQ" />
      </Field>,
    );

    expect(html).toContain('id="norm-title-error"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="norm-title-error"');
    expect(html).toContain('aria-errormessage="norm-title-error"');
  });

  it("verknüpft Beschreibungen und Fehler auch mit Textarea und SelectTrigger", () => {
    const textareaHtml = renderToStaticMarkup(
      <Field
        label="Begründung"
        htmlFor="norm-reason"
        hint="Mindestens ein Satz."
        required
      >
        <Textarea id="norm-reason" />
      </Field>,
    );

    expect(textareaHtml).toContain('id="norm-reason-hint"');
    expect(textareaHtml).toContain('aria-describedby="norm-reason-hint"');
    expect(textareaHtml).toContain("required");

    const selectHtml = renderToStaticMarkup(
      <Field
        label="Serie"
        htmlFor="norm-series"
        error="Bitte eine Serie wählen."
        required
      >
        <Select value="100">
          <SelectTrigger id="norm-series">
            <SelectValue />
          </SelectTrigger>
        </Select>
      </Field>,
    );

    expect(selectHtml).toContain('id="norm-series-error"');
    expect(selectHtml).toContain('aria-describedby="norm-series-error"');
    expect(selectHtml).toContain('aria-errormessage="norm-series-error"');
    expect(selectHtml).toContain('aria-invalid="true"');
    expect(selectHtml).toContain('aria-required="true"');
  });

  it("führt eigene aria-describedby-IDs mit der Field-ID zusammen", () => {
    const html = renderToStaticMarkup(
      <Field label="Kürzel" htmlFor="code" hint="Nur Großbuchstaben.">
        <Input id="code" aria-describedby="extra-help" />
      </Field>,
    );

    expect(html).toContain('aria-describedby="extra-help code-hint"');
  });

  it("blockiert ein Formular ohne Auswahl bei einem Pflicht-Select aus Field", () => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <form>
            <Field label="Serie" htmlFor="norm-series-required" required>
              <Select name="series">
                <SelectTrigger id="norm-series-required">
                  <SelectValue placeholder="Serie wählen …" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100er · Rohbau</SelectItem>
                  <SelectItem value="200">200er · Logistik</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </form>,
        );
      });

      const form = container.querySelector("form");
      const nativeSelect = container.querySelector('select[name="series"]');
      const trigger = container.querySelector('[id="norm-series-required"]');

      expect(form).not.toBeNull();
      expect(nativeSelect).not.toBeNull();
      expect((nativeSelect as HTMLSelectElement).required).toBe(true);
      expect((nativeSelect as HTMLSelectElement).value).toBe("");
      expect(trigger?.getAttribute("aria-required")).toBe("true");
      expect(form?.checkValidity()).toBe(false);

      act(() => {
        root.render(
          <form>
            <Field label="Serie" htmlFor="norm-series-selected" required>
              <Select key="selected" name="series" defaultValue="100">
                <SelectTrigger id="norm-series-selected">
                  <SelectValue placeholder="Serie wählen …" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100er · Rohbau</SelectItem>
                  <SelectItem value="200">200er · Logistik</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </form>,
        );
      });

      expect(form?.checkValidity()).toBe(true);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
