/** Index des fiches : une par opportunité lisible, avec son état devant le comité. */
import { Link } from "react-router-dom";

import { Page, PageHeader } from "@/app/Layout";
import { EmptyState, ErrorState, Loading, Status } from "@/components/ui";
import { useOpportunities } from "@/features/opportunities/queries";
import { PHASE_LABELS } from "@/lib/format";
import { useSheets } from "./queries";

export default function Sheets() {
  const { data, isLoading, error } = useOpportunities();
  const { data: documents } = useSheets();
  const byOpportunity = new Map(documents?.map((item) => [item.opportunity_id, item]));

  return (
    <>
      <PageHeader title="Fiches projet" subtitle="Le dossier de chaque opportunité, tel que le comité l'examine" />
      <Page>
        {isLoading && <Loading />}
        {error && <ErrorState error={error} />}
        {data?.length === 0 && <EmptyState label="Aucune fiche : elles naissent avec les opportunités." />}
        <ul className="records">
          {data?.map((row) => {
            const sheet = byOpportunity.get(row.id);
            return (
              <li key={row.id}>
                <Link className="record" to={`/fiches/${row.id}`}>
                  <span className="record-main">
                    <strong>{row.title}</strong>
                    <span>
                      {[row.code, row.department_name, PHASE_LABELS[row.phase]].filter(Boolean).join(", ")}
                    </span>
                  </span>
                  <span className="record-status">
                    {sheet ? <Status code={sheet.status} /> : <span className="muted">Jamais soumise</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Page>
    </>
  );
}
