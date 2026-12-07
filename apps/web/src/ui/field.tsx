import { Label } from "radix-ui";
import {
  cloneElement,
  createContext,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useContext,
  useId,
  useMemo,
} from "react";
import { cn } from "./cn";

export interface FieldContextValue {
  id?: string;
  hintId?: string;
  errorId?: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export function useFieldContext(): FieldContextValue | null {
  return useContext(FieldContext);
}

export function mergeDescribedBy(
  ...values: Array<string | undefined>
): string | undefined {
  const tokens = values
    .flatMap((value) => (value ? value.trim().split(/\s+/) : []))
    .filter(Boolean);
  if (tokens.length === 0) {
    return undefined;
  }
  return Array.from(new Set(tokens)).join(" ");
}

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  const generatedId = useId();
  const baseId = htmlFor ?? generatedId;
  const errorId = error ? `${baseId}-error` : undefined;
  const hintId = !error && hint ? `${baseId}-hint` : undefined;
  const describedBy = errorId ?? hintId;

  const contextValue = useMemo<FieldContextValue>(
    () => ({
      id: htmlFor,
      hintId,
      errorId,
      describedBy,
      invalid: Boolean(error),
      required,
    }),
    [htmlFor, hintId, errorId, describedBy, error, required],
  );

  let content = children;
  if (
    isValidElement<Record<string, unknown>>(children) &&
    typeof children.type === "string" &&
    (children.type === "input" ||
      children.type === "textarea" ||
      children.type === "select")
  ) {
    const existingDescribedBy =
      typeof children.props["aria-describedby"] === "string"
        ? children.props["aria-describedby"]
        : undefined;
    content = cloneElement(children as ReactElement<Record<string, unknown>>, {
      "aria-describedby": mergeDescribedBy(existingDescribedBy, describedBy),
      "aria-errormessage":
        children.props["aria-errormessage"] ?? errorId ?? undefined,
      "aria-invalid":
        children.props["aria-invalid"] ?? (error ? true : undefined),
      required: children.props.required ?? (required ? true : undefined),
    });
  }

  return (
    <FieldContext.Provider value={contextValue}>
      <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        <Label.Root
          htmlFor={htmlFor}
          className="text-[11px] font-extrabold font-wide uppercase tracking-[0.1em] text-fg-dim"
        >
          {label}
          {required && (
            <span className="ml-1 text-accent" aria-hidden="true">
              *
            </span>
          )}
        </Label.Root>
        {content}
        {error ? (
          <p
            id={errorId}
            className="font-mono text-xs font-medium text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-fg-faint">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
