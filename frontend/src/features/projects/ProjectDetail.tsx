/** Un projet : ses phases, la gate en cours, puis risques, jalons, tâches et incidents. */
import { Link, useParams } from "react-router-dom";

import type { Milestone, ProjectDetail as Data } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Gantt } from "@/components/charts/Gantt";
import type { GanttRow } from "@/components/charts/Gantt";
import { Share } from "@/components/charts/Share";
import { RiskPanel } from "@/components/charts/panels";
import { DecisionButtons } from "@/components/DecisionDialog";
import type { DecisionChoice } from "@/components/DecisionDialog";
import { DecisionHistory } from "@/components/DecisionHistory";
import { ErrorState, Figure, Loading, Meter, Section, Status } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { formatDate, formatEuro, formatPercent, severityLabel } from "@/lib/format";
import { TrackingList } from "./TrackingList";
import { useIssues, useMilestones, usePassGate, useProject, useTasks } from "./queries";

const PROGRESS = { a_faire: "À faire", en_cours: "En cours", termine: "Terminé" };
const LEVELS = [1, 2, 3, 4, 5].map((value) => ({ value, label: `${value} sur 5` }));

function Stages({ project }: { project: Data }) {
  return (
    <ol className="stages">
      {project.stages.map((stage) => {
        const state = stage.gate_passed
          ? stage.end_date
            ? `Franchie le ${formatDate(stage.end_date)}`
            : "Franchie"
          : stage.status === "arrete"
            ? "Arrêtée"
            : stage.code === project.phase
              ? "En cours"
              : "À venir";
        const current = stage.code === project.phase && !stage.gate_passed;
        return (
          <li
            key={stage.id}
            className={stage.gate_passed ? "done" : current ? "current" : undefined}
            aria-current={current ? "step" : undefined}
          >
            <strong>{stage.name}</strong>
            <span>{state}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Phases déjà ouvertes et jalons datés, sur la même échelle de temps. */
function Schedule({ project, milestones }: { project: Data; milestones: Milestone[] }) {
  const rows: GanttRow[] = [
    ...project.stages.flatMap((stage, index) =>
      stage.start_date
        ? [{
            key: `phase-${stage.id}`,
            label: stage.name,
            bars: [{ label: stage.name, from: stage.start_date, to: stage.end_date, step: index + 1 }],
            gate:
              stage.code === project.phase && project.next_gate_date && !stage.gate_passed
                ? { label: project.next_gate_label ?? "Gate", date: project.next_gate_date }
                : null,
          }]
        : [],
    ),
    ...milestones.flatMap((item) => {
      const date = item.achieved_on ?? item.due_date;
      return date
        ? [{ key: `jalon-${item.id}`, label: item.name, detail: "Jalon", bars: [],
            gate: { label: item.name, date, done: Boolean(item.achieved_on) } }]
        : [];
    }),
  ];
  if (!rows.length) return null;
  return (
    <ChartPanel
      title="Calendrier"
      legend={[
        { label: "Gate ou jalon", color: "var(--ink)", diamond: true },
        { label: "En retard", color: "var(--red)", diamond: true },
        { label: "Aujourd'hui", color: "var(--series-2)", line: true },
      ]}
      table={{
        columns: ["Étape", "Début", "Fin"],
        rows: rows.map((row) => [
          row.label,
          formatDate(row.bars[0]?.from ?? row.gate?.date),
          row.bars[0] && !row.bars[0].to ? "En cours" : formatDate(row.bars[0]?.to ?? row.gate?.date),
        ]),
      }}
    >
      <Gantt rows={rows} />
    </ChartPanel>
  );
}

function Gate({ project }: { project: Data }) {
  const { can } = useAuth();
  const pass = usePassGate(project.id);
  const stage = project.stages.find((item) => item.code === project.phase);
  if (!stage || stage.gate_passed || ["termine", "arrete", "suspendu"].includes(project.status)) return null;

  const next = project.stages[project.stages.indexOf(stage) + 1];
  const choices: DecisionChoice[] = [
    { decision: "go", label: "Valider la gate",
      consequence: next
        ? `Le projet passe en phase « ${next.name} » et le portefeuille est mis à jour.`
        : "C'est la dernière phase : le projet est terminé." },
    { decision: "revision", label: "Demander un complément",
      consequence: "Le projet reste dans cette phase. Votre demande est inscrite dans l'historique." },
    { decision: "no_go", label: "Arrêter le projet",
      consequence: "Le projet et son opportunité sont clos. Cette décision est définitive." },
  ];

  return (
    <Section
      title={`Gate : ${stage.name}`}
      note={project.next_gate_date && `Revue prévue le ${formatDate(project.next_gate_date)}`}
    >
      {stage.gate_criteria && stage.gate_criteria.length > 0 && (
        <>
          <p>Pour franchir cette phase :</p>
          <ul className="criteria">
            {stage.gate_criteria.map((criterion) => (
              <li key={criterion}>{criterion}</li>
            ))}
          </ul>
        </>
      )}
      {can("project.validate_gate") && (
        <DecisionButtons
          choices={choices}
          onDecide={(payload) => pass.mutateAsync({ stage_code: stage.code, ...payload })}
        />
      )}
    </Section>
  );
}

export default function ProjectDetail() {
  const id = Number(useParams().id);
  const { can } = useAuth();
  const { data: project, isLoading, error } = useProject(id);
  const { data: milestones } = useMilestones(id);
  const { data: tasks } = useTasks(id);
  const { data: issues } = useIssues(id);

  const stageNames = Object.fromEntries(project?.stages.map((stage) => [stage.code, stage.name]) ?? []);
  const facts = (...values: (string | null | undefined | false)[]) => values.filter(Boolean).join(", ");

  return (
    <>
      <PageHeader
        title={project?.name ?? "Projet"}
        subtitle={
          project && (
            <>
              {project.code}, <Status code={project.status} />
            </>
          )
        }
        actions={
          project?.opportunity_id &&
          can("sheet.read") && (
            <Link className="btn" to={`/fiches/${project.opportunity_id}`}>
              Ouvrir la fiche
            </Link>
          )
        }
      />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {project && (
          <>
            <Stages project={project} />
            <dl className="summary">
              <Figure label="Avancement" value={formatPercent(project.progress)}>
                <Meter ratio={project.progress / 100} />
              </Figure>
              <Figure
                label="Budget engagé"
                value={formatEuro(project.committed_eur)}
                note={project.budget_eur > 0 ? `sur ${formatEuro(project.budget_eur)}` : "Budget non fixé"}
              />
              <Figure label="Sponsor" value={project.sponsor ?? "À désigner"} />
              <Figure label="Responsable métier" value={project.business_owner ?? "À désigner"} />
            </dl>

            <Gate project={project} />

            <div className="split">
              <Schedule project={project} milestones={milestones ?? []} />
              <RiskPanel risks={project.risks.filter((risk) => ["ouvert", "en_attente"].includes(risk.status))} />
            </div>

            <div className="split split-even">
              <TrackingList
                projectId={id}
                collection="risks"
                title="Risques"
                addLabel="Ajouter un risque"
                empty="Aucun risque déclaré."
                items={project.risks}
                statuses={{ ouvert: "Ouvert", en_attente: "En attente", maitrise: "Maîtrisé", clos: "Clos" }}
                fields={[
                  { name: "title", label: "Risque", required: true },
                  { name: "category", label: "Catégorie" },
                  { name: "probability", label: "Probabilité", type: "number", options: LEVELS },
                  { name: "impact", label: "Impact", type: "number", options: LEVELS },
                  { name: "owner", label: "Responsable" },
                ]}
                render={(risk) => ({
                  name: risk.title,
                  details: facts(
                    `${severityLabel(risk.severity)} (${risk.score} sur 25)`,
                    risk.owner,
                    risk.mitigations.length > 0 && risk.mitigations.map((item) => item.action).join(" ; "),
                  ),
                })}
              />
              <TrackingList
                projectId={id}
                collection="milestones"
                title="Jalons"
                addLabel="Ajouter un jalon"
                empty="Aucun jalon planifié."
                items={milestones}
                statuses={PROGRESS}
                fields={[
                  { name: "name", label: "Jalon", required: true },
                  { name: "due_date", label: "Échéance", type: "date" },
                ]}
                render={(item) => ({
                  name: item.name,
                  details: item.achieved_on
                    ? `Atteint le ${formatDate(item.achieved_on)}`
                    : item.due_date
                      ? `Prévu le ${formatDate(item.due_date)}`
                      : "Sans échéance",
                })}
              />
              <TrackingList
                projectId={id}
                collection="tasks"
                title="Tâches"
                addLabel="Ajouter une tâche"
                empty="Aucune tâche."
                items={tasks}
                summary={
                  tasks && tasks.length > 0 && (
                    <Share
                      parts={[
                        { status: "termine", label: "Terminées", color: "var(--step-4)" },
                        { status: "en_cours", label: "En cours", color: "var(--step-1)" },
                        { status: "a_faire", label: "À faire", color: "var(--border-strong)" },
                      ].map((part) => ({ ...part, count: tasks.filter((task) => task.status === part.status).length }))}
                    />
                  )
                }
                statuses={PROGRESS}
                fields={[
                  { name: "title", label: "Tâche", required: true },
                  { name: "assignee", label: "Confiée à" },
                  { name: "due_date", label: "Échéance", type: "date" },
                ]}
                render={(task) => ({
                  name: task.title,
                  details: facts(task.assignee, task.due_date && `pour le ${formatDate(task.due_date)}`) || "Non attribuée",
                })}
              />
              <TrackingList
                projectId={id}
                collection="issues"
                title="Incidents"
                addLabel="Déclarer un incident"
                empty="Aucun incident."
                items={issues}
                statuses={{ ouvert: "Ouvert", en_cours: "En cours", resolu: "Résolu" }}
                fields={[
                  { name: "title", label: "Incident", required: true },
                  { name: "severity", label: "Gravité",
                    options: [
                      { value: "faible", label: "Faible" },
                      { value: "moyenne", label: "Moyenne" },
                      { value: "elevee", label: "Élevée" },
                      { value: "critique", label: "Critique" },
                    ] },
                  { name: "owner", label: "Responsable" },
                ]}
                render={(issue) => ({
                  name: issue.title,
                  details: facts(
                    `Gravité ${issue.severity.replace("elevee", "élevée")}`,
                    issue.owner,
                    issue.opened_on && `ouvert le ${formatDate(issue.opened_on)}`,
                  ),
                })}
              />
            </div>

            {project.approvals.length > 0 && (
              <Section title="Décisions de gate">
                <DecisionHistory
                  approvals={project.approvals}
                  subject={(item) => (item.stage_code ? (stageNames[item.stage_code] ?? item.stage_code) : null)}
                />
              </Section>
            )}
          </>
        )}
      </Page>
    </>
  );
}
