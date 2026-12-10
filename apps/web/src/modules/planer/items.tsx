import {
  ItemIcon as BaseItemIcon,
  type ItemIconSize,
  ItemPicker,
} from "../../ui";
import { itemIconSrc, itemName, searchItemGroups } from "./catalog";

/** Bindet den Baustein aus `ui` an Bilder und Namen des Planer-Katalogs. */
export function ItemIcon({
  id,
  name,
  size,
}: {
  id: string;
  name: string;
  size?: ItemIconSize;
}) {
  return <BaseItemIcon src={itemIconSrc(id)} name={name} size={size} />;
}

/** Gegenstandsauswahl mit Katalogsuche und Gruppen des Planers. */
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
  return (
    <ItemPicker
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      getName={itemName}
      getIconSrc={itemIconSrc}
      groupOptions={searchItemGroups}
    />
  );
}
