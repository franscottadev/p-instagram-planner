import type { ReactNode } from "react";

// Tiny Markdown renderer for the help pages: headings, lists, tables, code, bold, links. Our own docs only, so no HTML passthrough.
const inline = (s: string): ReactNode[] =>
  s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return /^(https:\/\/|#)/.test(link[2]) ? <a key={i} href={link[2]} target={link[2].startsWith("#") ? undefined : "_blank"} rel="noreferrer">{link[1]}</a> : <span key={i}>{link[1]}</span>;
    return part;
  });

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    const h = l.match(/^(#{1,3})\s+(.*)/);
    if (h) { out.push(h[1].length === 1 ? <h1 key={i}>{inline(h[2])}</h1> : h[1].length === 2 ? <h2 key={i}>{inline(h[2])}</h2> : <h3 key={i}>{inline(h[2])}</h3>); continue; }
    if (/^\|/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|/.test(lines[i])) { if (!/^\|[\s:|-]+\|?$/.test(lines[i])) rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim())); i++; }
      i--;
      out.push(<table key={i}><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table>);
      continue;
    }
    if (/^(\d+\.|-)\s/.test(l)) {
      const ordered = /^\d+\./.test(l);
      const items: string[] = [];
      while (i < lines.length && /^(\d+\.|-)\s/.test(lines[i])) { items.push(lines[i].replace(/^(\d+\.|-)\s+/, "")); i++; }
      i--;
      const li = items.map((t, j) => <li key={j}>{inline(t)}</li>);
      out.push(ordered ? <ol key={i}>{li}</ol> : <ul key={i}>{li}</ul>);
      continue;
    }
    if (l.startsWith(">")) { out.push(<blockquote key={i}>{inline(l.replace(/^>\s?/, ""))}</blockquote>); continue; }
    out.push(<p key={i}>{inline(l)}</p>);
  }
  return <div className="md">{out}</div>;
}
