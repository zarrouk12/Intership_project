import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { API, createOpportunity, json, openAs, signIn } from "./support";

async function submitToCommittee(page: Page) {
  await page.getByRole("button", { name: "Soumettre au comité" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Soumettre" }).click();
  await expect(page.getByText(/attend la décision du comité/)).toBeVisible();
}

async function decide(page: Page, choice: string, comment?: string) {
  await page.getByRole("button", { name: choice }).click();
  const dialog = page.getByRole("dialog");
  if (comment) await dialog.getByRole("textbox").fill(comment);
  await dialog.getByRole("button", { name: choice }).click();
  await expect(dialog).toBeHidden();
}

async function openNotice(page: Page, title: string, subject: string) {
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: title }).filter({ hasText: subject }).click();
}

test("du dépôt au projet : soumission, accord, puis première gate", async ({ page, browser }) => {
  const title = "Relances commerciales assistées";

  // Le responsable dépose son besoin, étape par étape.
  await signIn(page, "commercial");
  await page.goto("/opportunites/nouvelle");
  const next = page.getByRole("button", { name: "Continuer" });
  await next.click();
  await expect(page.getByText("Ce champ est nécessaire pour qualifier le besoin.").first()).toBeVisible();
  await page.getByLabel(/Intitulé de l'opportunité/).fill(title);
  await page.getByLabel(/Comment le processus fonctionne/).fill("Chaque relance est écrite à la main.");
  await next.click();
  while (await next.isVisible()) await next.click();
  await page.getByRole("button", { name: "Créer l'opportunité" }).click();

  // Il la soumet, mais ne peut pas décider de son propre dossier.
  await expect(page).toHaveURL(/\/fiches\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await submitToCommittee(page);
  await expect(page.getByRole("button", { name: "Approuver" })).toHaveCount(0);

  // La Direction, prévenue, ouvre la fiche depuis sa notification et approuve.
  const direction = await openAs(browser, "direction");
  await direction.goto("/");
  await openNotice(direction, "Fiche à examiner en comité", title);
  await expect(direction.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await decide(direction, "Approuver");
  await expect(direction.getByText("Le comité a approuvé la version 1.")).toBeVisible();

  // Le projet existe, déjà en cadrage. Sa gate le fait passer en POC.
  await direction.getByRole("link", { name: /Ouvrir le projet PRJ-/ }).click();
  await expect(direction.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const current = direction.locator('[aria-current="step"]');
  await expect(current).toContainText("Cadrage");
  await decide(direction, "Valider la gate");
  await expect(current).toContainText("POC");

  // L'auteur l'apprend, et sa fiche suit la phase du projet.
  await page.reload();
  await openNotice(page, "Fiche approuvée par le comité", title);
  await expect(page.getByRole("main")).toContainText("Le comité a approuvé la version 1.");
  await expect(page.locator("header").filter({ hasText: title })).toContainText(/, poc,/);
});

test("une révision motivée revient à l'auteur, puis un rejet clôt le dossier", async ({ page, browser }) => {
  await signIn(page, "production");
  const { id } = await createOpportunity(page, "Contrôle visuel des flacons");
  await page.goto(`/fiches/${id}`);
  await submitToCommittee(page);

  const direction = await openAs(browser, "direction");
  await direction.goto(`/fiches/${id}`);

  // Sans motif, la demande ne part pas.
  await direction.getByRole("button", { name: "Demander une révision" }).click();
  const dialog = direction.getByRole("dialog");
  await dialog.getByRole("button", { name: "Demander une révision" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Indiquez le motif");
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await decide(direction, "Demander une révision", "Chiffrez le taux de rebut actuel.");

  await page.reload();
  await expect(page.getByText("Le comité demande une révision avant de se prononcer.")).toBeVisible();
  await expect(page.getByText("Chiffrez le taux de rebut actuel.")).toBeVisible();
  await submitToCommittee(page);
  await expect(page.getByText(/La version 2 attend/)).toBeVisible();

  await direction.reload();
  await decide(direction, "Rejeter", "Le gain ne couvre pas la validation.");
  await expect(direction.getByText("Le comité a rejeté ce dossier.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Le comité a rejeté ce dossier.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Soumettre au comité" })).toHaveCount(0);
  const sheet = await json<{ project: { id: number | null } }>(
    await page.request.get(`${API}/sheets/opportunity/${id}/preview`),
  );
  expect(sheet.project.id).toBeNull();
});
