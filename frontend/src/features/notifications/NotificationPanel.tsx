import { useNavigate } from "react-router-dom";

import type { Notification } from "@/api/types";
import { Dialog } from "@/components/Dialog";
import { EmptyState, ErrorState, Loading } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useMarkRead, useNotifications } from "./queries";

const TARGETS: Record<string, string> = { opportunity: "/fiches", project: "/projets" };

export function NotificationPanel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data, isLoading, error } = useNotifications();
  const markRead = useMarkRead();
  const unread = data?.some((item) => !item.is_read);

  function open(item: Notification) {
    if (!item.is_read) markRead.mutate(item.id);
    const target = item.entity_type && TARGETS[item.entity_type];
    if (target && item.entity_id) {
      onClose();
      navigate(`${target}/${item.entity_id}`);
    }
  }

  return (
    <Dialog
      title="Notifications"
      placement="right"
      onClose={onClose}
      footer={
        unread && (
          <button
            type="button"
            className="btn"
            disabled={markRead.isPending}
            onClick={() => markRead.mutate(undefined)}
          >
            Tout marquer comme lu
          </button>
        )
      }
    >
      {isLoading && <Loading />}
      {error && <ErrorState error={error} />}
      {data?.length === 0 && (
        <EmptyState label="Aucune notification. Les fiches soumises et les décisions du comité s'affichent ici." />
      )}
      <ul className="notices">
        {data?.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={item.is_read ? "notice" : "notice unread"}
              onClick={() => open(item)}
            >
              <strong>
                {item.title}
                {!item.is_read && <span className="visually-hidden"> (non lue)</span>}
              </strong>
              {item.body && <span>{item.body}</span>}
              <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
