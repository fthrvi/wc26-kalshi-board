const COMPETITION = "17";
const SEASON = "285023";
const CAL_URL = `https://api.fifa.com/api/v3/calendar/matches?idCompetition=${COMPETITION}&idSeason=${SEASON}&count=500&language=en`;

const STAGE_NAMES: Record<string, string> = {
  "289273": "Group Stage",
  "289287": "Round of 32",
  "289288": "Round of 16",
  "289289": "Quarter-final",
  "289290": "Semi-final",
  "289291": "Third place",
  "289292": "Final",
};

export type Fixture = {
  id: string;
  stageId: string;
  stage: string;
  group: string | null;
  utcDate: string;
  status: number; // FIFA MatchStatus: 0 finished, 1 scheduled, 3 live (observed)
  matchTime: string | null;
  venue: string | null;
  city: string | null;
  venueCountry: string | null;
  home: TeamSide | null;
  away: TeamSide | null;
  placeholderHome: string | null;
  placeholderAway: string | null;
};

export type TeamSide = {
  abbr: string;
  name: string;
  score: number | null;
};

const cache = new Map<string, { at: number; data: any }>();
const inflight = new Map<string, Promise<any>>();
const MAX_STALE_MS = 600_000; // serve FIFA data up to 10 min stale during outages

async function cached(url: string, ttlMs: number): Promise<any> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  const pending = inflight.get(url);
  if (pending) return pending;

  const p = (async () => {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (kalshi-worldcup dashboard)" },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`FIFA API ${res.status} for ${url}`);
      const data = await res.json();
      cache.set(url, { at: Date.now(), data });
      return data;
    } catch (e) {
      // Serve recent-stale on any failure (network/timeout/parse), capped.
      if (hit && Date.now() - hit.at < MAX_STALE_MS) return hit.data;
      throw e;
    } finally {
      inflight.delete(url);
    }
  })();
  inflight.set(url, p);
  return p;
}

function loc(arr: any): string | null {
  if (Array.isArray(arr) && arr.length > 0) return arr[0]?.Description ?? null;
  return null;
}

function side(raw: any, score: number | null): TeamSide | null {
  if (!raw || !raw.IdTeam) return null;
  return {
    abbr: raw.Abbreviation ?? "",
    name: loc(raw.TeamName) ?? raw.Abbreviation ?? "?",
    score,
  };
}

function normalize(r: any): Fixture {
  return {
    id: String(r.IdMatch),
    stageId: String(r.IdStage),
    stage: STAGE_NAMES[String(r.IdStage)] ?? loc(r.StageName) ?? "Stage",
    group: loc(r.GroupName),
    utcDate: r.Date,
    status: Number(r.MatchStatus),
    matchTime: r.MatchTime ?? null,
    venue: loc(r.Stadium?.Name),
    city: loc(r.Stadium?.CityName),
    venueCountry: r.Stadium?.IdCountry ?? null,
    home: side(r.Home, r.HomeTeamScore),
    away: side(r.Away, r.AwayTeamScore),
    placeholderHome: r.PlaceHolderA ?? null,
    placeholderAway: r.PlaceHolderB ?? null,
  };
}

export async function getFixtures(): Promise<Fixture[]> {
  const data = await cached(CAL_URL, 45_000);
  const fixtures: Fixture[] = (data.Results ?? []).map(normalize);
  fixtures.sort((a, b) => (a.utcDate ?? "").localeCompare(b.utcDate ?? ""));
  return fixtures;
}

export async function getLiveMatch(id: string): Promise<any | null> {
  const fixtures = await getFixtures();
  const fx = fixtures.find((f) => f.id === id);
  if (!fx) return null;
  const url = `https://api.fifa.com/api/v3/live/football/${COMPETITION}/${SEASON}/${fx.stageId}/${id}?language=en`;
  // Shield the detail fetch: a transient live-endpoint blip must not 502 the
  // whole match route, which still has board summary + model + timeline.
  try {
    return await cached(url, 12_000);
  } catch {
    return null;
  }
}

export async function getTimeline(id: string): Promise<any[]> {
  const fixtures = await getFixtures();
  const fx = fixtures.find((f) => f.id === id);
  if (!fx) return [];
  const url = `https://api.fifa.com/api/v3/timelines/${COMPETITION}/${SEASON}/${fx.stageId}/${id}?language=en`;
  try {
    const data = await cached(url, 15_000);
    return data?.Event ?? data?.Events ?? [];
  } catch {
    return [];
  }
}
