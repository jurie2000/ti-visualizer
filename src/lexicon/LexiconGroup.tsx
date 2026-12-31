import type { ReactNode } from "react";

/** Einklappbare Gruppe einer Lexikonliste (#601). */
export function LexiconGroup({
  title,
  count,
  color,
  children,
}: {
  title: string;
  count: number;
  color?: string;
  children: ReactNode;
}) {
  return (
    <details open className="tiv-lex__group">
      <summary>
        {color && (
          <span
            className="tiv-lex__dot"
            style={{ background: color }}
            aria-hidden
          />
        )}
        <h4>{title}</h4>
        <span className="tiv-lex__count">{count}</span>
      </summary>
      <div className="tiv-lex__grid">{children}</div>
    </details>
  );
}
