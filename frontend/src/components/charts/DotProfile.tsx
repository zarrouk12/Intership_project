/** Profil de notes sur une échelle, face à un seuil. */
export interface ProfileItem {
  key: string;
  label: string;
  /** Absente tant que la dimension n'est pas évaluée. */
  value: number | null;
}

export function DotProfile({ items, max, threshold }: { items: ProfileItem[]; max: number; threshold: number }) {
  const place = (value: number) => `${(value / max) * 100}%`;
  return (
    <ul className="profile">
      {items.map((item) => (
        <li key={item.key}>
          <span>{item.label}</span>
          <span className="profile-track">
            <span className="profile-threshold" style={{ left: place(threshold) }} />
            {item.value !== null && (
              <>
                <span className={item.value < threshold ? "profile-stem low" : "profile-stem"} style={{ width: place(item.value) }} />
                <span className={item.value < threshold ? "profile-dot low" : "profile-dot"} style={{ left: place(item.value) }} />
              </>
            )}
          </span>
          <b>{item.value === null ? <span className="muted">À évaluer</span> : item.value.toLocaleString("fr-FR")}</b>
        </li>
      ))}
    </ul>
  );
}
