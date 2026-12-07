import type { AuthorProfile } from "@ibso/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../ui";

export const AUTHOR_NONE_VALUE = "__none";
const LEGACY_PREFIX = "__legacy:";

export interface AuthorSelection {
  profileId: number | null;
  legacyName: string;
}

export function selectionToValue(selection: AuthorSelection): string {
  if (selection.profileId !== null) {
    return String(selection.profileId);
  }
  const trimmed = selection.legacyName.trim();
  if (trimmed) {
    return `${LEGACY_PREFIX}${trimmed}`;
  }
  return AUTHOR_NONE_VALUE;
}

export function valueToSelection(value: string): AuthorSelection {
  if (value === AUTHOR_NONE_VALUE) {
    return { profileId: null, legacyName: "" };
  }
  if (value.startsWith(LEGACY_PREFIX)) {
    return { profileId: null, legacyName: value.slice(LEGACY_PREFIX.length) };
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isInteger(parsed) && parsed > 0) {
    return { profileId: parsed, legacyName: "" };
  }
  return { profileId: null, legacyName: "" };
}

export interface AuthorSelectProps {
  id?: string;
  authors: readonly AuthorProfile[];
  value: AuthorSelection;
  onChange: (next: AuthorSelection) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function AuthorSelect({
  id,
  authors,
  value,
  onChange,
  placeholder = "– Kein Autor –",
  ariaLabel,
  disabled = false,
}: AuthorSelectProps) {
  const selectValue = selectionToValue(value);
  const hasLegacyOption =
    value.profileId === null && value.legacyName.trim().length > 0;
  const selectedLabel =
    value.profileId !== null
      ? (authors.find((author) => author.id === value.profileId)?.name ??
        placeholder)
      : value.legacyName.trim() || placeholder;

  return (
    <Select
      value={selectValue}
      onValueChange={(next) => onChange(valueToSelection(next))}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder}>{selectedLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={AUTHOR_NONE_VALUE}>– Kein Autor –</SelectItem>
        {authors.map((author) => (
          <SelectItem key={author.id} value={String(author.id)}>
            {author.name}
          </SelectItem>
        ))}
        {hasLegacyOption && (
          <SelectItem value={`${LEGACY_PREFIX}${value.legacyName.trim()}`}>
            {value.legacyName.trim()}
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}
