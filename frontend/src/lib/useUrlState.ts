/** Filtres, tri, page et onglet vivent dans l'URL : on les partage, et « retour » les retrouve. */
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export function useUrlState() {
  const [params, setParams] = useSearchParams();

  const read = useCallback((key: string) => params.get(key) ?? "", [params]);

  const write = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { read, write };
}
