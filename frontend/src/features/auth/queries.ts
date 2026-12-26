import { useQuery } from "@tanstack/react-query";

import { get, isStatus } from "@/api/client";
import type { DemoAccounts, CurrentUser } from "@/api/types";

/**
 * Comptes de demonstration proposes a la connexion.
 *
 * L'endpoint n'existe qu'en developpement : en production il repond 404 et le hook
 * renvoie simplement rien. Aucun compte n'est donc ecrit dans le code de l'interface,
 * et passer en production suffit a faire disparaitre l'aide.
 */
export const useDemoAccounts = () =>
  useQuery({
    queryKey: ["demo-accounts"],
    queryFn: async () => {
      try {
        return await get<DemoAccounts>("/auth/demo-accounts");
      } catch {
        return null;
      }
    },
    retry: false,
    staleTime: Infinity,
  });

/** Profil de la session en cours ; `null` quand personne n'est connecté. */
export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    queryFn: () =>
      get<CurrentUser>("/auth/me").catch((error) => {
        if (isStatus(error, 401)) return null;
        throw error;
      }),
    staleTime: 5 * 60 * 1000,
  });
