import React, { useEffect, useState } from "react";
import Documents from "./Documents.jsx";

const statusNames = {
  SUBMITTED: "Déclaré", REJECTED_IDENTITY: "Refusé après vérification de l’identité",
  REJECTED_POLICY: "Refusé après vérification du contrat", REJECTED_FRAUD_RISK: "Refusé après contrôle du risque",
  AWAITING_DOCUMENTS: "En attente de pièces", SUSPENDED: "Suspendu",
  REJECTED_DOCUMENTS: "Refusé après examen des pièces", REJECTED_EXPERT: "Refusé par l’expert",
  REJECTED_PAYMENT: "Paiement refusé", APPROVED: "Approuvé", PAID: "Payé",
};

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });

async function read(url, signal) {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 404 ? "Sinistre introuvable." : "Service indisponible.");
  return response.json();
}

function Timeline({ title, result, empty, render }) {
  return <section className="tracking">
    <h2>{title}</h2>
    {result.status === "rejected" ? <p role="alert">Chargement impossible. {result.reason.message}</p>
      : result.value.length === 0 ? <p>{empty}</p>
      : <ol>{result.value.map(item => <li key={item.id}>
          <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
          {render(item)}
        </li>)}</ol>}
  </section>;
}

export default function ClaimTracking({ claimId }) {
  const [results, setResults] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const base = "/api/claims/" + encodeURIComponent(claimId);
    Promise.allSettled(["", "/history", "/notifications"].map(path => read(base + path, controller.signal)))
      .then(data => { if (!controller.signal.aborted) setResults(data); });
    return () => controller.abort();
  }, [claimId, revision]);

  if (!results) return <p role="status">Chargement du dossier…</p>;
  const [claim, history, notifications] = results;
  const refresh = () => setRevision(value => value + 1);
  if (claim.status === "rejected") return <section>
    <p role="alert">{claim.reason.message}</p><button onClick={refresh}>Réessayer</button>
  </section>;

  const current = claim.value;
  return <>
    <section className="tracking">
      <h2>Statut du sinistre</h2>
      <strong>{statusNames[current.status] || current.status}</strong>
      <p>{current.firstName} {current.lastName} · Contrat {current.policyNumber}</p>
      <button onClick={refresh}>Actualiser le suivi</button>
    </section>
    <Timeline title="Historique" result={history} empty="Aucune étape enregistrée."
      render={entry => <>
        <strong>{entry.step === "SUBMISSION" ? "Déclaration reçue" : entry.step}</strong>
        <span>{statusNames[entry.status] || entry.status}</span>
        {entry.comment && <span>{entry.comment}</span>}
      </>} />
    <Timeline title="Notifications" result={notifications} empty="Aucune notification pour ce dossier."
      render={notification => <span>{notification.message}</span>} />
    <Documents claimId={claimId} />
  </>;
}
