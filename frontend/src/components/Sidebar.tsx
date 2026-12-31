import { BookOpen, CircleHelp, MessageSquare, MessageSquarePlus, Plus, Ticket as TicketIcon } from "lucide-react";
import { Brand } from "./Brand";
import type { Thread } from "../types/api";

export type Page = "assistant" | "tickets" | "knowledge";

const navigation = [
  { id: "assistant", title: "AI Assistant", icon: MessageSquare },
  { id: "tickets", title: "Support tickets", icon: TicketIcon },
  { id: "knowledge", title: "Knowledge base", icon: BookOpen },
] as const;

type Props = {
  page: Page; onPage: (page: Page) => void; threads: Thread[]; activeId: string | null;
  onThread: (id: string) => void; onNew: () => void; busy: boolean; ticketCount: number;
};

export function Sidebar({ page, onPage, threads, activeId, onThread, onNew, busy, ticketCount }: Props) {
  return <aside className="sidebar">
    <Brand />
    <button type="button" className="primary-button new-chat" onClick={onNew} disabled={busy}>
      <Plus size={18} strokeWidth={2.2} /> New conversation
    </button>
    <nav aria-label="Workspace navigation" className="nav-list">
      <p className="nav-label">WORKSPACE</p>
      {navigation.map(({ id, title, icon: Icon }) => <button
        type="button" key={id} className={"nav-item" + (page === id ? " active" : "")}
        onClick={() => onPage(id)} aria-current={page === id ? "page" : undefined}>
        <Icon size={18} strokeWidth={1.8} /><span>{title}</span>
        {id === "tickets" && ticketCount > 0 && <span className="nav-count">{ticketCount}</span>}
      </button>)}
    </nav>
    <section className="history" aria-label="Recent conversations">
      <p className="nav-label">RECENT CONVERSATIONS</p>
      {threads.length ? <div className="history-list">{threads.map(thread => <button
        type="button" className={"history-item" + (page === "assistant" && activeId === thread.id ? " selected" : "")}
        key={thread.id} onClick={() => onThread(thread.id)} disabled={busy} title={thread.title}>
        <MessageSquare size={15} /><span>{thread.title}</span>
      </button>)}</div> : <div className="history-empty"><MessageSquarePlus size={17} /><span>Your conversations<br />will appear here.</span></div>}
    </section>
    <div className="sidebar-footer"><span className="footer-avatar"><CircleHelp size={18} /></span><span><strong>Personal workspace</strong><small>IT support demo</small></span></div>
  </aside>;
}
