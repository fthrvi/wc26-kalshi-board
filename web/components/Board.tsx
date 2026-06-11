"use client";

import { useMemo } from "react";
import type { Board as BoardData } from "@/lib/board";
import { MatchSlip, isLive, isFinished, isUnknownStatus } from "./MatchSlip";
import { usePoll, useNow } from "./usePoll";

function Section({ title, matches, count, now }: { title: string; matches: any[]; count?: boolean; now?: number | null }) {
  if (matches.length === 0) return null;
  return (
    <>
      <div className="section-head">
        <h2 className="display">{title}</h2>
        <span className="rule" />
        {count && <span className="count mono">{matches.length}</span>}
      </div>
      <div className="grid">
        {matches.map((m) => (
          <MatchSlip key={m.id} m={m} now={now} />
        ))}
      </div>
    </>
  );
}

export default function Board() {
  const { data, error } = usePoll<BoardData>("/api/board", 30_000);
  const now = useNow();

  const sections = useMemo(() => {
    if (!data) return null;
    const nowMs = Date.now();
    const dayMs = 86_400_000;
    const todayStr = new Date().toDateString();
    const live = data.matches.filter(isLive);
    const today = data.matches.filter(
      (m) => !isLive(m) && new Date(m.utcDate).toDateString() === todayStr
    );
    const upcoming = data.matches.filter((m) => {
      const t = new Date(m.utcDate).getTime();
      return (
        !isLive(m) &&
        !isFinished(m) &&
        new Date(m.utcDate).toDateString() !== todayStr &&
        t > nowMs &&
        t < nowMs + 3 * dayMs
      );
    });
    // Recent results + any past match in an unrecognized status (postponed/etc.)
    const recent = data.matches
      .filter(
        (m) =>
          (isFinished(m) || isUnknownStatus(m)) &&
          new Date(m.utcDate).toDateString() !== todayStr &&
          nowMs - new Date(m.utcDate).getTime() < 2 * dayMs
      )
      .reverse();
    return { live, today, upcoming, recent };
  }, [data]);

  return (
    <main>
      {data && (
        <div className="statusline mono">
          <span>
            Kalshi:{" "}
            {data.kalshiAuthed ? (
              <span className="ok">authenticated — live prices + trading</span>
            ) : (
              <span className="ok">live public quotes (add API key for bankroll + trading)</span>
            )}
          </span>
          {data.kalshiError && <span className="warn">kalshi: {data.kalshiError}</span>}
          <span>refreshed {new Date(data.generatedAt).toLocaleTimeString()}</span>
          <span>auto-refresh 30s</span>
        </div>
      )}
      {error && !data && <div className="errbox mono">Board unavailable: {error}</div>}
      {!data && !error && <div className="loading display">Loading the board…</div>}
      {sections && (
        <>
          <Section title="Live Now" matches={sections.live} now={now} />
          <Section title="Today" matches={sections.today} count now={now} />
          <Section title="Next Up" matches={sections.upcoming} count now={now} />
          <Section title="Recent Results" matches={sections.recent} count now={now} />
        </>
      )}
    </main>
  );
}
