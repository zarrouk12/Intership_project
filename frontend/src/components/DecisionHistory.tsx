/** Décisions rendues, de la plus récente à la plus ancienne. */
import type { Approval } from "@/api/types";
import { formatDate } from "@/lib/format";

const DECISIONS: Record<string, string> = {
  go: "Accord",
  no_go: "Refus",
  revision: "Révision demandée",
};

export function DecisionHistory({
  approvals,
  subject,
}: {
  approvals: Approval[];
  /** Ce sur quoi portait la décision : une version, une phase. */
  subject: (approval: Approval) => string | null;
}) {
  const decided = approvals.filter((item) => item.decision !== "en_attente").reverse();
  if (!decided.length) return null;
  return (
    <ul className="history">
      {decided.map((item) => (
        <li key={item.id}>
          <strong>
            {DECISIONS[item.decision] ?? item.decision}
            {subject(item) && `, ${subject(item)}`}
          </strong>
          <span>
            {[item.approver_name, item.decided_on && formatDate(item.decided_on)].filter(Boolean).join(", ")}
          </span>
          {item.comment && <p>{item.comment}</p>}
        </li>
      ))}
    </ul>
  );
}
