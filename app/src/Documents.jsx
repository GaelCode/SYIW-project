import React, { useEffect, useState } from "react";

const names = {
  constat: "Constat", photo_degats: "Photo des dégâts", devis_reparation: "Devis de réparation",
  facture_soins: "Facture de soins", justificatif_voyage: "Justificatif de voyage",
  justificatif_incident: "Justificatif d’incident",
};
const statuses = { MISSING: "À fournir", INVALID: "À remplacer", VALID: "Validée" };

async function send(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Le service de documents est indisponible.");
  return data;
}

export default function Documents({ claimId }) {
  const url = "/api/claims/" + encodeURIComponent(claimId) + "/documents";
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    send(url + "/validate", { method: "POST", signal: controller.signal })
      .then(data => setDocuments(data.documents))
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [url, revision]);

  async function upload(event, name) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get("file");
    setError("");
    setNotice("");
    if (file.size > 5 * 1024 * 1024 || file.size === 0) {
      setError("Choisissez un fichier non vide de 5 Mio maximum.");
      return;
    }
    body.set("documentType", name);
    setBusy(name);
    try {
      await send(url, { method: "POST", body });
      form.reset();
      setNotice(file.name + " a été enregistré.");
      const result = await send(url + "/validate", { method: "POST" });
      setDocuments(result.documents);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  return <section className="attachments">
    <h2>Pièces justificatives</h2>
    <p>Choisissez un fichier par pièce, de 5 Mio maximum.</p>
    {documents.map(({ name, status }) => (
      <form key={name} onSubmit={event => upload(event, name)}>
        <label>{names[name] || name} · {statuses[status] || status}
          <input type="file" name="file" required disabled={Boolean(busy)} />
        </label>
        <button disabled={Boolean(busy)}>{busy === name ? "Envoi…" : "Envoyer"}</button>
      </form>
    ))}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error} <button type="button" onClick={() => {
      setError(""); setRevision(value => value + 1);
    }}>Actualiser les pièces</button></p>}
  </section>;
}
