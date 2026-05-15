"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  remoteType: string;
  easyApply: number;
  stack: string;
  salary: string;
  jobType: string;
  postedAt: string;
  postedAtDate?: string;
  url: string;
  description: string;
  bestMatchScore?: number;
  scrapedAt?: string;
};

type Filters = {
  remoteTypes: string[];
  stacks: string[];
  jobTypes: string[];
};

const SOFTWARE_ENGINEERING_QUERY =
  "(software engineer OR backend engineer OR frontend engineer OR full stack engineer OR web developer OR application developer OR platform engineer OR api engineer OR java developer OR python developer OR golang developer OR node.js developer OR react developer) NOT (network engineer OR network administrator OR noc engineer OR telecom engineer OR infrastructure engineer)";

function toCompactPostedLabel(postedAt: string) {
  const text = (postedAt || "").toLowerCase().trim();
  if (!text) return "unknown";
  if (text.includes("just posted") || text === "today") return "just now";
  if (text === "yesterday") return "1d ago";
  const m = text.match(/(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|months?|mos?|mo|years?|yrs?|y)/i);
  if (!m) return postedAt;
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  if (u.startsWith("min") || u === "m") return `${n}m ago`;
  if (u.startsWith("hour") || u.startsWith("hr") || u === "h") return `${n}h ago`;
  if (u.startsWith("day") || u === "d") return `${n}d ago`;
  if (u.startsWith("week") || u === "w") return `${n}w ago`;
  if (u.startsWith("month") || u.startsWith("mo")) return `${n}mo ago`;
  if (u.startsWith("year") || u.startsWith("yr") || u === "y") return `${n}y ago`;
  return postedAt;
}

function toCompactPostedFromDate(postedAtDate?: string, fallbackPostedAt?: string) {
  if (postedAtDate) {
    const t = Date.parse(postedAtDate);
    if (!Number.isNaN(t)) {
      const diffMs = Math.max(0, Date.now() - t);
      const minute = 60 * 1000;
      const hour = 60 * minute;
      const day = 24 * hour;
      if (diffMs < minute) return "just now";
      if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
      if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
      return `${Math.floor(diffMs / day)}d ago`;
    }
  }
  return toCompactPostedLabel(fallbackPostedAt || "");
}

function isTodayIso(value?: string) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function normalizeDescription(text?: string) {
  if (!text) return "";
  return text
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "  ")
    .replace(/\r\n/g, "\n")
    .trim();
}

function getPreviewTags(job: Job) {
  const text = `${job.title} ${job.description} ${job.stack}`.toLowerCase();
  const terms = [
    "python", "java", "golang", "react", "node.js", "kubernetes", "aws", "gcp",
    "docker", "mongodb", "postgres", "graphql", "microservices", "full stack",
    "backend", "frontend", "remote", "api"
  ];
  return terms.filter((t) => text.includes(t)).slice(0, 8);
}

