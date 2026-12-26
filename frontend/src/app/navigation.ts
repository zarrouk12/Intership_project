/** Menu : une entrée n'apparaît que si l'une de ses permissions est détenue. */
import {
  IconChart,
  IconCheckSquare,
  IconDashboard,
  IconFile,
  IconFlag,
  IconLayers,
  IconPie,
  IconPulse,
  IconSettings,
  IconShield,
} from "@/components/Icons";

export interface NavEntry {
  to: string;
  label: string;
  icon: typeof IconDashboard;
  permissions: string[];
}

export const NAVIGATION: { title: string; entries: NavEntry[] }[] = [
  {
    title: "Pilotage",
    entries: [
      { to: "/", label: "Tableau de bord", icon: IconDashboard,
        permissions: ["dashboard.direction", "dashboard.department"] },
      { to: "/portefeuille", label: "Portefeuille", icon: IconChart, permissions: ["portfolio.read"] },
      { to: "/valeur", label: "Valeur et ROI", icon: IconPie, permissions: ["finance.read"] },
    ],
  },
  {
    title: "Instruction",
    entries: [
      { to: "/diagnostic", label: "Diagnostic", icon: IconPulse, permissions: ["diagnostic.read"] },
      { to: "/opportunites", label: "Opportunités", icon: IconCheckSquare, permissions: ["opportunity.read"] },
      { to: "/fiches", label: "Fiches projet", icon: IconFile, permissions: ["sheet.read"] },
      { to: "/projets", label: "Projets", icon: IconFlag, permissions: ["project.read"] },
    ],
  },
  {
    title: "Organisation",
    entries: [
      { to: "/architecture", label: "Architecture et données", icon: IconLayers,
        permissions: ["architecture.manage", "data.manage"] },
      { to: "/administration", label: "Administration", icon: IconSettings,
        permissions: ["admin.access", "user.read", "role.read"] },
      { to: "/audit", label: "Journal d'audit", icon: IconShield, permissions: ["audit.read"] },
    ],
  },
];
