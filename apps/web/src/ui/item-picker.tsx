import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Field } from "./field";
import { Input } from "./input";
import { ItemIcon } from "./item-icon";
import { normalizeSearchText } from "./normalize-search";

/** Eine Gruppe der Trefferliste: Überschrift und Gegenstands-IDs. */
export type ItemPickerGroup = readonly [label: string, ids: readonly string[]];

export interface ItemPickerTexts {
  placeholder: string;
  title: string;
  description: string;
  searchLabel: string;
  empty: string;
}

const defaultTexts: ItemPickerTexts = {
  placeholder: "Gegenstand wählen",
  title: "Gegenstand wählen",
  description: "Suche nach dem deutschen Namen.",
  searchLabel: "Gegenstände suchen",
  empty: "Keine passenden Gegenstände.",
};

export interface ItemPickerProps {
  label: string;
  /** Gewählte ID, leer ohne Auswahl. */
  value: string;
  /** Wählbare IDs in der Reihenfolge der Anzeige. */
  options: readonly string[];
  onChange: (value: string) => void;
  /** Anzeigename einer ID, hier der deutsche Name. */
  getName: (id: string) => string;
  /** Bild-URL einer ID. */
  getIconSrc: (id: string) => string;
  /**
   * Filtert und gruppiert die Optionen für den Suchtext. Ohne Angabe gibt es
   * eine einzige Liste ohne Gruppenüberschrift, gefiltert nach dem Namen.
   */
  groupOptions?: (
    options: readonly string[],
    search: string,
  ) => readonly ItemPickerGroup[];
  texts?: Partial<ItemPickerTexts>;
}

/** Suche im Anzeigenamen ohne Gruppen. */
export function filterItemsByName(
  options: readonly string[],
  search: string,
  getName: (id: string) => string,
): readonly ItemPickerGroup[] {
  const query = normalizeSearchText(search.trim());
  const ids = options.filter((id) =>
    normalizeSearchText(getName(id)).includes(query),
  );
  return ids.length ? [["", ids]] : [];
}

/** Durchsuchbare Gegenstandsauswahl mit Bildern in einem Dialog. */
export function ItemPicker({
  label,
  value,
  options,
  onChange,
  getName,
  getIconSrc,
  groupOptions,
  texts: textOverrides,
}: ItemPickerProps) {
  const texts = { ...defaultTexts, ...textOverrides };
  const id = useId();
  const searchId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const groups = open
    ? (groupOptions?.(options, search) ??
      filterItemsByName(options, search, getName))
    : [];

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setSearch("");
  }

  function navigate(
    event: KeyboardEvent<HTMLInputElement | HTMLButtonElement>,
  ) {
    const source = event.currentTarget;
    const fromSearch = source instanceof HTMLInputElement;
    const { key } = event;
    if (
      event.nativeEvent.isComposing ||
      !(
        key === "ArrowUp" ||
        key === "ArrowDown" ||
        (fromSearch ? key === "Enter" : key === "Home" || key === "End")
      )
    )
      return;

    const buttons = Array.from(list.current?.querySelectorAll("button") ?? []);
    const index =
      source instanceof HTMLButtonElement ? buttons.indexOf(source) : -1;
    event.preventDefault();
    switch (key) {
      case "Enter":
        buttons[0]?.click();
        break;
      case "Home":
        buttons[0]?.focus();
        break;
      case "End":
        buttons.at(-1)?.focus();
        break;
      case "ArrowDown":
        buttons[index + 1]?.focus();
        break;
      case "ArrowUp":
        if (fromSearch) buttons.at(-1)?.focus();
        else if (index === 0) document.getElementById(searchId)?.focus();
        else buttons[index - 1]?.focus();
        break;
    }
  }

  return (
    <Field label={label} htmlFor={id}>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            id={id}
            className="w-full min-w-0 justify-between"
          >
            <span className="flex min-w-0 items-center gap-[var(--space-1)] text-left">
              {value && (
                <ItemIcon src={getIconSrc(value)} name={getName(value)} />
              )}
              <span className="min-w-0 wrap-anywhere">
                {value ? getName(value) : texts.placeholder}
              </span>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent className="grid max-h-[88dvh]! grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden!">
          <DialogHeader>
            <DialogTitle>{texts.title}</DialogTitle>
            <DialogDescription>{texts.description}</DialogDescription>
          </DialogHeader>
          <Field label={texts.searchLabel} htmlFor={searchId}>
            <Input
              id={searchId}
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                if (list.current) list.current.scrollTop = 0;
              }}
              onKeyDown={navigate}
            />
          </Field>
          <div
            ref={list}
            className="mt-[var(--space-2)] grid min-w-0 content-start gap-[var(--space-2)] overflow-y-auto overscroll-contain p-[var(--space-1)]"
          >
            {groups.map(([group, ids]) => {
              const rows = ids.map((itemId) => {
                const name = getName(itemId);
                return (
                  <li key={itemId} className="min-w-0">
                    <Button
                      aria-label={name}
                      aria-current={itemId === value || undefined}
                      variant={itemId === value ? "default" : "ghost"}
                      className="w-full justify-start text-left wrap-anywhere"
                      onClick={() => {
                        onChange(itemId);
                        changeOpen(false);
                      }}
                      onKeyDown={navigate}
                    >
                      <ItemIcon src={getIconSrc(itemId)} name={name} />
                      <span className="min-w-0">{name}</span>
                    </Button>
                  </li>
                );
              });
              return group ? (
                <section key={group} aria-label={group}>
                  <h3 className="mb-[var(--space-1)] text-sm font-bold">
                    {group}
                  </h3>
                  <ul className="grid gap-[var(--space-1)]">{rows}</ul>
                </section>
              ) : (
                <ul key="alle" className="grid gap-[var(--space-1)]">
                  {rows}
                </ul>
              );
            })}
            {!groups.length && <p role="status">{texts.empty}</p>}
          </div>
        </DialogContent>
      </Dialog>
    </Field>
  );
}
