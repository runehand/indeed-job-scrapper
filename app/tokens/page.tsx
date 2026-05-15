"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type TokenRow = {
  id: string;
  label: string;
  active: boolean;
  selected?: boolean;
  tokenPreview: string;
  createdAt: string;
  updatedAt: string;
  isValid: boolean;
  username?: string;
  monthlyUsageCreditsUsd?: number | null;
  monthlyUsageLimitUsd?: number | null;
  monthlyRemainingCreditsUsd?: number | null;
  error?: string;
};

export default function TokensPage() {
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [token, setToken] = useState("");
  const [label, setLabel] = useState("");
  const [loadingTokens, setLoadingTokens] = useState(true);

  async function loadAll() {
    setLoadingTokens(true);
    const s = await fetch("/api/apify/tokens/status", { cache: "no-store" }).then((r) => r.json());
    setTokens(s.rows || []);
    setLoadingTokens(false);
  }

  async function addToken() {
    if (!token.trim()) return;
    await fetch("/api/apify/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, label })
    });
    setToken("");
    setLabel("");
    await loadAll();
  }

  async function toggleActive(id: string, active: boolean) {
    await fetch(`/api/apify/tokens/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active })
    });
    await loadAll();
  }

  async function removeToken(id: string) {
    await fetch(`/api/apify/tokens/${id}`, { method: "DELETE" });
    await loadAll();
  }

  async function selectToken(id: string) {
    const optimistic = tokens.map((t) => ({ ...t, selected: t.id === id }));
    setTokens(optimistic);
    await fetch(`/api/apify/tokens/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected: true })
    });
    await loadAll();
  }

  useEffect(() => {
    loadAll();
  }, []);

  return (
    <main>
      <nav className="topNav">
        <Link className="navLink" href="/">Jobs</Link>
        <Link className="navLink activeNav" href="/tokens">Tokens</Link>
      </nav>
      <section className="panel">
        <div className="title" style={{ fontSize: 22 }}>Apify Tokens</div>
        <div className="filters" style={{ marginTop: 10 }}>
          <label>Label<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="optional label" /></label>
          <label>API Token<input value={token} onChange={(e) => setToken(e.target.value)} placeholder="apify_api_..." /></label>
          <div className="row"><button onClick={addToken} disabled={loadingTokens}>{loadingTokens ? "Loading..." : "Add Token"}</button></div>
          <div className="row"><button className="secondaryBtn" onClick={loadAll} disabled={loadingTokens}>{loadingTokens ? "Refreshing..." : "Refresh Status"}</button></div>
        </div>
      </section>

      <section className="panel jobs" style={{ marginTop: 12 }}>
        <div className="listHeader">Token List ({tokens.length})</div>
        <div className="jobsScroll">
          {loadingTokens && <div className="meta">Loading token status...</div>}
          {tokens.map((t) => {
            const used = t.monthlyUsageCreditsUsd;
            const limit = t.monthlyUsageLimitUsd;
            const remaining = t.monthlyRemainingCreditsUsd;
            const pct = typeof used === "number" && typeof limit === "number" && limit > 0
              ? Math.min(100, Math.max(0, (used / limit) * 100))
              : 0;
            const pctLabel = typeof used === "number" && typeof limit === "number" && limit > 0
              ? `${pct.toFixed(1)}% used`
              : "N/A";
            return (
              <article className="jobCard" key={t.id}>
                <h3>{t.label || "(no label)"}</h3>
                <div className="meta">{t.tokenPreview} | {t.username || "-"}</div>
                <div className="meta">Status: {t.active ? "Active" : "Unactive"} | valid: {String(Boolean(t.isValid))}</div>
                <div className="meta">In use: {t.selected ? "Yes" : "No"}</div>
                <div className="progressWrap">
                  <div className="progressBar">
                    <div className="progressFill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="meta" style={{ marginTop: 6 }}>Progress: {pctLabel}</div>
                </div>
                <div className="meta">
                  Used: {typeof used === "number" ? `$${used.toFixed(2)}` : "N/A"} |
                  Remaining: {typeof remaining === "number" ? ` $${remaining.toFixed(2)}` : " N/A"} |
                  Total: {typeof limit === "number" ? ` $${limit.toFixed(2)}` : " N/A"}
                </div>
                {t.error ? <div className="meta">Error: {t.error}</div> : null}
                <div className="meta">Updated: {new Date(t.updatedAt).toLocaleString()}</div>
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="secondaryBtn" onClick={() => selectToken(t.id)} disabled={!t.active || t.selected}>
                    {t.selected ? "In Use" : "Use"}
                  </button>
                  <button className="secondaryBtn" onClick={() => toggleActive(t.id, !t.active)}>{t.active ? "Set Unactive" : "Set Active"}</button>
                  <button onClick={() => removeToken(t.id)}>Delete</button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}

