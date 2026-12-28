import { useEffect, useRef, useState } from 'react';
import { IconClose } from './icons';

const ISSUES = 'https://github.com/Denizprof/Guardians-of-the-cosmos/issues';
/** Longest message: it travels in a link, and a letter such as ğ takes six characters there. */
export const FEEDBACK_MAX = 1200;

const KINDS = [['idea', 'Idea'], ['problem', 'Problem'], ['question', 'Question']] as const;
export type FeedbackKind = (typeof KINDS)[number][0];

/** A new issue of the project with the message filled in. The visitor sends it on GitHub. */
export function issueUrl(kind: FeedbackKind, text: string): string {
  const label = KINDS.find(([k]) => k === kind)![1];
  const first = text.trim().split('\n')[0];
  const q = new URLSearchParams({
    title: `${label}: ${first.length > 70 ? `${first.slice(0, 69)}…` : first}`,
    body: `${text.trim()}\n\n(Written in the feedback box of globalsar.earth)`,
  });
  return `${ISSUES}/new?${q}`;
}

/** The feedback box. The site has no server: the message goes to the project's public list on GitHub. */
export default function Feedback({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const d = box.current!;
    // a modal dialog keeps the keyboard inside it (test browsers without it get the open attribute)
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    d.querySelector('textarea')?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close.current(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, []);
  const empty = !text.trim();

  return (
    <dialog ref={box} className="feedback" aria-labelledby="feedback-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={(e) => { e.preventDefault(); if (!empty) window.open(issueUrl(kind, text), '_blank', 'noopener'); }}>
        <div className="feedback-head">
          <h2 id="feedback-title">Send feedback</h2>
          <button type="button" className="close" onClick={onClose} aria-label="Close feedback"><IconClose /></button>
        </div>
        <fieldset className="feedback-kinds">
          <legend className="sr-only">What is it about?</legend>
          {KINDS.map(([k, label]) => (
            <label key={k}><input type="radio" name="feedback-kind" checked={kind === k} onChange={() => setKind(k)} /><span>{label}</span></label>
          ))}
        </fieldset>
        <label className="feedback-text">
          <span>Your message</span>
          <textarea rows={6} maxLength={FEEDBACK_MAX} value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} />
        </label>
        <p className="feedback-note">You send it on GitHub, where anyone can read it. A free GitHub account is needed. Do not write private information.</p>
        <div className="feedback-actions">
          <button type="button" className="btn" disabled={empty} onClick={() => { navigator.clipboard?.writeText(text.trim()).then(() => setCopied(true), () => {}); }}>{copied ? 'Copied' : 'Copy text'}</button>
          <button type="submit" className="btn primary" disabled={empty}>Continue on GitHub</button>
        </div>
        <a className="feedback-all" href={ISSUES} target="_blank" rel="noopener">See what others wrote</a>
      </form>
    </dialog>
  );
}
