import { Users } from "lucide-react";
import { Link, useLocation } from "react-router";
import {
  Avatar,
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  NavMenuTrigger,
} from "../../../ui";
import { useTeamMembers } from "../api";

export interface TeamNavMenuProps {
  label: string;
}

export function TeamNavMenu({ label }: TeamNavMenuProps) {
  const location = useLocation();
  const { data: members = [], isPending } = useTeamMembers();

  const isActive =
    location.pathname === "/team" || location.pathname.startsWith("/profil/");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <NavMenuTrigger active={isActive}>{label}</NavMenuTrigger>
      </DropdownMenuTrigger>

      <DropdownMenuContent data-theme="dark" aria-label="Team-Navigation">
        <DropdownMenuItem
          asChild
          active={location.pathname === "/team"}
          className="font-mono text-xs uppercase tracking-[0.06em] text-accent"
        >
          <Link to="/team">
            <Users
              className="h-4 w-4 shrink-0"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            <span>Alle Mitarbeiter</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {isPending && members.length === 0 && (
          <div className="px-[var(--space-2)] py-[var(--space-1)] font-mono text-xs text-fg-dim">
            Profile werden geladen …
          </div>
        )}

        {members.map((member) => (
          <DropdownMenuItem
            key={member.slug}
            asChild
            active={location.pathname === `/profil/${member.slug}`}
            className="gap-[var(--space-2)]"
          >
            <Link to={`/profil/${member.slug}`}>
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
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
