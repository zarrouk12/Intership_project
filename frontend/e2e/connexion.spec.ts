import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { ACCOUNTS, PASSWORD, signIn } from "./support";

async function fill(page: Page, email: string, password: string) {
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("ouvre une session qu'aucun script ne peut lire", async ({ page, context }) => {
  await page.goto("/connexion");
  await fill(page, ACCOUNTS.direction, PASSWORD);

  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  const session = (await context.cookies()).find((cookie) => cookie.name === "medicacom_session");
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  expect(await page.evaluate(() => document.cookie)).toBe("");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(session!.value);
});

test("ramène à la page demandée après la connexion", async ({ page }) => {
  await page.goto("/opportunites?q=stock");
  await expect(page).toHaveURL(/\/connexion$/);
  await fill(page, ACCOUNTS.direction, PASSWORD);
  await expect(page).toHaveURL(/\/opportunites\?q=stock$/);
  await expect(page.getByRole("heading", { level: 1, name: "Opportunités" })).toBeVisible();
});

test("répond pareil à un mauvais mot de passe et à un compte inconnu", async ({ page }) => {
  await page.goto("/connexion");
  for (const email of [ACCOUNTS.finance, "personne@medicacom.com"]) {
    const answer = page.waitForResponse("**/auth/login");
    await fill(page, email, "mauvais-mot-de-passe");
    expect((await answer).status()).toBe(401);
    await expect(page.getByRole("alert")).toHaveText("Email ou mot de passe incorrect");
  }
  await expect(page).toHaveURL(/\/connexion$/);
});

test("bloque les essais répétés, même avec le bon mot de passe", async ({ page }) => {
  // Seul scénario à employer ce compte : le blocage dure quinze minutes.
  await page.goto("/connexion");
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const answer = page.waitForResponse("**/auth/login");
    await fill(page, ACCOUNTS.pmo, `essai-${attempt}`);
    expect((await answer).status()).toBe(401);
  }
  await fill(page, ACCOUNTS.pmo, PASSWORD);
  await expect(page.getByRole("alert")).toContainText("Trop de tentatives");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("ferme la session à la déconnexion", async ({ page, context }) => {
  await signIn(page, "auditeur");
  await page.goto("/opportunites");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await context.cookies()).toEqual([]);

  await page.goto("/opportunites");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("renvoie à la connexion quand la session a expiré", async ({ page, context }) => {
  await signIn(page, "auditeur");
  await page.goto("/opportunites");
  await expect(page.getByRole("heading", { level: 1, name: "Opportunités" })).toBeVisible();

  await context.clearCookies();
  await page.getByRole("link", { name: "Projets", exact: true }).click();
  await expect(page).toHaveURL(/\/connexion$/);
});
