import { FEED_POST_MAX_LENGTH, feedPostBodySchema } from "@ibso/shared";
import { Send } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useState,
} from "react";
import { FeedAction, type FeedActionProps } from "../../../core/feed-action";
import { Button, cn, Field, Textarea } from "../../../ui";

export interface PostComposerProps {
  label: string;
  placeholder: string;
  submitLabel: string;
  initialValue?: string;
  hint?: string;
  isPending?: boolean;
  onSubmit: (body: string) => Promise<void> | void;
  onCancel?: () => void;
  autoFocus?: boolean;
  /** Zähler: Jede Erhöhung setzt den Fokus ins Eingabefeld. */
  focusRequest?: number;
  compact?: boolean;
  action?: Omit<FeedActionProps, "onDraft" | "disabled">;
}

export function PostComposer({
  label,
  placeholder,
  submitLabel,
  initialValue = "",
  hint,
  isPending = false,
  onSubmit,
  onCancel,
  autoFocus = false,
  focusRequest = 0,
  compact = false,
  action,
}: PostComposerProps) {
  const inputId = useId();
  const [value, setValue] = useState(initialValue);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (focusRequest > 0) {
      document.getElementById(inputId)?.focus();
    }
  }, [focusRequest, inputId]);

  const trimmedLength = value.trim().length;
  const isOverLimit = trimmedLength > FEED_POST_MAX_LENGTH;
  const liveError = isOverLimit
    ? `Ein Beitrag darf höchstens ${FEED_POST_MAX_LENGTH} Zeichen lang sein.`
    : validationError;

  async function submitValue() {
    const parsed = feedPostBodySchema.safeParse(value);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? "Ungültige Eingabe.",
      );
      return;
    }

    setValidationError(null);
    try {
      await onSubmit(parsed.data);
      if (initialValue === "") {
        setValue("");
      }
    } catch (error) {
      setValidationError(
        error instanceof Error
          ? error.message
          : "Der Beitrag konnte nicht gespeichert werden.",
      );
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitValue();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (!isPending) {
        void submitValue();
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <Field
        label={label}
        htmlFor={inputId}
        hint={!liveError ? hint : undefined}
        error={liveError ?? undefined}
      >
        <Textarea
          id={inputId}
          size="short"
          rows={compact ? 2 : 3}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          disabled={isPending}
          onKeyDown={handleKeyDown}
          onChange={(event) => {
            setValue(event.target.value);
            if (validationError) {
              setValidationError(null);
            }
          }}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          aria-live="polite"
          className={cn(
            "font-mono text-xs font-bold tabular-nums",
            isOverLimit ? "text-danger" : "text-fg-faint",
          )}
        >
          {trimmedLength} / {FEED_POST_MAX_LENGTH} Zeichen
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {action && (
            <FeedAction
              {...action}
              disabled={isPending || value.trim().length > 0}
              onDraft={setValue}
            />
          )}
          {onCancel && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={onCancel}
            >
              Abbrechen
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size={compact ? "sm" : "md"}
            disabled={isPending}
          >
            <Send
              className="h-3.5 w-3.5"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
