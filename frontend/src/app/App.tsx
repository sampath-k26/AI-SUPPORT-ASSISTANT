import { useEffect, useState } from "react";
import { AlertCircle, BookOpen, ChevronRight, CircleDot, LoaderCircle, Menu, MessageSquare, PanelRight, Ticket, X } from "lucide-react";
import { Sidebar, type Page } from "../components/Sidebar";
import { ContextPanel } from "../components/ContextPanel";
import { DocumentPreview } from "../components/DocumentPreview";
import { Brand } from "../components/Brand";
import { ChatView } from "../features/chat/ChatView";
import { DocumentsView } from "../features/documents/DocumentsView";
import { TicketsView } from "../features/tickets/TicketsView";
import { useSession, useWorkspace } from "../hooks/useWorkspace";
import { useChat } from "../hooks/useChat";
import type { DocumentTarget } from "../services/api";
import type { Session } from "../types/api";

const pages = {
  assistant: { title: "AI Assistant", icon: MessageSquare },
  tickets: { title: "Support tickets", icon: Ticket },
  knowledge: { title: "Knowledge base", icon: BookOpen },
};

function readPage(): Page {
  const value = window.location.hash.slice(1);
  return value === "tickets" || value === "knowledge" ? value : "assistant";
}

function Workspace({ session }: { session: Session }) {
  const storageKey = "northstar.thread." + session.userId;
  const [page, setPage] = useState<Page>(readPage);
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(storageKey));
  const [navOpen, setNavOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [preview, setPreview] = useState<DocumentTarget | null>(null);
  const workspace = useWorkspace(session);
  const threads = workspace.threads.data ?? [];
  const tickets = workspace.tickets.data ?? [];
  const documents = workspace.documents.data ?? [];
  const memory = workspace.memory.data ?? {};

  function selectPage(next: Page) {
    setPage(next);
    window.location.hash = next;
    setNavOpen(false);
    setContextOpen(false);
  }

  function selectThread(id: string) {
    setActiveId(id);
    localStorage.setItem(storageKey, id);
    selectPage("assistant");
  }

  const chat = useChat(session, activeId, selectThread);
  function newConversation() {
    if (chat.busy) return;
    chat.clearError();
    setActiveId(null);
    localStorage.removeItem(storageKey);
    selectPage("assistant");
  }
  useEffect(() => {
    const handleHash = () => setPage(readPage());
    const closeOverlays = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setNavOpen(false); setContextOpen(false); }
    };
    window.addEventListener("hashchange", handleHash);
    window.addEventListener("keydown", closeOverlays);
    return () => { window.removeEventListener("hashchange", handleHash); window.removeEventListener("keydown", closeOverlays); };
  }, []);

  const header = pages[page];
  const HeaderIcon = header.icon;
  const threadTitle = threads.find(thread => thread.id === activeId)?.title;
  const offline = workspace.health.isError;
  const connected = workspace.health.data?.status === "ok";
  const ready = connected && workspace.health.data?.aiConfigured;

  return <div className={"app-shell" + (page !== "assistant" ? " full-view" : "")}>
    <div id="workspace-navigation" className={"sidebar-slot" + (navOpen ? " is-open" : "")}><Sidebar page={page} onPage={selectPage} threads={threads} activeId={activeId} onThread={id => { if (!chat.busy) { chat.clearError(); selectThread(id); } }} onNew={newConversation} busy={chat.busy} ticketCount={tickets.length}/></div>
    {navOpen && <button type="button" className="mobile-overlay" aria-label="Close navigation" onClick={() => setNavOpen(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <button type="button" className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={navOpen} aria-controls="workspace-navigation" onClick={() => setNavOpen(!navOpen)}><Menu size={22}/></button>
        <div className="topbar-title"><HeaderIcon size={19} strokeWidth={1.7}/><span>{header.title}</span>{page === "assistant" && threadTitle && <><ChevronRight size={14}/><span className="breadcrumb-thread">{threadTitle}</span></>}</div>
        <div className="topbar-actions">
          <span className={"connection-status" + (offline ? " disconnected" : "")} title={offline ? "API network error" : ready ? "Backend connected and AI keys configured" : "Checking API"}><CircleDot size={13}/><span>{offline ? "Offline" : ready ? "Connected" : connected ? "AI setup required" : "Connecting"}</span></span>
          {page === "assistant" && <button className="icon-button context-toggle" type="button" aria-label="Toggle workspace context" aria-expanded={contextOpen} aria-controls="workspace-context" onClick={() => setContextOpen(!contextOpen)}><PanelRight size={19}/></button>}
        </div>
      </header>
      {page === "assistant" ? <ChatView chat={chat} activeId={activeId} onCitation={setPreview} documentsCount={documents.length} onKnowledge={() => selectPage("knowledge")}/>
        : page === "knowledge" ? <DocumentsView session={session} documents={documents} loading={workspace.documents.isLoading} error={workspace.documents.isError} maxPdfBytes={workspace.health.data?.maxPdfBytes ?? 10 * 1024 * 1024} onPreview={setPreview}/>
        : <TicketsView tickets={tickets} loading={workspace.tickets.isLoading} error={workspace.tickets.isError} onNew={newConversation} onThread={id => { if (!chat.busy) selectThread(id); }}/>}
    </main>
    {page === "assistant" && <div id="workspace-context" className={"context-slot" + (contextOpen ? " is-open" : "")}><div className="context-mobile-close"><button type="button" className="icon-button" onClick={() => setContextOpen(false)} aria-label="Close workspace context"><X size={20}/></button></div><ContextPanel documents={documents} memory={memory} tickets={tickets} onPage={selectPage}/></div>}
    {contextOpen && <button type="button" className="mobile-overlay context-overlay" onClick={() => setContextOpen(false)} aria-label="Close context"/>}
    {preview && <DocumentPreview key={preview.documentId + preview.page} token={session.token} target={preview} onClose={() => setPreview(null)}/>}
  </div>;
}

export function App() {
  const session = useSession();
  if (!session.data) return <div className="startup"><Brand/><div className="startup-card">
    {session.isError ? <><AlertCircle size={30}/><h1>Unable to connect</h1><p>Check that the Express backend and local database are running.</p><button className="primary-button" type="button" onClick={() => void session.refetch()}>Try again</button></> : <><LoaderCircle className="spin" size={30}/><h1>Opening your workspace</h1><p>Connecting to Northstar Helpdesk…</p></>}
  </div></div>;
  return <Workspace session={session.data}/>;
}
