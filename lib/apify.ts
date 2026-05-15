function detectRemoteType(job: any) {
  const text = `${job.location ?? ""} ${job.workFromHome ?? ""} ${job.descriptionText ?? ""} ${job.remoteType ?? ""}`.toLowerCase();
  if (text.includes("hybrid")) return "hybrid";
  if (text.includes("remote")) return "remote";
  return "onsite";
}

import { getStoredApifyTokens } from "./apify-tokens-db";

type TokenStatus = {
  tokenPreview: string;
  isValid: boolean;
  username?: string;
  monthlyUsageCreditsUsd?: number | null;
  monthlyUsageLimitUsd?: number | null;
  monthlyRemainingCreditsUsd?: number | null;
  error?: string;
};

let tokenCursor = 0;

async function getTokenPoolFromDb(preferredTokenId?: string) {
  const dbTokens = await getStoredApifyTokens();
  let ordered = dbTokens;
  if (preferredTokenId) {
    const i = ordered.findIndex((x: any) => x.id === preferredTokenId);
    if (i >= 0) {
      // Explicit selected/preferred token flow: use this token only.
      ordered = [ordered[i]];
    } else {
      ordered = [];
    }
  }
  const all = ordered.map((x) => x.token.trim()).filter(Boolean);
  return Array.from(new Set(all));
}

