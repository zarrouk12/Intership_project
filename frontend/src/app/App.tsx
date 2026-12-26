/**
 * Routage. Chaque écran se charge à la demande et porte la permission qu'il exige :
 * confort d'usage seulement, l'autorisation qui compte est celle du backend.
 */
import { Suspense, lazy } from "react";
import type { ComponentType } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { Loading } from "@/components/ui";
import { RequireAuth, RequirePermission } from "@/features/auth/auth";
import Login from "@/features/auth/Login";
import { ErrorBoundary } from "./ErrorBoundary";
import { Layout } from "./Layout";

const Home = lazy(() => import("@/features/dashboard/Home"));

const SCREENS: { path: string; permissions: string[]; Screen: ComponentType }[] = [
  { path: "diagnostic", permissions: ["diagnostic.read"],
    Screen: lazy(() => import("@/features/diagnostic/Diagnostic")) },
  { path: "opportunites", permissions: ["opportunity.read"],
    Screen: lazy(() => import("@/features/opportunities/Opportunities")) },
  { path: "opportunites/nouvelle", permissions: ["opportunity.create"],
    Screen: lazy(() => import("@/features/opportunities/OpportunityForm")) },
  { path: "opportunites/:id/modifier", permissions: ["opportunity.update"],
    Screen: lazy(() => import("@/features/opportunities/OpportunityForm")) },
  { path: "architecture", permissions: ["architecture.read", "data.read"],
    Screen: lazy(() => import("@/features/architecture/Architecture")) },
  { path: "portefeuille", permissions: ["portfolio.read"],
    Screen: lazy(() => import("@/features/portfolio/Portfolio")) },
  { path: "fiches", permissions: ["sheet.read"],
    Screen: lazy(() => import("@/features/sheets/Sheets")) },
  { path: "fiches/:id", permissions: ["sheet.read"],
    Screen: lazy(() => import("@/features/sheets/ProjectSheet")) },
  { path: "projets", permissions: ["project.read"],
    Screen: lazy(() => import("@/features/projects/Projects")) },
  { path: "projets/:id", permissions: ["project.read"],
    Screen: lazy(() => import("@/features/projects/ProjectDetail")) },
  { path: "valeur", permissions: ["finance.read"],
    Screen: lazy(() => import("@/features/value/Value")) },
  { path: "administration", permissions: ["admin.access", "user.read", "role.read"],
    Screen: lazy(() => import("@/features/admin/Administration")) },
  { path: "audit", permissions: ["audit.read"],
    Screen: lazy(() => import("@/features/admin/AuditLog")) },
];

function Screens() {
  const { pathname } = useLocation();
  return (
    <Layout>
      {/* La clé remet le filet à zéro dès qu'on change d'écran. */}
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<Home />} />
            {SCREENS.map(({ path, permissions, Screen }) => (
              <Route
                key={path}
                path={path}
                element={
                  <RequirePermission anyOf={permissions}>
                    <Screen />
                  </RequirePermission>
                }
              />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Login />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <Screens />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
