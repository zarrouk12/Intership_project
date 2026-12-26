/**
 * Session, profil courant, droits et périmètre.
 *
 * Les droits viennent de la liste de permissions de `/auth/me`, jamais d'un nom de rôle.
 * Masquer un bouton avec `can()` est un confort : le backend revérifie chaque appel.
 */
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { api, setUnauthorizedHandler } from "@/api/client";
import type { CurrentUser } from "@/api/types";
import { ErrorState, Loading } from "@/components/ui";
import { useMe } from "./queries";

interface AuthContextValue {
  user: CurrentUser | null;
  isLoading: boolean;
  error: unknown;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Vrai si l'utilisateur détient toutes les permissions demandées. */
  can: (...permissions: string[]) => boolean;
  /** Vrai s'il en détient au moins une. */
  canAny: (...permissions: string[]) => boolean;
  /** Vrai lorsque l'utilisateur voit toute son organisation. */
  isOrganizationWide: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Change de profil sans rien garder de ce que le précédent a lu.
 *
 * L'entrée « me » est mise à jour et non supprimée : l'interface l'observe, et
 * `queryClient.clear()` la laisserait attachée à une entrée disparue.
 */
function switchUser(queryClient: QueryClient, user: CurrentUser | null) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
  queryClient.setQueryData(["me"], user);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data: user = null, isLoading, error } = useMe();

  // Rien de ce qu'a lu un compte ne doit survivre à sa session.
  useEffect(() => {
    setUnauthorizedHandler(() => switchUser(queryClient, null));
    return () => setUnauthorizedHandler(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => {
    const permissions = new Set(user?.permissions);
    return {
      user,
      isLoading,
      error,
      login: async (email, password) => {
        await api.post("/auth/login", { email, password });
        const { data } = await api.get<CurrentUser>("/auth/me");
        switchUser(queryClient, data);
      },
      logout: async () => {
        await api.post("/auth/logout");
        // Rechargement complet : ni les données lues ni la page ouverte ne passent au suivant.
        window.location.assign("/connexion");
      },
      can: (...codes) => codes.every((code) => permissions.has(code)),
      canAny: (...codes) => codes.some((code) => permissions.has(code)),
      isOrganizationWide: user?.scope.is_organization_wide ?? false,
    };
  }, [user, isLoading, error, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth doit être utilisé à l'intérieur de AuthProvider");
  return context;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading, error } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loading label="Ouverture de la session" />;
  if (error && !user) return <ErrorState error={error} />;
  if (!user) return <Navigate to="/connexion" state={{ from: location }} replace />;
  return <>{children}</>;
}

/** Garde de route : une page interdite s'explique, au lieu d'échouer en cascade. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { canAny, user } = useAuth();
  if (canAny(...anyOf)) return <>{children}</>;
  return (
    <div className="content">
      <h1>Page non accessible</h1>
      <p className="prose">
        {user?.primary_role
          ? `Le rôle « ${user.primary_role.label} » n'ouvre pas cette page.`
          : "Votre compte ne porte encore aucun rôle."}{" "}
        Si vous en avez besoin, demandez à l'administrateur de votre organisation la permission{" "}
        <code>{anyOf.join(" ou ")}</code>.
      </p>
    </div>
  );
}
