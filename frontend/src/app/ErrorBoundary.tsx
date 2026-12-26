/**
 * Filet de sécurité d'un écran : s'il échoue, le menu reste utilisable.
 *
 * Le cas courant est une mise en ligne pendant une session ouverte : les fichiers de
 * l'ancienne version n'existent plus, et recharger la page suffit.
 */
import { Component } from "react";
import type { ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="content" role="alert">
        <h1>Cet écran n'a pas pu s'afficher</h1>
        <p className="prose">Rechargez la page. Si le problème revient, prévenez votre administrateur.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Recharger la page
        </button>
      </div>
    );
  }
}
