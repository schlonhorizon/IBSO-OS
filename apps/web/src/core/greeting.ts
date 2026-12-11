export type Greeting = "Guten Morgen" | "Guten Tag" | "Guten Abend";

/**
 * Begrüßung nach lokaler Uhrzeit des Browsers:
 * 05:00 bis 10:59 Morgen, 11:00 bis 17:59 Tag, 18:00 bis 04:59 Abend.
 */
export function greetingFor(date: Date): Greeting {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) {
    return "Guten Morgen";
  }
  if (hour >= 11 && hour < 18) {
    return "Guten Tag";
  }
  return "Guten Abend";
}
