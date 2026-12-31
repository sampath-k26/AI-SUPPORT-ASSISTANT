import { useState } from "react";
import { AlertCircle, ArrowUpRight, CircleDot, Copy, LoaderCircle, MessageSquarePlus, Search, Ticket as TicketIcon } from "lucide-react";
import { Modal } from "../../components/Modal";
import { formatDate, shortId } from "../../components/format";
import type { Ticket } from "../../types/api";

export function TicketsView({ tickets, loading, error, onNew, onThread }: { tickets: Ticket[]; loading: boolean; error: boolean; onNew: () => void; onThread: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [copied, setCopied] = useState(false);
  const filtered = tickets.filter(ticket => (ticket.title + " " + ticket.id).toLowerCase().includes(search.toLowerCase()));
  return <section className="data-view">
    <div className="view-inner">
      <header className="view-title"><div><h1>Support tickets</h1><p>Track requests created through your assistant.</p></div><button className="primary-button" onClick={onNew} type="button"><MessageSquarePlus size={17}/> New request</button></header>
      <div className="summary-cards">
        <div className="summary-card"><span className="context-icon"><TicketIcon size={19}/></span><div><span>Total tickets</span><strong>{tickets.length}</strong></div></div>
        <div className="summary-card"><span className="context-icon"><CircleDot size={19}/></span><div><span>Open requests</span><strong>{tickets.filter(t => t.status === "open").length}</strong></div></div>
      </div>
      <div className="list-panel">
        <div className="list-toolbar"><h2>All tickets <span className="count-tag">{tickets.length}</span></h2><label className="search-box"><Search size={16}/><span className="sr-only">Search tickets</span><input placeholder="Search tickets" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
        {loading ? <div className="loading-panel"><LoaderCircle size={23} className="spin"/> Loading tickets…</div>
          : error ? <div className="empty-list"><AlertCircle size={24}/><h3>Unable to load tickets</h3><p>Check your connection and refresh.</p></div>
          : filtered.length ? <div className="table-wrap"><table className="ticket-table"><thead><tr><th scope="col">Ticket</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead><tbody>
            {filtered.map(ticket => <tr key={ticket.id}><td><button className="ticket-title" type="button" onClick={() => { setSelected(ticket); setCopied(false); }}><span className="ticket-row-icon"><TicketIcon size={19}/></span><span><strong>{ticket.title}</strong><small>#{shortId(ticket.id)}</small></span></button></td><td><span className="open-tag"><span/> Open</span></td><td>{formatDate(ticket.createdAt)}</td><td><button type="button" className="icon-button" title="View ticket" aria-label={"View " + ticket.title} onClick={() => { setSelected(ticket); setCopied(false); }}><ArrowUpRight size={17}/></button></td></tr>)}
          </tbody></table></div>
          : <div className="empty-list"><span className="empty-icon"><TicketIcon size={28}/></span><h3>{search ? "No matching tickets" : "No support tickets yet"}</h3><p>{search ? "Try another title or ticket ID." : "Ask your assistant to create a ticket if you need further help."}</p>{!search && <button className="secondary-button" type="button" onClick={onNew}>Start a conversation</button>}</div>}
      </div>
    </div>
    {selected && <Modal title="Support ticket" onClose={() => setSelected(null)}>
      <div className="ticket-detail">
        <span className="open-tag"><span/> Open</span><h2>{selected.title}</h2>
        <div className="ticket-detail-id"><code>{selected.id}</code><button type="button" className="icon-button" aria-label={copied ? "Copied ID" : "Copy ticket ID"} onClick={() => void navigator.clipboard.writeText(selected.id).then(() => setCopied(true))}><Copy size={15}/></button></div>
        <p className="muted">Created {formatDate(selected.createdAt)}</p>
        <div className="ticket-description"><h3>Description</h3><p>{selected.description}</p></div>
        <button type="button" className="secondary-button" onClick={() => { onThread(selected.threadId); setSelected(null); }}>View conversation <ArrowUpRight size={16}/></button>
      </div>
    </Modal>}
  </section>;
}
