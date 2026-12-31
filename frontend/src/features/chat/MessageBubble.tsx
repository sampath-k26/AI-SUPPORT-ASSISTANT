import { Check, Copy, FileText, UserRound } from "lucide-react";
import { useState } from "react";
import Markdown from "react-markdown";
import { Brand } from "../../components/Brand";
import { friendlyFilename } from "../../components/format";
import type { Citation, Message } from "../../types/api";

export function MessageBubble({ message, onCitation, streaming = false }: { message: Message; onCitation: (citation: Citation) => void; streaming?: boolean }) {
  const [copied, setCopied] = useState(false);
  const user = message.role === "user";
  return <article className={"message " + (user ? "user-message" : "assistant-message")}>
    <div className="message-avatar">{user ? <UserRound size={17} /> : <Brand compact />}</div>
    <div className="message-body">
      <header className="message-heading"><strong>{user ? "You" : "Northstar"}</strong>{streaming && <span className="stream-tag">Responding</span>}</header>
      <div className={"message-content" + (user ? " user-content" : "")}>
        {user ? <p>{message.content}</p> : <Markdown skipHtml>{message.content}</Markdown>}
        {streaming && <span className="typing-cursor" />}
      </div>
      {!!message.citations?.length && <div className="citations"><p>Sources</p><div className="citation-items">{message.citations.map((citation, index) => <button
        key={citation.chunkId} type="button" className="citation-button" onClick={() => onCitation(citation)}>
        <FileText size={15} /><span><strong>{index + 1}. {friendlyFilename(citation.filename)}</strong><small>Page {citation.page}</small></span>
      </button>)}</div></div>}
      {!user && !streaming && <button type="button" className="copy-message" aria-label={copied ? "Copied response" : "Copy response"} title={copied ? "Copied" : "Copy response"} onClick={() => {
        void navigator.clipboard.writeText(message.content).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => undefined);
      }}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>}
    </div>
  </article>;
}
