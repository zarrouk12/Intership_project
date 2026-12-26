import { expect } from "@playwright/test";
import type { APIResponse, Browser, Page } from "@playwright/test";

/** Un compte du jeu de démonstration par rôle utile aux scénarios. */
export const ACCOUNTS = {
  direction: "marwen.b@medicacom.com",
  commercial: "l.trabelsi@medicacom.com",
  production: "h.gharbi@medicacom.com",
  contributeur: "a.rousseau@medicacom.com",
  dsi: "k.zouari@medicacom.com",
  finance: "m.dupuis@medicacom.com",
  pmo: "f.moreau@medicacom.com",
  auditeur: "audit@medicacom.com",
} as const;

export const PASSWORD = "medicacom2026";
export const API = "/api/v1";
/** Exigé par l'API sur toute écriture authentifiée par cookie. */
export const WRITE = { "X-Requested-With": "medicacom" };

/** Ouvre la session de `role` dans le contexte de cette page, sans passer par le formulaire. */
export async function signIn(page: Page, role: keyof typeof ACCOUNTS): Promise<void> {
  const response = await page.request.post(`${API}/auth/login`, {
    data: { email: ACCOUNTS[role], password: PASSWORD },
  });
  expect(response.status()).toBe(200);
}

/** Une personne de plus, dans son propre navigateur. */
export async function openAs(browser: Browser, role: keyof typeof ACCOUNTS): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, role);
  return page;
}

export async function json<T>(response: APIResponse): Promise<T> {
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

export interface Opportunity {
  id: number;
  title: string;
  code: string;
}

/** Dépose un dossier au nom de la personne connectée, dans son premier département. */
export async function createOpportunity(page: Page, title: string): Promise<Opportunity> {
  const me = await json<{ departments: { id: number }[] }>(await page.request.get(`${API}/auth/me`));
  return json(
    await page.request.post(`${API}/opportunities`, {
      headers: WRITE,
      data: { title, as_is_context: "Saisie manuelle dans un tableur.", department_id: me.departments[0].id },
    }),
  );
}
