import { useId } from "react";
import {
  Field,
  Input,
  type InputProps,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import { ItemIcon } from "./items";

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
  placeholder,
}: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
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
