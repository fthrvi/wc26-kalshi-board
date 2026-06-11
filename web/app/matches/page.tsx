"use client";

import { useMemo } from "react";
import type { Board as BoardData } from "@/lib/board";
import { MatchSlip } from "@/components/MatchSlip";
import { usePoll, useNow } from "@/components/usePoll";

export default function AllMatches() {
  const { data, error } = usePoll<BoardData>("/api/board", 60_000);
  const now = useNow();

  const byDay = useMemo(() => {
    if (!data) return null;
    const groups = new Map<string, typeof data.matches>();
    for (const m of data.matches) {
      const day = new Date(m.utcDate).toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day)!.push(m);
    }
    return groups;
  }, [data]);

  if (error && !data) return <div className="errbox mono">Schedule unavailable: {error}</div>;
  if (!byDay) return <div className="loading display">Loading 104 matches…</div>;

  return (
    <main>
      {[...byDay.entries()].map(([day, matches]) => (
        <section key={day}>
          <h2 className="datehead display">
            {day} <span className="n mono">{matches.length} match{matches.length > 1 ? "es" : ""} · {matches[0].stage}</span>
          </h2>
          <div className="grid">
            {matches.map((m) => (
              <MatchSlip key={m.id} m={m} now={now} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
