import { FlameIcon, HomeIcon, PackageIcon, SearchIcon, UserCircleIcon } from "lucide-react";

export const buyerNavigation = [
  { href: "/", labelKey: "nav.home", icon: HomeIcon },
  { href: "/search", labelKey: "nav.search", icon: SearchIcon },
  { href: "/deals", labelKey: "common.deals", icon: FlameIcon },
  { href: "/orders", labelKey: "nav.orders", icon: PackageIcon },
  { href: "/profile", labelKey: "nav.profile", icon: UserCircleIcon },
] as const;
