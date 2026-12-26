import { expect, test } from "@playwright/test";

import { API, WRITE, createOpportunity, json, openAs, signIn } from "./support";
import type { Opportunity } from "./support";

const menu = "Navigation principale";

test("le contributeur ne voit que ses écrans, même en tapant l'adresse", async ({ page }) => {
  await signIn(page, "contributeur");
  await page.goto("/");
  await expect(page).toHaveURL(/\/opportunites$/);
  await expect(page.getByRole("navigation", { name: menu }).getByRole("link")).toHaveText([
    "Diagnostic", "Opportunités", "Fiches projet", "Projets",
  ]);

  for (const path of ["/portefeuille", "/valeur", "/administration", "/audit"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Page non accessible" })).toBeVisible();
  }
  for (const path of ["/dashboards/portfolio", "/value/portfolio", "/org/users", "/admin/audit-logs"]) {
    expect((await page.request.get(API + path)).status(), path).toBe(403);
  }
});

test("un responsable n'atteint pas le dossier d'un autre département", async ({ page, browser }) => {
  const production = await openAs(browser, "production");
  const other = await createOpportunity(production, "Réglage des presses");

  await signIn(page, "commercial");
  await page.goto(`/fiches/${other.id}`);
  await expect(page.getByRole("alert").first()).toContainText("introuvable");
  await expect(page.getByText(other.title)).toHaveCount(0);

  const visible = await json<Opportunity[]>(await page.request.get(`${API}/opportunities?limit=200`));
  expect(visible.length).toBeGreaterThan(0);
  expect(visible.map((item) => item.id)).not.toContain(other.id);

  const url = `${API}/opportunities/${other.id}`;
  expect((await page.request.get(url)).status()).toBe(404);
  expect((await page.request.patch(url, { headers: WRITE, data: { title: "Détourné" } })).status()).toBe(403);
  expect((await page.request.delete(url, { headers: WRITE })).status()).toBe(403);
  expect((await json<Opportunity>(await production.request.get(url))).title).toBe(other.title);
});

test("les montants d'une fiche sont réservés à qui peut les lire", async ({ page, browser }) => {
  const finance = await openAs(browser, "finance");
  const [{ opportunity_id: id }] = await json<{ opportunity_id: number }[]>(
    await finance.request.get(`${API}/value/costs`),
  );
  await finance.goto(`/fiches/${id}`);
  await expect(finance.getByRole("heading", { name: "Chiffrage" })).toBeVisible();

  await signIn(page, "dsi");
  await page.goto(`/fiches/${id}`);
  await expect(page.getByRole("heading", { name: "Décision du comité" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chiffrage" })).toHaveCount(0);
  const sheet = await json<{ business_case: unknown }>(
    await page.request.get(`${API}/sheets/opportunity/${id}/preview`),
  );
  expect(sheet.business_case ?? null).toBeNull();
});

test("l'auditeur lit tout et ne change rien", async ({ page }) => {
  await signIn(page, "auditeur");
  await page.goto("/opportunites");
  await expect(page.getByRole("heading", { level: 1, name: "Opportunités" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nouvelle opportunité" })).toHaveCount(0);
  await page.goto("/audit");
  await expect(page.getByRole("heading", { level: 1, name: "Journal d'audit" })).toBeVisible();

  const [{ id }] = await json<Opportunity[]>(await page.request.get(`${API}/opportunities`));
  await page.goto(`/fiches/${id}`);
  await expect(page.getByRole("heading", { name: "Décision du comité" })).toBeVisible();
  for (const name of ["Modifier", "Soumettre au comité", "Approuver"]) {
    await expect(page.getByRole("main").getByText(name, { exact: true })).toHaveCount(0);
  }
  const refused = await page.request.post(`${API}/opportunities`, { headers: WRITE, data: { title: "Interdit" } });
  expect(refused.status()).toBe(403);
});

test("un responsable ne décide pas à la place du comité", async ({ page }) => {
  await signIn(page, "commercial");
  const { id } = await createOpportunity(page, "Prévision des tournées");
  const { id: document } = await json<{ id: number }>(
    await page.request.post(`${API}/sheets/opportunity/${id}/submit`, { headers: WRITE, data: {} }),
  );
  const decision = await page.request.post(`${API}/sheets/${document}/approvals`, {
    headers: WRITE,
    data: { decision: "go" },
  });
  expect(decision.status()).toBe(403);
});

test("une écriture sans l'en-tête de l'interface est refusée", async ({ page }) => {
  await signIn(page, "commercial");
  const forged = await page.request.post(`${API}/opportunities`, { data: { title: "Requête forgée" } });
  expect(forged.status()).toBe(403);
  expect(await forged.text()).toContain("X-Requested-With");
});
