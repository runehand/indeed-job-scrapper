export function getRefreshSuggestion(lastScrapedAt: string | null) {
  if (!lastScrapedAt) return "No scrape yet. Run your first scrape.";

  const last = new Date(lastScrapedAt);
  if (Number.isNaN(last.getTime())) return "No scrape yet. Run your first scrape.";
  const hours = (Date.now() - last.getTime()) / 36e5;

  if (hours < 2) return "Fresh data. No scrape needed yet.";
  if (hours < 8) return "Jobs may have changed. Scrape if you need the latest listings.";
  return "Scrape new jobs now. Data is getting stale.";
}

export function formatLastUpdated(lastScrapedAt: string | null) {
  if (!lastScrapedAt) return "Never";
  const d = new Date(lastScrapedAt);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString();
}
