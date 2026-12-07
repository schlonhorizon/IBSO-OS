import { Users } from "lucide-react";
import { createElement } from "react";
import type { WebModule } from "../../modules";
import { TeamNavMenu } from "./components/team-nav-menu";
import { ProfilePage } from "./routes/profile-page";
import { TeamPage } from "./routes/team-page";

export const manifest: WebModule = {
  id: "team",
  title: "Team",
  icon: Users,
  routes: [
    { path: "/team", element: createElement(TeamPage) },
    { path: "/profil/:slug", element: createElement(ProfilePage) },
  ],
  menu: { label: "Team", order: 3 },
  menuComponent: TeamNavMenu,
};
