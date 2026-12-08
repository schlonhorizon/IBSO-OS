import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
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
import { itemName, normalizedSearch } from "./catalog";

interface Option {
  value: string;
  label: string;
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
              {option.label}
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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = normalizedSearch(search.trim());
  const shown = options
    .filter((itemId) => normalizedSearch(itemName(itemId)).includes(query))
    .slice(0, 40);
  return (
    <Field label={label} htmlFor={id}>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            id={id}
            className="w-full min-w-0 justify-between"
          >
            <span className="min-w-0 wrap-anywhere text-left">
              {value ? itemName(value) : "Gegenstand wählen"}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent>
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
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          <ul className="mt-[var(--space-2)] grid min-w-0 gap-[var(--space-1)]">
            {shown.map((itemId) => (
              <li key={itemId} className="min-w-0">
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left wrap-anywhere"
                  onClick={() => {
                    onChange(itemId);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  {itemName(itemId)}
                </Button>
              </li>
            ))}
          </ul>
          {!shown.length && <p role="status">Keine passenden Gegenstände.</p>}
        </DialogContent>
      </Dialog>
    </Field>
  );
}
