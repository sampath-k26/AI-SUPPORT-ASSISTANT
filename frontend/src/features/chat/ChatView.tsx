import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, KeyRound, LoaderCircle, Mail, RotateCcw, Shield, Sparkles, Ticket, Wifi, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Citation, TicketDraft } from "../../types/api";
import { useChat } from "../../hooks/useChat";
import { Brand } from "../../components/Brand";
import { Composer } from "./Composer";
import { MessageBubble } from "./MessageBubble";

const prompts = [
  { icon: Shield, title: "VPN troubleshooting", desc: "Get connected to the company network", message: "My company VPN is not working. Can you help me troubleshoot it?" },
  { icon: KeyRound, title: "Account & password", desc: "Recover access to your account", message: "How do I reset my company account password?" },
  { icon: Wifi, title: "Wi-Fi & connectivity", desc: "Resolve network connection issues", message: "My office Wi-Fi keeps disconnecting. How can I fix it?" },
  { icon: Mail, title: "Email support", desc: "Fix email access and delivery", message: "What is the company email attachment limit?" },
];

function Welcome({ onSend, disabled }: { onSend: (message: string) => void; disabled: boolean }) {
  return <div className="welcome">
    <div className="welcome-symbol"><Brand compact /><span className="welcome-spark"><Sparkles size={16} /></span></div>
    <h1>How can we help?</h1>
    <p>Get IT troubleshooting guidance, find answers in your<br className="desktop-break" /> company documents, or create a support ticket.</p>
    <div className="prompt-heading"><span>COMMON REQUESTS</span><span className="prompt-line" /></div>
    <div className="prompts">
      {prompts.map(({ icon: Icon, title, desc, message }) => <button type="button" className="prompt-card" key={title} onClick={() => onSend(message)} disabled={disabled}>
        <span className="prompt-icon"><Icon size={20} strokeWidth={1.7} /></span><span className="prompt-content"><strong>{title}</strong><small>{desc}</small></span><ArrowRight size={16} className="prompt-arrow" />
      </button>)}
    </div>
  </div>;
}

function Approval({ draft, onApprove, busy }: { draft: TicketDraft; onApprove: (approved: boolean) => void; busy: boolean }) {
  return <div className="approval">
    <div className="approval-header"><span className="approval-icon"><Ticket size={20} /></span><div><h3>Approve support ticket</h3><p>Review the details before creating your ticket.</p></div><span className="approval-status">Needs approval</span></div>
    <div className="approval-details"><strong>{draft.title}</strong><p>{draft.description}</p></div>
    <div className="approval-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => onApprove(false)}><X size={16} /> Decline</button><button type="button" className="primary-button" disabled={busy} onClick={() => onApprove(true)}><CheckCircle2 size={16} /> Approve &amp; create</button></div>
  </div>;
}

export function ChatView({ chat, onCitation, activeId, documentsCount, onKnowledge }: {
  chat: ReturnType<typeof useChat>; onCitation: (citation: Citation) => void; activeId: string | null;
  documentsCount: number; onKnowledge: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const draft = chat.conversation.data?.pendingApproval;
  const retryable = Boolean(chat.conversation.data?.canRetry);
  const initialLoading = activeId && chat.conversation.isLoading && !chat.messages.length && !chat.busy;
  const empty = !chat.messages.length && !chat.busy && !initialLoading && !chat.conversation.isError;
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [chat.messages.length, chat.text, chat.busy, draft]);

  return <section className="chat-view">
    <div className="chat-scroll" ref={scroller}>
      {empty ? <Welcome onSend={message => void chat.send(message)} disabled={chat.busy} /> : <div className="transcript">
        {initialLoading ? <div className="loading-panel"><LoaderCircle size={23} className="spin" /> Loading conversation…</div> : <>
          {chat.messages.map(message => <MessageBubble key={message.id} message={message} onCitation={onCitation} />)}
          {chat.busy && (chat.text ? <MessageBubble message={{ id: "stream", role: "assistant", content: chat.text }} streaming onCitation={onCitation} /> : <div className="agent-working" role="status"><Brand compact /><span className="working-dots"><i /><i /><i /></span><span>{chat.status}…</span></div>)}
          {draft && <Approval draft={draft} busy={chat.busy} onApprove={approved => void chat.approve(approved)} />}
          {(chat.error || retryable || chat.conversation.isError) && <div className="error-banner" role="alert"><AlertCircle size={18} /><div><strong>{chat.error || (retryable ? "The previous response was interrupted." : "Unable to load this conversation.")}</strong><p>Your conversation can be recovered.</p></div><button type="button" className="secondary-button" onClick={() => void chat.retry()} disabled={chat.busy}><RotateCcw size={15} /> Retry</button></div>}
        </>}
      </div>}
      {empty && chat.error && <div className="transcript"><div className="error-banner" role="alert"><AlertCircle size={18} />{chat.error}<button className="secondary-button" onClick={chat.clearError} type="button">Dismiss</button></div></div>}
    </div>
    <div className="chat-bottom">
      {empty && documentsCount === 0 && <div className="knowledge-notice"><BookOpen size={16} /><span>For document-grounded answers, add an IT guide.</span><button type="button" className="text-link" onClick={onKnowledge}>Knowledge base <ArrowRight size={13} /></button></div>}
      <Composer key={activeId ?? "new"} onSend={message => void chat.send(message)} disabled={chat.busy || Boolean(draft) || retryable || Boolean(chat.error) || Boolean(initialLoading) || chat.conversation.isError} busy={chat.busy} />
    </div>
  </section>;
}
