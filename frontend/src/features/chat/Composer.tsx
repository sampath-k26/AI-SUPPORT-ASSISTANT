import { ArrowUp, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";

export function Composer({ onSend, disabled, busy }: { onSend: (message: string) => void; disabled: boolean; busy: boolean }) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  function submit() {
    const message = value.trim();
    if (disabled || !message) return;
    setValue("");
    onSend(message);
  }
  return <form className="composer-form" onSubmit={event => { event.preventDefault(); submit(); }}>
    <div className="composer">
      <label className="sr-only" htmlFor="message-input">Your IT support question</label>
      <textarea id="message-input" ref={input} rows={2} maxLength={3000} value={value}
        placeholder="Ask anything about your IT issue…" disabled={disabled} aria-describedby="composer-hint"
        onChange={event => setValue(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
        }} />
      <div className="composer-actions">
        <span className="composer-hint" id="composer-hint">Enter to send · Shift + Enter for a new line</span>
        <button type="submit" className="send-button" disabled={disabled || !value.trim()} aria-label="Send message" title="Send message">
          {busy ? <LoaderCircle size={19} className="spin" /> : <ArrowUp size={21} />}
        </button>
      </div>
    </div>
    <p className="composer-footer">Northstar AI can make mistakes. Verify important IT instructions.</p>
  </form>;
}
