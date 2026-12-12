import type { ReactNode } from "react";

/** Tiny, XSS-safe markdown renderer for AI replies (bold / italics / bullets). */
function inline(text: string, keyPrefix: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g).filter(Boolean);
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={key} className="font-semibold text-zinc-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("_") && token.endsWith("_") && token.length > 2) {
      return (
        <em key={key} className="text-zinc-500 dark:text-zinc-400">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-obsidian-800 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={key}>{token}</span>;
  });
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (key: string) => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={key} className="list-disc pl-4 mt-1.5 space-y-1">
        {bullets.map((bullet, index) => (
          <li key={`${key}-${index}`}>{inline(bullet, `${key}-${index}`)}</li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (line.startsWith("- ") || line.startsWith("• ")) {
      bullets.push(line.slice(2));
      return;
    }
    flushBullets(`list-${index}`);
    if (!line) return;
    blocks.push(
      <p key={`p-${index}`} className={index > 0 ? "mt-1.5" : ""}>
        {inline(line, `p-${index}`)}
      </p>
    );
  });
  flushBullets("list-end");

  return <div className="text-xs leading-relaxed">{blocks}</div>;
}
