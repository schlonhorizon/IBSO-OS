import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  type InputProps,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import { itemName, searchItemGroups } from "./catalog";
import { ItemIcon } from "./item-icon";

interface Option {
  value: string;
  label: string;
  iconId?: string;
}

export function ChoiceField({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.iconId ? (
                <span className="flex items-center gap-[var(--space-1)]">
                  <ItemIcon id={option.iconId} name={option.label} />
                  {option.label}
                </span>
              ) : (
                option.label
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function NumberField({
  label,
  ...props
}: InputProps & { label: string }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <Input id={id} type="number" className="min-w-0" {...props} />
    </Field>
  );
}

export function ItemField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const searchId = useId();
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const groups = open ? searchItemGroups(options, search) : [];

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
              {value && <ItemIcon id={value} name={itemName(value)} />}
              <span className="min-w-0 wrap-anywhere">
                {value ? itemName(value) : "Gegenstand wählen"}
              </span>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent className="grid max-h-[88dvh]! grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden!">
          <DialogHeader>
            <DialogTitle>Gegenstand wählen</DialogTitle>
            <DialogDescription>
              Suche nach dem deutschen Namen.
            </DialogDescription>
          </DialogHeader>
          <Field label="Gegenstände suchen" htmlFor={searchId}>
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
            {groups.map(([group, ids]) => (
              <section key={group} aria-label={group}>
                <h3 className="mb-[var(--space-1)] text-sm font-bold">
                  {group}
                </h3>
                <ul className="grid gap-[var(--space-1)]">
                  {ids.map((itemId) => {
                    const name = itemName(itemId);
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
                          <ItemIcon id={itemId} name={name} />
                          <span className="min-w-0">{name}</span>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {!groups.length && (
              <p role="status">Keine passenden Gegenstände.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Field>
  );
}
