import { Compass } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand">
    <span className="brand-mark"><Compass size={22} strokeWidth={1.7} /></span>
    {!compact && <div className="brand-text"><strong>Northstar</strong><span>IT Helpdesk</span></div>}
  </div>;
}
