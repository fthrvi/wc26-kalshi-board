import fs from "node:fs";
import path from "node:path";

const REPORTS_DIR = path.resolve(process.cwd(), "..", "reports");

export type ReportMeta = {
  slug: string;
  title: string;
  date: string | null;
  abbrs: string[];
};

export function listReports(): ReportMeta[] {
  if (!fs.existsSync(REPORTS_DIR)) return [];
  return fs
    .readdirSync(REPORTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const slug = f.replace(/\.md$/, "");
      const content = fs.readFileSync(path.join(REPORTS_DIR, f), "utf8");
      const heading = content.match(/^#\s+(.+)$/m);
      const date = slug.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
      const abbrs = (slug.match(/[A-Z]{3}/g) ?? []).filter((s) => s === s.toUpperCase());
      return { slug, title: heading?.[1] ?? slug, date, abbrs };
    })
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

export function readReport(slug: string): string | null {
  if (!/^[\w.-]+$/.test(slug)) return null;
  const file = path.join(REPORTS_DIR, `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8");
}

export function reportForMatch(homeAbbr: string, awayAbbr: string, utcDate: string): ReportMeta | null {
  const day = utcDate.slice(0, 10);
  return (
    listReports().find(
      (r) => r.abbrs.includes(homeAbbr) && r.abbrs.includes(awayAbbr) && (!r.date || r.date === day)
    ) ?? null
  );
}
