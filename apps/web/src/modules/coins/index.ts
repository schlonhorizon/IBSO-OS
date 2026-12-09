import "./coins.css";
import { Coins, ShoppingBag, Trophy } from "lucide-react";
import type { WebModule } from "../../modules";
import { BoardPage } from "./board";
import { PrintDocumentPage } from "./print";
import { CoinHeaderControl, CoinsProvider } from "./runtime";
import { ShopPage } from "./shop";

export const manifest: WebModule = {
  id: "coins",
  title: "Münzstelle",
  icon: Coins,
  routes: [
    { path: "/shop", Component: ShopPage },
    { path: "/muenztafel", Component: BoardPage },
    { path: "/shop/druck/:itemId", Component: PrintDocumentPage },
  ],
  menuItems: [
    {
      to: "/shop",
      label: "Shop",
      order: 5,
      icon: ShoppingBag,
      group: "members",
    },
    {
      to: "/muenztafel",
      label: "Rangliste",
      order: 4,
      icon: Trophy,
      group: "members",
    },
  ],
  shell: {
    Provider: CoinsProvider,
    headerControl: CoinHeaderControl,
    headerControlAlwaysVisible: true,
  },
};
