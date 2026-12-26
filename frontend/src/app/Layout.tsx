/** Coquille : menu fixe sur grand écran, tiroir en dessous de 1024 px. */
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

import { Dialog } from "@/components/Dialog";
import { IconBell, IconCross, IconLogout, IconMenu } from "@/components/Icons";
import { useAuth } from "@/features/auth/auth";
import { NotificationPanel } from "@/features/notifications/NotificationPanel";
import { useNotifications } from "@/features/notifications/queries";
import { formatDate } from "@/lib/format";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { NAVIGATION } from "./navigation";

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark">
        <IconCross size={18} />
      </span>
      Medicacom AOI
    </Link>
  );
}

function Menu({ unread, onNotifications }: { unread: number; onNotifications: () => void }) {
  const { canAny } = useAuth();
  const groups = NAVIGATION.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => canAny(...entry.permissions)),
  })).filter((group) => group.entries.length > 0);

  return (
    <nav className="nav" aria-label="Navigation principale">
      <button type="button" className="nav-item" onClick={onNotifications}>
        <IconBell size={18} />
        Notifications
        {unread > 0 && <span className="nav-count">{unread}</span>}
      </button>
      {groups.map((group) => (
        <div key={group.title} className="nav-group">
          <div className="nav-title">{group.title}</div>
          {group.entries.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} className="nav-item">
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Account({ onProfile }: { onProfile: () => void }) {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="account">
      <button type="button" className="account-name" onClick={onProfile}>
        {user.full_name}
        <span>{user.primary_role?.label ?? user.job_title ?? "Sans rôle"}</span>
      </button>
      <button type="button" className="icon-button" onClick={() => void logout()} aria-label="Se déconnecter">
        <IconLogout size={18} />
      </button>
    </div>
  );
}

function Profile({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  const list = (items: { name: string }[]) => items.map((item) => item.name).join(", ");
  const facts: [string, string][] = [
    ["Adresse e-mail", user.email],
    ["Organisation", user.organization.name],
    [user.roles.length > 1 ? "Rôles" : "Rôle", user.roles.map((role) => role.label).join(", ") || "Aucun"],
    ["Périmètre", user.scope.level_label],
    ["Départements", list(user.departments) || "Aucun rattachement"],
    ["Sites", list(user.sites) || "Aucun rattachement"],
    ["Dernière connexion", formatDate(user.last_login_at)],
  ];
  return (
    <Dialog title={user.full_name} onClose={onClose}>
      <dl className="facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <details className="disclosure">
        <summary>{user.permissions.length} permissions actives</summary>
        <p className="code-list">{user.permissions.join(", ")}</p>
      </details>
    </Dialog>
  );
}

type Panel = "menu" | "profile" | "notifications" | null;

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [panel, setPanel] = useState<Panel>(null);
  const { data: notifications } = useNotifications();
  const unread = notifications?.filter((item) => !item.is_read).length ?? 0;

  // Au changement de page : haut de page, panneaux fermés, focus dans le contenu.
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    setPanel(null);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const menu = (
    <>
      <Menu unread={unread} onNotifications={() => setPanel("notifications")} />
      <Account onProfile={() => setPanel("profile")} />
    </>
  );

  return (
    <div className="app">
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      {wide ? (
        <aside className="sidebar">
          <Brand />
          {menu}
        </aside>
      ) : (
        <header className="mobile-bar">
          <button type="button" className="icon-button" onClick={() => setPanel("menu")} aria-label="Ouvrir le menu">
            <IconMenu size={22} />
          </button>
          <Brand />
          <button
            type="button"
            className="icon-button"
            onClick={() => setPanel("notifications")}
            aria-label={unread > 0 ? `Notifications, ${unread} non lues` : "Notifications"}
          >
            <IconBell size={20} />
            {unread > 0 && <span className="nav-count">{unread}</span>}
          </button>
        </header>
      )}
      <main id="contenu" className="main" ref={main} tabIndex={-1}>
        {children}
      </main>

      {panel === "menu" && !wide && (
        <Dialog title="Menu" placement="left" onClose={() => setPanel(null)}>
          {menu}
        </Dialog>
      )}
      {panel === "profile" && <Profile onClose={() => setPanel(null)} />}
      {panel === "notifications" && <NotificationPanel onClose={() => setPanel(null)} />}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  leading,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} | Medicacom AOI`;
  }, [title]);
  return (
    <header className="page-head">
      {leading}
      <div className="page-title">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="content">{children}</div>;
}
