/** Projets du périmètre : phase, prochaine gate, avancement. */
import { Link } from "react-router-dom";

import type { ProjectListItem } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { ChartPanel } from "@/components/charts/ChartPanel";
import { Gantt } from "@/components/charts/Gantt";
import { EmptyState, ErrorState, Loading, Meter, Section, Status } from "@/components/ui";
import { PHASE_LABELS, formatDate, formatPercent, plural } from "@/lib/format";
import { useProjects } from "./queries";

function ProjectList({ projects }: { projects: ProjectListItem[] }) {
  return (
    <ul className="records">
      {projects.map((project) => (
        <li key={project.id}>
          <Link className="record" to={`/projets/${project.id}`}>
            <span className="record-main">
              <strong>{project.name}</strong>
              <span>
                {project.code}, {PHASE_LABELS[project.phase]?.toLowerCase()}
                {project.next_gate_date && `, gate le ${formatDate(project.next_gate_date)}`}
              </span>
            </span>
            <span className="record-status">{project.status !== "actif" && <Status code={project.status} />}</span>
            <span className="record-progress">
              {formatPercent(project.progress)}
              <Meter ratio={project.progress / 100} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const GATES = [
  { label: "Prochaine gate", color: "var(--ink)", diamond: true },
  { label: "Gate en retard", color: "var(--red)", diamond: true },
  { label: "Aujourd'hui", color: "var(--series-2)", line: true },
];

function Schedule({ projects }: { projects: ProjectListItem[] }) {
  const phases = projects[0].stages.map((stage, index) => ({ label: stage.name, color: `var(--step-${index + 1})` }));
  return (
    <ChartPanel
      title="Calendrier"
      legend={[...phases, ...GATES]}
      table={{
        columns: ["Projet", "Phase", "Début", "Prochaine gate"],
        rows: projects.map((project) => [
          project.name,
          PHASE_LABELS[project.phase] ?? project.phase,
          project.start_date ? formatDate(project.start_date) : "Non fixé",
          project.next_gate_date ? formatDate(project.next_gate_date) : "Non fixée",
        ]),
      }}
    >
      <Gantt
        rows={projects.map((project) => ({
          key: project.id,
          label: project.name,
          to: `/projets/${project.id}`,
          bars: project.stages.flatMap((stage, index) =>
            stage.start_date ? [{ label: stage.name, from: stage.start_date, to: stage.end_date, step: index + 1 }] : [],
          ),
          gate: project.next_gate_date
            ? { label: project.next_gate_label ?? "Prochaine gate", date: project.next_gate_date }
            : null,
        }))}
      />
    </ChartPanel>
  );
}

export default function Projects() {
  const { data, isLoading, error } = useProjects();
  const closed = data?.filter((project) => ["termine", "arrete"].includes(project.status)) ?? [];
  const open = data?.filter((project) => !closed.includes(project)) ?? [];

  return (
    <>
      <PageHeader title="Projets" subtitle={data && plural(open.length, "projet en cours", "projets en cours")} />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data?.length === 0 && (
          <EmptyState label="Aucun projet. Un projet s'ouvre quand le comité approuve une fiche." />
        )}
        {open.length > 0 && (
          <>
            <Schedule projects={open} />
            <Section title="Avancement">
              <ProjectList projects={open} />
            </Section>
          </>
        )}
        {closed.length > 0 && (
          <Section title="Clos">
            <ProjectList projects={closed} />
          </Section>
        )}
      </Page>
    </>
  );
}
