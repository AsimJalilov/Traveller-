import { Sparkles } from 'lucide-react';

/** Shared chat bubbles of the AI helpers (visa assistant, "Ən ucuz vaxt"). */
export function QuestionBubble({ you, children }: { you: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm break-words text-on-fill">
        <span className="sr-only">{you}: </span>
        {children}
      </p>
    </div>
  );
}

export function AnswerBubble({ children, lang }: { children: React.ReactNode; lang?: string }) {
  return (
    <div className="flex gap-2.5">
      <span
        className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"
        aria-hidden
      >
        <Sparkles className="size-4" />
      </span>
      <div
        lang={lang}
        className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-ink-50 px-4 py-3 text-sm"
      >
        {children}
      </div>
    </div>
  );
}
