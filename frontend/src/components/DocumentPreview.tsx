import { useEffect, useState } from "react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { api, type DocumentTarget } from "../services/api";
import { Modal } from "./Modal";
import { friendlyFilename } from "./format";

export function DocumentPreview({ token, target, onClose }: { token: string; target: DocumentTarget; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    api.pdf(token, target.documentId).then(blob => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(err => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [token, target.documentId]);
  return <Modal title={friendlyFilename(target.filename)} onClose={onClose} wide>
    <div className="preview-meta"><span>PDF · Page {target.page}</span>{url && <a href={url + "#page=" + target.page} target="_blank" rel="noreferrer" className="text-link">Open in new tab <ExternalLink size={14} /></a>}</div>
    {error ? <p className="error-banner" role="alert">{error}</p> : url ? <iframe className="pdf-frame" src={url + "#page=" + target.page} title={target.filename} /> : <div className="loading-panel"><LoaderCircle className="spin" size={24} /> Loading document…</div>}
  </Modal>;
}
