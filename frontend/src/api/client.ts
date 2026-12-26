/**
 * Client de l'API.
 *
 * La session vit dans un cookie httpOnly : aucun script, donc aucune faille XSS, ne peut
 * la lire. L'en-tête ci-dessous est exigé par le backend sur chaque écriture ; un autre
 * site ne peut pas l'ajouter, ce qui bloque les requêtes forgées.
 */
import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api/v1",
  headers: { "Content-Type": "application/json", "X-Requested-With": "medicacom" },
});

export async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await api.get<T>(url, { params });
  return data;
}

let onUnauthorized: (() => void) | null = null;

/** Appelé quand une session expire en cours d'usage. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export const isStatus = (error: unknown, status: number): boolean =>
  axios.isAxiosError(error) && error.response?.status === status;

api.interceptors.response.use(undefined, (error) => {
  if (isStatus(error, 401) && !error.config?.url?.startsWith("/auth/")) onUnauthorized?.();
  return Promise.reject(error);
});

/** Message lisible tiré d'une erreur de l'API. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length) {
      const field = detail[0]?.loc?.at(-1);
      return `Valeur refusée${field ? ` pour « ${field} »` : ""} : ${detail[0]?.msg ?? "format invalide"}`;
    }
    if (!error.response) return "Le service ne répond pas. Vérifiez votre connexion, puis réessayez.";
    return "La demande a échoué. Réessayez dans un instant.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Une erreur inattendue est survenue.";
}