export default function HomePage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState({ lastUpdatedLabel: "Never", suggestion: "No scrape yet. Run your first scrape." });
  const [filters, setFilters] = useState<Filters>({ remoteTypes: [], stacks: [], jobTypes: [] });

  const [query, setQuery] = useState(SOFTWARE_ENGINEERING_QUERY);
  const [location, setLocation] = useState("United States");
  const [remote, setRemote] = useState("remote");
  const [easyApply, setEasyApply] = useState("all");
  const [stack, setStack] = useState("all");
  const [jobType, setJobType] = useState("all");
  const [daysOld, setDaysOld] = useState(7);
  const [maxItems, setMaxItems] = useState(1000);
  const [localSearch, setLocalSearch] = useState("");
  const [scrapeStatus, setScrapeStatus] = useState({ running: false, stage: "idle", message: "Idle", error: null as string | null });
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [leftFilter, setLeftFilter] = useState("all");

  const visibleJobs = jobs.filter((job) => {
    if (leftFilter === "unread") return !readIds[job.id];
    if (leftFilter === "today") return isTodayIso(job.postedAtDate || job.scrapedAt);
    return true;
  });
  const selectedIndex = selectedJob ? visibleJobs.findIndex((x) => x.id === selectedJob.id) : -1;

  async function loadJobs() {
    setLoadingJobs(true);
    const params = new URLSearchParams({ query: localSearch, remote, easyApply, stack, jobType });
    const res = await fetch(`/api/jobs?${params.toString()}`, { cache: "no-store" });
    const data = await res.json();
    const nextJobs = data.jobs || [];
    setJobs(nextJobs);
    if (!selectedJob && nextJobs.length > 0) setSelectedJob(nextJobs[0]);
    if (selectedJob) {
      const refreshed = nextJobs.find((x: Job) => x.id === selectedJob.id);
      if (refreshed) setSelectedJob(refreshed);
    }
    setLoadingJobs(false);
  }

  async function loadScrapeStatus() {
    const res = await fetch("/api/jobs/scrape/status", { cache: "no-store" });
    const data = await res.json();
    setScrapeStatus({ running: Boolean(data.running), stage: String(data.stage || "idle"), message: String(data.message || "Idle"), error: data.error || null });
  }

  async function loadMetaAndFilters() {
    setLoadingMeta(true);
    const [metaRes, filterRes] = await Promise.all([fetch("/api/meta", { cache: "no-store" }), fetch("/api/filters", { cache: "no-store" })]);
    setMeta(await metaRes.json());
    setFilters(await filterRes.json());
    setLoadingMeta(false);
  }

  async function handleScrape() {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, location, remote, jobType, daysOld, maxItems })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scrape failed");
      await Promise.all([loadJobs(), loadMetaAndFilters()]);
      alert(`Scraped ${data.count} jobs.`);
    } catch (error: any) {
      alert(error.message);
    } finally {
      await loadScrapeStatus();
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem("readJobIds");
    if (saved) {
      try {
        setReadIds(JSON.parse(saved));
      } catch {
        setReadIds({});
      }
    }
    loadJobs();
    loadMetaAndFilters();
    loadScrapeStatus();
  }, []);

  useEffect(() => {
    loadJobs();
  }, [remote, easyApply, stack, jobType, localSearch]);

  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => {
      loadScrapeStatus();
    }, 1200);
    return () => clearInterval(timer);
  }, [loading]);

  function markRead(jobId: string) {
    setReadIds((prev) => {
      if (prev[jobId]) return prev;
      const next = { ...prev, [jobId]: true };
      localStorage.setItem("readJobIds", JSON.stringify(next));
      return next;
    });
  }

  return (
    <main>
      <nav className="topNav">
        <Link className="navLink activeNav" href="/">Jobs</Link>
        <Link className="navLink" href="/tokens">Tokens</Link>
      </nav>
      <section className="header panel banner">
        <div className="bannerLeft">
          <div className="iconWrap">SCR</div>
          <div>
            <div className="title">Indeed Jobs Scraper</div>
            <div className="topStats">
              <span className="miniChip">Updated {loadingMeta ? "Loading..." : meta.lastUpdatedLabel}</span>
              <span className="miniChip">{scrapeStatus.message}{scrapeStatus.error ? ` (${scrapeStatus.error})` : ""}</span>
              <span className="miniChip">Items {visibleJobs.length}{selectedIndex >= 0 ? ` | Selected ${selectedIndex + 1}` : ""}</span>
            </div>
          </div>
        </div>
        <button disabled={loading} onClick={handleScrape}>{loading ? "Scraping..." : "Scrape"}</button>
      </section>

      <section className="panel filters">
        <label>Query<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Software roles query..." /></label>
        <label>Search<input value={localSearch} onChange={(e) => setLocalSearch(e.target.value)} placeholder="Filter saved jobs..." /></label>
        <div className="row"><button className="secondaryBtn" type="button" onClick={() => setQuery(SOFTWARE_ENGINEERING_QUERY)}>Auto Query</button></div>
        <label>Location<input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="United States" /></label>
        <label>Remote Type
          <select value={remote} onChange={(e) => setRemote(e.target.value)}>
            <option value="remote">Remote only</option>
            {loadingMeta ? <option value="remote">Loading...</option> : filters.remoteTypes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>Easy Apply
          <select value={easyApply} onChange={(e) => setEasyApply(e.target.value)}>
            <option value="all">All</option><option value="yes">Yes</option><option value="no">No</option>
          </select>
        </label>
        <label>Tech Stack
          <select value={stack} onChange={(e) => setStack(e.target.value)}>
            <option value="all">All</option>
            {loadingMeta ? <option value="all">Loading...</option> : filters.stacks.map((x) => <option key={x} value={x}>{x || "Unknown"}</option>)}
          </select>
        </label>
        <label>Job Type
          <select value={jobType} onChange={(e) => setJobType(e.target.value)}>
            <option value="all">All</option>
            {loadingMeta ? <option value="all">Loading...</option> : filters.jobTypes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>Days Old<input type="number" value={daysOld} onChange={(e) => setDaysOld(Number(e.target.value))} min={1} max={30} /></label>
        <label>Max Items<input type="number" value={maxItems} onChange={(e) => setMaxItems(Number(e.target.value))} min={50} max={10000} /></label>
      </section>

      <section className="grid">
        <div className="panel jobs">
          <div className="listHeader">Saved Jobs ({visibleJobs.length})</div>
          <div className="listFilters">
            <button className={`chip ${leftFilter === "all" ? "chipActive" : ""}`} onClick={() => setLeftFilter("all")} type="button">All</button>
            <button className={`chip ${leftFilter === "unread" ? "chipActive" : ""}`} onClick={() => setLeftFilter("unread")} type="button">Unread</button>
            <button className={`chip ${leftFilter === "today" ? "chipActive" : ""}`} onClick={() => setLeftFilter("today")} type="button">Today</button>
          </div>
          <div className="jobsScroll">
            {loadingJobs && <div className="meta">Loading jobs...</div>}
            {!loadingJobs && visibleJobs.length === 0 && <div className="meta">No jobs found yet. Adjust query/filters and run scrape.</div>}
            {visibleJobs.map((job) => (
              <article key={job.id} className={`jobCard ${selectedJob?.id === job.id ? "jobCardActive" : ""}`} onClick={() => { setSelectedJob(job); markRead(job.id); }}>
                <h3>{job.title}</h3>
                <div className="meta">{job.company} - {job.location}</div>
                <div className="meta">Posted: {toCompactPostedFromDate(job.postedAtDate, job.postedAt)}</div>
                <div className="meta">{job.scrapedAt ? `Saved: ${new Date(job.scrapedAt).toLocaleString()}` : ""}</div>
                {job.url ? <div className="meta"><a href={job.url} target="_blank" rel="noreferrer">Open job</a></div> : null}
                <div className="tags">
                  <span className="tag">{job.remoteType}</span>
                  {job.easyApply ? <span className="tag">easy apply</span> : null}
                  {job.jobType ? <span className="tag">{job.jobType}</span> : null}
                  <span className="tag matchTag">best match {job.bestMatchScore ?? 0}%</span>
                  {!readIds[job.id] ? <span className="tag">unread</span> : <span className="tag readTag">read</span>}
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="panel detailPanel">
          <div className="detailScroll">
            <h3 style={{ marginTop: 0 }}>{selectedJob?.title || "Select a job from the left"}</h3>
            {selectedJob ? (
              <>
                {selectedJob.url ? <p><a className="openBtn" href={selectedJob.url} target="_blank" rel="noreferrer">Open job</a></p> : null}
                <p className="meta">{selectedJob.company} - {selectedJob.location}</p>
                <p className="meta">Posted: {toCompactPostedFromDate(selectedJob.postedAtDate, selectedJob.postedAt)} {selectedJob.salary ? `| ${selectedJob.salary}` : ""}</p>
                <p className="meta">Type: {selectedJob.jobType || "Unknown"} | Remote: {selectedJob.remoteType}</p>
                <p className="meta">Best Match: {selectedJob.bestMatchScore ?? 0}%</p>
                <p className="meta">{selectedJob.stack ? `Stack: ${selectedJob.stack}` : "Stack: Not detected"}</p>
                <div className="tags" style={{ marginTop: 6 }}>
                  {getPreviewTags(selectedJob).map((t) => <span key={t} className="tag previewTag">{t}</span>)}
                </div>
                <pre className="description">{normalizeDescription(selectedJob.description) || "No description available."}</pre>
                {selectedJob.url ? <p><a href={selectedJob.url} target="_blank" rel="noreferrer">Open original Indeed job</a></p> : null}
              </>
            ) : (
              <p className="meta">Click any job card to view full details here.</p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

