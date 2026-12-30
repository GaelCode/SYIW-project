import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [claimId, setClaimId] = useState("");

  async function submitClaim(event) {
    event.preventDefault();
    if (pending) return;
    const claim = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(claim),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "La déclaration a échoué.");
      } else if (data.id) {
        setClaimId(data.id);
      } else {
        setError("Le serveur n’a pas renvoyé le numéro de dossier.");
      }
    } catch {
      setError("Impossible de confirmer la déclaration. Vérifiez la connexion au service.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main>
      <h1>Mes sinistres</h1>
      {claimId ? (
        <section role="status">
          <h2>Déclaration enregistrée</h2>
          <p>Votre numéro de dossier</p>
          <strong className="number">{claimId}</strong>
          <p><button onClick={() => setClaimId("")}>Nouvelle déclaration</button></p>
        </section>
      ) : (
        <form onSubmit={submitClaim}>
          <h2>Déclarer un sinistre</h2>
          <fieldset disabled={pending}>
            <legend>Assuré</legend>
            <label>Identifiant client<input name="customerId" required /></label>
            <label>Prénom<input name="firstName" autoComplete="given-name" required /></label>
            <label>Nom<input name="lastName" autoComplete="family-name" required /></label>
            <label>Adresse e-mail<input name="email" type="email" autoComplete="email" required /></label>
          </fieldset>
          <fieldset disabled={pending}>
            <legend>Sinistre</legend>
            <label>Numéro de contrat<input name="policyNumber" placeholder="POL-1234" required /></label>
            <label>Type de sinistre<select name="claimType">
              <option value="AUTO">Automobile</option>
              <option value="HOME">Habitation</option>
              <option value="HEALTH">Santé</option>
              <option value="TRAVEL">Voyage</option>
            </select></label>
            <label>Montant réclamé (€)<input name="claimedAmount" type="number" step="0.01" min="0.01" max="9999999999.99" required /></label>
            <label className="wide">Description<textarea name="description" rows="3" maxLength="500" required /></label>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={pending}>{pending ? "Envoi en cours…" : "Envoyer la déclaration"}</button>
        </form>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
