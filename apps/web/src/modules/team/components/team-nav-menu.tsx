import { ChevronDown, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Avatar, Badge, cn } from "../../../ui";
import { useTeamMembers } from "../api";

export interface TeamNavMenuProps {
  label: string;
}

export function TeamNavMenu({ label }: TeamNavMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const location = useLocation();
  const { data: members = [], isPending } = useTeamMembers();

  const isActive =
    location.pathname === "/team" || location.pathname.startsWith("/profil/");

  // Close dropdown whenever the route changes
  useEffect(() => {
    void location.pathname;
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "inline-flex h-11 shrink-0 items-center gap-1.5 border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none text-white fx-transition-fast",
          isActive
            ? "border-neon fx-glow-active"
            : "border-transparent hover:border-anthracite",
        )}
      >
        <span>{label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-orange fx-transition-fast",
            open && "rotate-180",
          )}
          strokeWidth={2.5}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Team-Navigation"
          data-theme="dark"
          className="absolute right-0 top-[calc(100%+var(--space-1))] z-30 flex min-w-64 flex-col border-[length:var(--border-mid)] border-neon bg-black text-white fx-glow fx-enter"
        >
          <Link
            to="/team"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 border-b border-anthracite px-3.5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.06em] text-orange no-underline hover:bg-hover hover:no-underline"
          >
            <Users
              className="h-4 w-4 shrink-0"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            <span>Alle Mitarbeiter</span>
          </Link>

          {isPending && members.length === 0 && (
            <span className="px-3.5 py-2.5 font-mono text-xs text-fg-dim">
              Profile werden geladen …
            </span>
          )}

          {members.map((member) => (
            <Link
              key={member.slug}
              to={`/profil/${member.slug}`}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 border-b border-anthracite px-3.5 py-2 text-sm font-bold text-white no-underline last:border-b-0 hover:bg-hover hover:no-underline",
                location.pathname === `/profil/${member.slug}` &&
                  "bg-hover text-orange",
              )}
            >
              <Avatar
                src={member.photo}
                alt={member.name}
                size="sm"
                highlight={member.isFun}
              />
              <span className="min-w-0 flex-1 truncate">{member.name}</span>
              {member.isFun && (
                <Badge variant="valid" className="shrink-0">
                  Spaß
                </Badge>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
