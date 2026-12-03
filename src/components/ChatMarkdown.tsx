import { Fragment, type ReactNode } from "react";

const isSafeHttpsUrl = (u: string) => /^https:\/\//i.test(u);

function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-slate-950">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={key++} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch && isSafeHttpsUrl(linkMatch[2])) {
        parts.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-900"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function ChatMarkdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let idx = 0;
  let key = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx++;
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <h3 key={key++} className="pt-1 text-sm font-semibold text-slate-900">
          {renderInline(headingMatch[1])}
        </h3>,
      );
      idx++;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*•]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^[-*•]\s+/, ""));
        idx++;
      }
      blocks.push(
        <ul key={key++} className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
          {items.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (idx < lines.length && /^\d+[.)]\s+/.test(lines[idx].trim())) {
        items.push(lines[idx].trim().replace(/^\d+[.)]\s+/, ""));
        idx++;
      }
      blocks.push(
        <ol key={key++} className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
          {items.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      idx < lines.length &&
      lines[idx].trim() &&
      !/^#{1,3}\s+/.test(lines[idx].trim()) &&
      !/^[-*•]\s+/.test(lines[idx].trim()) &&
      !/^\d+[.)]\s+/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim());
      idx++;
    }
    blocks.push(
      <p key={key++} className="text-sm leading-relaxed text-slate-900">
        {paraLines.map((pl, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {renderInline(pl)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return (
    <div className="space-y-2">
      {blocks}
      {streaming && (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary-600 align-middle"
        />
      )}
    </div>
  );
}
