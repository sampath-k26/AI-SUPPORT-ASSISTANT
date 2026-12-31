import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, BookOpen, CheckCircle2, FileText, LoaderCircle, Search, Upload, UploadCloud } from "lucide-react";
import { api, type DocumentTarget } from "../../services/api";
import { keys } from "../../hooks/useWorkspace";
import { formatDate, friendlyFilename } from "../../components/format";
import type { KnowledgeDocument, Session } from "../../types/api";

export function DocumentsView({ session, documents, loading, error, maxPdfBytes, onPreview }: {
  session: Session; documents: KnowledgeDocument[]; loading: boolean; error: boolean; maxPdfBytes: number;
  onPreview: (target: DocumentTarget) => void;
}) {
  const query = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [validationError, setValidationError] = useState("");
  const [dragging, setDragging] = useState(false);
  const upload = useMutation({
    mutationFn: (file: File) => api.upload(session.token, file),
    onSuccess: document => {
      setStatus(friendlyFilename(document.filename) + " was indexed successfully.");
      void query.invalidateQueries({ queryKey: keys.documents(session.userId) });
    },
  });
  const maxPdfMiB = Math.floor(maxPdfBytes / (1024 * 1024));
  function choose(file?: File) {
    if (!file || upload.isPending) return;
    setValidationError("");
    setStatus("");
    upload.reset();
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
      setValidationError("Select a PDF document."); return;
    }
    if (file.size > maxPdfBytes) {
      setValidationError("PDF must be " + maxPdfMiB + " MB or smaller."); return;
    }
    upload.mutate(file);
  }
  const filtered = documents.filter(document => friendlyFilename(document.filename).toLowerCase().includes(search.toLowerCase()));
  return <section className="data-view">
    <div className="view-inner">
      <header className="view-title"><div><h1>Knowledge base</h1><p>Manage the PDF guides your assistant can retrieve and cite.</p></div><button className="primary-button" type="button" onClick={() => fileInput.current?.click()} disabled={upload.isPending}><Upload size={17} /> Upload PDF</button></header>
      <div className="summary-cards">
        <div className="summary-card"><span className="context-icon"><BookOpen size={19}/></span><div><span>Indexed documents</span><strong>{documents.length}</strong></div></div>
        <div className="summary-card"><span className="context-icon"><FileText size={19}/></span><div><span>Indexed pages</span><strong>{documents.reduce((sum, d) => sum + d.pageCount, 0)}</strong></div></div>
      </div>
      <div className={"upload-zone" + (dragging ? " dragging" : "")}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}>
        <input className="sr-only" ref={fileInput} type="file" id="pdf-upload" aria-label="Select PDF" accept=".pdf,application/pdf" disabled={upload.isPending} onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
        <span className="upload-icon">{upload.isPending ? <LoaderCircle size={27} className="spin" /> : <UploadCloud size={27} strokeWidth={1.6} />}</span>
        <div><strong>{upload.isPending ? "Indexing PDF…" : "Drag and drop a PDF here"}</strong><p>{upload.isPending ? "Extracting pages and generating embeddings." : "Text-based PDF, up to " + maxPdfMiB + " MB and 100 pages."}</p></div>
        <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()} disabled={upload.isPending}>Browse files</button>
      </div>
      {(validationError || upload.isError) && <div role="alert" className="error-banner"><AlertCircle size={18}/><span>{validationError || upload.error?.message}</span></div>}
      {status && <div role="status" className="success-banner"><CheckCircle2 size={18}/>{status}</div>}
      <div className="list-panel">
        <div className="list-toolbar"><h2>Documents <span className="count-tag">{documents.length}</span></h2><label className="search-box"><Search size={16}/><span className="sr-only">Search documents</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search documents" /></label></div>
        {loading ? <div className="loading-panel"><LoaderCircle className="spin" size={23}/> Loading documents…</div>
          : error ? <div className="empty-list"><AlertCircle size={24}/><h3>Unable to load documents</h3><p>Check your connection and refresh.</p></div>
          : filtered.length ? <div className="document-list">{filtered.map(document => <button className="document-row" type="button" key={document.id} onClick={() => onPreview({documentId: document.id, filename: document.filename, page: 1})}><span className="document-icon"><FileText size={22}/></span><span className="document-name"><strong>{friendlyFilename(document.filename)}</strong><small>{document.pageCount} pages · {formatDate(document.createdAt)}</small></span><span className="document-scope">{document.ownerId ? "Private" : "Shared"}</span><span className="indexed-tag"><span/> Indexed</span><ArrowUpRight size={17}/></button>)}</div>
          : <div className="empty-list"><span className="empty-icon"><BookOpen size={27}/></span><h3>{search ? "No matching documents" : "No indexed documents yet"}</h3><p>{search ? "Try a different search." : "Upload an IT guide to get document-grounded answers."}</p>{!search && <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()} disabled={upload.isPending}>Upload a PDF</button>}</div>}
      </div>
    </div>
  </section>;
}