function tokenPreview(token: string) {
  if (token.length < 10) return "***";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

async function fetchTokenStatus(token: string): Promise<TokenStatus> {
  const pickNum = (candidates: any[]) => {
    for (const c of candidates) {
      const n = Number(c);
      if (Number.isFinite(n)) return n;
    }
    return null;
  };

  try {
    const [meRes, usageRes, limitsRes] = await Promise.all([
      fetch(`https://api.apify.com/v2/users/me?token=${token}`, { cache: "no-store" }),
      fetch(`https://api.apify.com/v2/users/me/usage/monthly?token=${token}`, { cache: "no-store" }),
      fetch(`https://api.apify.com/v2/users/me/limits?token=${token}`, { cache: "no-store" })
    ]);

    if (!meRes.ok) {
      return {
        tokenPreview: tokenPreview(token),
        isValid: false,
        error: `users/me failed (${meRes.status})`
      };
    }

    const meJson: any = await meRes.json();
    const usageJson: any = usageRes.ok ? await usageRes.json() : {};
    const limitsJson: any = limitsRes.ok ? await limitsRes.json() : {};
    const me = meJson?.data || {};
    const usage = usageJson?.data || {};
    const limits = limitsJson?.data || {};

    const usedVal = pickNum([
      me.monthlyUsageCreditsUsd,
      usage.totalUsageCreditsUsdAfterVolumeDiscount,
      usage.totalUsageCreditsUsd,
      usage.totalUsageCreditsUsdBeforeVolumeDiscount
    ]);

    const limitVal = pickNum([
      me.monthlyUsageLimitUsd,
      me.limits?.maxMonthlyUsageUsd,
      me.plan?.maxMonthlyUsageUsd,
      limits.monthlyUsageLimitUsd,
      limits.maxMonthlyUsageUsd
    ]);

    // Fallback: for some account types Apify may expose available balance but not explicit monthly limit.
    const balanceVal = pickNum([
      me.availableBalanceUsd,
      me.balanceUsd,
      me.accountBalanceUsd
    ]);

    const remainingVal = limitVal !== null && usedVal !== null
      ? Math.max(0, limitVal - usedVal)
      : balanceVal;
    const totalVal = limitVal !== null
      ? limitVal
      : (usedVal !== null && remainingVal !== null ? usedVal + remainingVal : null);

    return {
      tokenPreview: tokenPreview(token),
      isValid: true,
      username: me.username || "",
      monthlyUsageCreditsUsd: usedVal,
      monthlyUsageLimitUsd: totalVal,
      monthlyRemainingCreditsUsd: remainingVal
    };
  } catch (error: any) {
    return {
      tokenPreview: tokenPreview(token),
      isValid: false,
      error: error?.message || "status check failed"
    };
  }
}

export async function getApifyTokenStatusForToken(token: string): Promise<TokenStatus> {
  return fetchTokenStatus(token);
}

function isCreditOrLimitError(message: string) {
  const x = message.toLowerCase();
  return (
    x.includes("not-enough-usage-to-run-paid-actor") ||
    x.includes("monthly-usage-limit-too-low") ||
    x.includes("insufficient") ||
    x.includes("credit") ||
    x.includes("payment required") ||
    x.includes("quota")
  );
}

function isRetryableTokenError(message: string) {
  const x = message.toLowerCase();
  return (
    isCreditOrLimitError(message) ||
    x.includes("(401)") ||
    x.includes("(403)") ||
    x.includes("(429)") ||
    x.includes("forbidden") ||
    x.includes("unauthorized") ||
    x.includes("invalid token") ||
    x.includes("token is not valid")
  );
}

export async function getApifyTokenStatuses() {
  const tokens = await getTokenPoolFromDb();
  const statuses = await Promise.all(tokens.map((t) => fetchTokenStatus(t)));
  return statuses;
}

async function runScrapeWithToken(token: string, actorId: string, payload: Record<string, any>) {
  const startRes = await fetch(`https://api.apify.com/v2/acts/${actorId}/runs?token=${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store"
  });

  if (!startRes.ok) {
    const body = await startRes.text();
    throw new Error(`Apify start failed (${startRes.status}): ${body}`);
  }

  const startJson: any = await startRes.json();
  const runId = startJson?.data?.id;
  if (!runId) {
    throw new Error("Apify run start succeeded but run id is missing.");
  }

  const deadline = Date.now() + 1000 * 60 * 15; // 15 min max wait
  let finalRun: any = null;
  while (Date.now() < deadline) {
    const runRes = await fetch(`https://api.apify.com/v2/actor-runs/${runId}?token=${token}`, { cache: "no-store" });
    if (!runRes.ok) {
      const body = await runRes.text();
      throw new Error(`Apify run status failed (${runRes.status}): ${body}`);
    }
    const runJson: any = await runRes.json();
    const run = runJson?.data;
    const status = String(run?.status || "");
    if (status === "SUCCEEDED") {
      finalRun = run;
      break;
    }
    if (status === "FAILED" || status === "ABORTED" || status === "TIMED-OUT") {
      throw new Error(`Apify run ended with status ${status}.`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  if (!finalRun) {
    throw new Error("Apify run wait timeout exceeded (15 minutes).");
  }

  const datasetId = finalRun.defaultDatasetId;
  if (!datasetId) {
    return [];
  }

  const itemsRes = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}&clean=true`, {
    cache: "no-store"
  });
  if (!itemsRes.ok) {
    const body = await itemsRes.text();
    throw new Error(`Apify dataset fetch failed (${itemsRes.status}): ${body}`);
  }
  return itemsRes.json();
}

function detectEasyApply(job: any) {
  if (typeof job.easyApply === "boolean") return job.easyApply;
  const text = `${job.applyUrl ?? ""} ${job.descriptionText ?? ""}`.toLowerCase();
  return text.includes("easy apply") || text.includes("quick apply");
}

function detectStack(job: any) {
  const text = `${job.title ?? ""} ${job.snippet ?? ""} ${job.descriptionText ?? ""}`.toLowerCase();
  const known = [
    "python", "javascript", "typescript", "react", "next.js", "node.js", "java", "c#", "golang", "aws", "azure", "gcp", "sql", "mongodb", "docker", "kubernetes"
  ];

  const hits = known.filter((s) => text.includes(s));
  return hits.slice(0, 6).join(", ");
}

function firstText(...values: any[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function normalizeJobType(value: any) {
  if (Array.isArray(value)) {
    return value.filter((x) => typeof x === "string" && x.trim()).join(", ");
  }
  if (typeof value === "string") return value;
  return "";
}

function toPostedAtDateIso(job: any, postedAtLabel: string) {
  const directCandidates = [
    job.postedAtDate,
    job.postedDate,
    job.datePosted,
    job.date,
    job.createdAt,
    job.pubDate
  ];
  for (const c of directCandidates) {
    if (typeof c === "string") {
      const t = Date.parse(c);
      if (!Number.isNaN(t)) return new Date(t).toISOString();
    }
    if (typeof c === "number" && Number.isFinite(c)) {
      // Accept epoch seconds or milliseconds
      const ms = c < 2_000_000_000 ? c * 1000 : c;
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }

  const label = (postedAtLabel || "").toLowerCase().trim();
  if (!label) return "";
  const now = Date.now();
  if (label.includes("just posted") || label === "today") return new Date(now).toISOString();
  if (label === "yesterday") return new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const m = label.match(/(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|months?|mos?|mo|years?|yrs?|y)/i);
  if (!m) return "";
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  let msAgo = 0;
  if (u.startsWith("min") || u === "m") msAgo = n * minute;
  else if (u.startsWith("hour") || u.startsWith("hr") || u === "h") msAgo = n * hour;
  else if (u.startsWith("day") || u === "d") msAgo = n * day;
  else if (u.startsWith("week") || u === "w") msAgo = n * 7 * day;
  else if (u.startsWith("month") || u.startsWith("mo")) msAgo = n * 30 * day;
  else if (u.startsWith("year") || u.startsWith("yr") || u === "y") msAgo = n * 365 * day;
  else return "";

  return new Date(now - msAgo).toISOString();
}

const RESUME_MATCH_TERMS: Array<{ term: string; weight: number }> = [
  { term: "backend", weight: 10 },
  { term: "software engineer", weight: 10 },
  { term: "python", weight: 9 },
  { term: "java", weight: 8 },
  { term: "golang", weight: 8 },
  { term: "go ", weight: 6 },
  { term: "microservices", weight: 8 },
  { term: "api", weight: 7 },
  { term: "distributed", weight: 6 },
  { term: "aws", weight: 8 },
  { term: "gcp", weight: 8 },
  { term: "kubernetes", weight: 7 },
  { term: "docker", weight: 6 },
  { term: "etl", weight: 7 },
  { term: "data pipeline", weight: 7 },
  { term: "postgres", weight: 6 },
  { term: "mongodb", weight: 6 },
  { term: "graphql", weight: 5 },
  { term: "geospatial", weight: 5 },
  { term: "timeseries", weight: 4 },
  { term: "time-series", weight: 4 }
];

function calcBestMatchScore(job: { title: string; description: string; stack: string }) {
  const text = `${job.title} ${job.description} ${job.stack}`.toLowerCase();
  let score = 0;
  let maxScore = 0;
  for (const t of RESUME_MATCH_TERMS) {
    maxScore += t.weight;
    if (text.includes(t.term)) score += t.weight;
  }
  return Math.max(1, Math.min(100, Math.round((score / maxScore) * 100)));
}

export async function scrapeIndeedJobs(input: {
  query: string;
  location: string;
  maxItems: number;
  daysOld: number;
  remote: string;
  jobType: string;
  tokenId?: string;
}) {
  const tokens = await getTokenPoolFromDb(input.tokenId);
  const actorId = process.env.APIFY_ACTOR_ID || "misceres~indeed-scraper";

  if (tokens.length === 0) {
    throw new Error("No active Apify tokens found in DB. Add tokens in /tokens.");
  }

  const payload = {
    position: input.query,
    location: input.location,
    country: process.env.APIFY_COUNTRY || "US",
    maxItems: input.maxItems,
    maxItemsPerSearch: input.maxItems,
    fromDays: input.daysOld || undefined,
    remote: input.remote && input.remote !== "all" ? input.remote : undefined,
    jobType: input.jobType && input.jobType !== "all" ? input.jobType : undefined
  };

  // Round-robin starting point across requests.
  const ordered = [...tokens.slice(tokenCursor), ...tokens.slice(0, tokenCursor)];
  tokenCursor = (tokenCursor + 1) % tokens.length;

  let rows: any = null;
  let lastError: any = null;
  for (const token of ordered) {
    try {
      rows = await runScrapeWithToken(token, actorId, payload);
      break;
    } catch (error: any) {
      lastError = error;
      const msg = error?.message || "";
      if (!isRetryableTokenError(msg)) {
        throw error;
      }
      // Try next token when this one is invalid, rate-limited or out of credits.
      continue;
    }
  }

  if (!rows) {
    throw lastError || new Error("No Apify token could run the scrape.");
  }

  if (!Array.isArray(rows)) {
    throw new Error("Apify response is not an array of jobs.");
  }

  const mapped = rows.map((job: any) => {
    const postedAt = firstText(job.postedAt, job.postedTime);
    return ({
    externalId: String(job.id ?? job.jobKey ?? job.jk ?? `${firstText(job.title, job.positionName, "job")}-${firstText(job.companyName, job.company, "company")}-${firstText(job.jobUrl, job.url, crypto.randomUUID())}`),
    title: firstText(job.title, job.positionName, job.jobTitle, job.role, "Unknown role"),
    company: firstText(job.companyName, job.company, job.companyTitle, "Unknown company"),
    location: firstText(job.location, job.formattedLocation, "Unknown"),
    remoteType: detectRemoteType(job),
    easyApply: detectEasyApply(job) ? 1 : 0,
    stack: detectStack(job),
    salary: firstText(job.salary, job.salaryText),
    jobType: normalizeJobType(job.jobType),
    postedAt,
    postedAtDate: toPostedAtDateIso(job, postedAt),
    url: firstText(job.jobUrl, job.url),
    description: firstText(job.descriptionText, job.snippet, job.description),
    source: "apify"
  })});

  const softwareRoleRegex = /(software engineer|full[ -]?stack|frontend|front[ -]?end|backend|back[ -]?end|web developer|application developer|api engineer|platform engineer|java developer|python developer|golang developer|node\.?js developer|react developer)/i;
  const blockedRoleRegex = /(network engineer|network administrator|noc engineer|telecom engineer|infrastructure engineer)/i;

  return mapped.filter((job) => {
    const title = `${job.title} ${job.description}`.trim();
    const isSoftware = softwareRoleRegex.test(title);
    const isBlocked = blockedRoleRegex.test(title);
    const isRemote = job.remoteType === "remote";
    return isSoftware && !isBlocked && isRemote;
  }).map((job) => ({
    ...job,
    bestMatchScore: calcBestMatchScore(job)
  }));
}
