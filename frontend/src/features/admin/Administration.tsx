/** Administration : l'organisation, ses comptes et leurs droits. */
import { Page, PageHeader } from "@/app/Layout";
import { Tabs } from "@/components/ui";
import { useAuth } from "@/features/auth/auth";
import { OrganisationTab } from "./OrganisationTab";
import { RolesTab } from "./RolesTab";
import { UsersTab } from "./UsersTab";

export default function Administration() {
  const { can, user } = useAuth();
  const tabs = [
    { key: "organisation", label: "Organisation", permission: "organization.read", content: <OrganisationTab /> },
    { key: "utilisateurs", label: "Utilisateurs", permission: "user.read", content: <UsersTab /> },
    { key: "roles", label: "Rôles", permission: "role.read", content: <RolesTab /> },
  ];
  return (
    <>
      <PageHeader title="Administration" subtitle={user?.organization.name} />
      <Page>
        <Tabs tabs={tabs.filter((tab) => can(tab.permission))} />
      </Page>
    </>
  );
}
