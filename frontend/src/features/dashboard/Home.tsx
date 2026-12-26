/**
 * Aiguillage de la page d'accueil selon les droits de l'utilisateur.
 *
 * Plutôt que onze tableaux de bord distincts, l'application sert la vue la plus
 * pertinente pour le périmètre de chacun : la Direction voit le portefeuille consolidé,
 * un responsable voit son département, un profil sans tableau de bord est renvoyé vers
 * l'écran qui correspond à son métier.
 */
import { Navigate } from "react-router-dom";

import { useAuth } from "@/features/auth/auth";
import DirectionDashboard from "./DirectionDashboard";
import DepartmentDashboard from "./DepartmentDashboard";

export default function Home() {
  const { can, canAny } = useAuth();

  if (can("dashboard.direction")) return <DirectionDashboard />;
  if (can("dashboard.department")) return <DepartmentDashboard />;

  // Profils sans tableau de bord dédié : on ouvre leur écran de travail principal,
  // du plus spécifique au plus général.
  if (can("admin.access")) return <Navigate to="/administration" replace />;
  if (canAny("data.manage", "architecture.manage")) return <Navigate to="/architecture" replace />;
  if (can("finance.manage")) return <Navigate to="/valeur" replace />;
  if (can("portfolio.read")) return <Navigate to="/portefeuille" replace />;
  if (can("finance.read")) return <Navigate to="/valeur" replace />;
  if (can("opportunity.read")) return <Navigate to="/opportunites" replace />;
  if (canAny("user.read", "role.read")) return <Navigate to="/administration" replace />;

  return (
    <div className="content">
      <h1>Aucun écran accessible</h1>
      <p className="prose">
        Votre compte ne porte encore aucun rôle. L'administrateur de votre organisation peut vous en attribuer un.
      </p>
    </div>
  );
}
