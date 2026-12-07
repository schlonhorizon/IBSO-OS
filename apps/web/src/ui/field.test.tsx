import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field } from "./field";
import { Input } from "./input";
import { Select, SelectTrigger, SelectValue } from "./select";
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
});
