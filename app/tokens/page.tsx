"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type TokenRow = {
  id: string;
  label: string;
  active: boolean;
  tokenPreview: string;
  createdAt: string;
  updatedAt: string;
  isValid: boolean;
  username?: string;
  monthlyUsageCreditsUsd?: number;
  monthlyUsageLimitUsd?: number;
  error?: string;
};

export default function TokensPage() {
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [token, setToken] = useState("");
  const [label, setLabel] = useState("");

  async function loadAll() {
    const s = await fetch("/api/apify/tokens/status", { cache: "no-store" }).then((r) => r.json());
    setTokens(s.rows || []);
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
          <div className="row"><button onClick={addToken}>Add Token</button></div>
          <div className="row"><button className="secondaryBtn" onClick={loadAll}>Refresh Status</button></div>
        </div>
      </section>

      <section className="panel jobs" style={{ marginTop: 12 }}>
        <div className="listHeader">Token List ({tokens.length})</div>
        <div className="jobsScroll">
          {tokens.map((t) => {
            const used = Number(t.monthlyUsageCreditsUsd ?? 0);
            const limit = Number(t.monthlyUsageLimitUsd ?? 0);
            const pct = limit > 0 ? Math.min(100, Math.max(0, (used / limit) * 100)) : 0;
            const remaining = Math.max(0, limit - used);
            return (
              <article className="jobCard" key={t.id}>
                <h3>{t.label || "(no label)"}</h3>
                <div className="meta">{t.tokenPreview} • {t.username || "-"}</div>
                <div className="meta">{t.active ? "active" : "inactive"} • valid: {String(Boolean(t.isValid))}</div>
                <div className="progressWrap">
                  <div className="progressBar">
                    <div className="progressFill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="meta">Used: ${used.toFixed(2)} / ${limit.toFixed(2)} • Remaining: ${remaining.toFixed(2)}</div>
                {t.error ? <div className="meta">Error: {t.error}</div> : null}
                <div className="meta">Updated: {new Date(t.updatedAt).toLocaleString()}</div>
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="secondaryBtn" onClick={() => toggleActive(t.id, !t.active)}>{t.active ? "Disable" : "Enable"}</button>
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
