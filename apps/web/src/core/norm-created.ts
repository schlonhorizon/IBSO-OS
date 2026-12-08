export const normCreatedEvent = "ibso:norm.created";

declare global {
  interface WindowEventMap {
    [normCreatedEvent]: CustomEvent<{ origin: DOMRect | undefined }>;
  }
}

export function notifyNormCreated(origin: DOMRect | undefined) {
  window.dispatchEvent(
    new CustomEvent(normCreatedEvent, { detail: { origin } }),
  );
}
