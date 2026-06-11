import { notFound } from "next/navigation";
import { marked } from "marked";
import { readReport } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default function ReportPage({ params }: { params: { slug: string } }) {
  const md = readReport(params.slug);
  if (!md) notFound();
  // Trusted content only: readReport regex-validates the slug and reads solely
  // from our own local reports/ directory — no external input reaches this HTML.
  const html = marked.parse(md, { async: false }) as string;
  return <main className="report-body" dangerouslySetInnerHTML={{ __html: html }} />;
}
