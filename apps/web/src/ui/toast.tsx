import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { Toast as RadixToast } from "radix-ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";

export type ToastVariant = "default" | "success" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastItem extends ToastInput {
  id: number;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const variantClasses: Record<ToastVariant, string> = {
  default: "border-neon fx-glow",
  success: "border-success fx-glow-success",
  danger: "border-danger fx-glow-danger",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === "success") {
    return (
      <CheckCircle2
        className="mt-0.5 h-4 w-4 shrink-0 text-success"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    );
  }
  if (variant === "danger") {
    return (
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-danger"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    );
  }
  return (
    <Info
      className="mt-0.5 h-4 w-4 shrink-0 text-orange"
      strokeWidth={2.5}
      aria-hidden="true"
    />
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const id = nextId.current++;
    setItems((current) => [
      ...current.slice(-3),
      { ...input, id, variant: input.variant ?? "default" },
    ]);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      <RadixToast.Provider
        label="Meldungen"
        swipeDirection="right"
        duration={4500}
      >
        {children}
        {items.map((item) => (
          <RadixToast.Root
            key={item.id}
            duration={item.duration}
            onOpenChange={(open) => {
              if (!open) {
                dismiss(item.id);
              }
            }}
            data-theme="dark"
            className={cn(
              "flex items-start gap-3 border-[length:var(--border-mid)] bg-black px-4 py-3 text-white fx-enter",
              variantClasses[item.variant],
            )}
          >
            <ToastIcon variant={item.variant} />
            <div className="min-w-0 flex-1">
              <RadixToast.Title className="text-sm font-extrabold font-wide uppercase tracking-[0.04em] leading-snug">
                {item.title}
              </RadixToast.Title>
              {item.description && (
                <RadixToast.Description className="mt-1 text-xs text-fg-dim">
                  {item.description}
                </RadixToast.Description>
              )}
            </div>
            <RadixToast.Close
              aria-label="Meldung schließen"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-line text-fg-dim fx-transition-fast hover:border-neon hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport
          label="Meldungen ({hotkey})"
          className="fixed bottom-20 left-1/2 z-60 flex w-[min(var(--toast-width),calc(100%-var(--space-4)))] -translate-x-1/2 flex-col gap-2 outline-none sm:bottom-16"
        />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error(
      "useToast muss innerhalb von ToastProvider verwendet werden.",
    );
  }
  return context;
}
