import { ArrowUpRight, BookOpen, Brain, Circle, Laptop, Monitor, Ticket, UserRound } from "lucide-react";
import type { KnowledgeDocument, Memory, Ticket as TicketType } from "../types/api";
import type { Page } from "./Sidebar";

export function ContextPanel({ documents, memory, tickets, onPage }: { documents: KnowledgeDocument[]; memory: Memory; tickets: TicketType[]; onPage: (page: Page) => void }) {
  const facts = [
    { label: "Operating system", value: memory.operatingSystem, icon: Monitor },
    { label: "Device", value: memory.device, icon: Laptop },
    { label: "Name", value: memory.preferredName, icon: UserRound },
  ].filter(item => item.value);
  return <aside className="context-panel" aria-label="Workspace context">
    <div className="context-title"><h2>Workspace context</h2><p>Information available to your assistant.</p></div>
    <section className="context-section">
      <div className="context-section-heading"><span className="context-icon"><BookOpen size={18} /></span><h3>Knowledge base</h3></div>
      <div className="context-metric"><strong>{documents.length}</strong><span> indexed {documents.length === 1 ? "document" : "documents"}</span></div>
      <p>{documents.length ? "The assistant can cite pages from your available documents." : "Add a PDF to enable document-grounded answers."}</p>
      <button type="button" className="text-link" onClick={() => onPage("knowledge")}>View knowledge base <ArrowUpRight size={14} /></button>
    </section>
    <section className="context-section">
      <div className="context-section-heading"><span className="context-icon"><Brain size={18} /></span><h3>Personal memory</h3></div>
      {facts.length ? <dl className="fact-list">{facts.map(({ label, value, icon: Icon }) => <div key={label}><Icon size={15} /><div><dt>{label}</dt><dd>{value}</dd></div></div>)}</dl>
        : <div className="context-empty"><span className="mini-dot" /><p>No saved details yet. Your assistant will remember preferences you share.</p></div>}
      <div className="memory-note"><Circle size={7} fill="currentColor" /> Persistent across conversations</div>
    </section>
    <section className="context-section context-tickets">
      <div className="context-section-heading"><span className="context-icon"><Ticket size={18} /></span><h3>Support tickets</h3></div>
      <div className="context-metric"><strong>{tickets.length}</strong><span> open {tickets.length === 1 ? "ticket" : "tickets"}</span></div>
      <button type="button" className="text-link" onClick={() => onPage("tickets")}>View support tickets <ArrowUpRight size={14} /></button>
    </section>
    <div className="context-foot"><span className="secure-dot" /> Your workspace data is session-scoped.</div>
  </aside>;
}
