import { NextResponse } from "next/server";
import { scrapeIndeedJobs } from "@/lib/apify";
import { getSelectedApifyToken } from "@/lib/apify-tokens-db";
import { upsertJobs } from "@/lib/db";
import { setScrapeState } from "@/lib/scrape-status";

const SOFTWARE_ENGINEERING_QUERY =
  "(software engineer OR backend engineer OR frontend engineer OR full stack engineer OR web developer OR application developer OR platform engineer OR api engineer OR java developer OR python developer OR golang developer OR node.js developer OR react developer) NOT (network engineer OR network administrator OR noc engineer OR telecom engineer OR infrastructure engineer)";

export async function POST(req: Request) {
  setScrapeState({
    running: true,
    stage: "starting",
    message: "Starting scrape request...",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    count: 0
  });
  try {
    const body = await req.json();
    const selectedToken = await getSelectedApifyToken();
    if (!selectedToken) {
      throw new Error("No selected active token. Go to /tokens and select one token.");
    }
    setScrapeState({
      stage: "fetching",
      message: "Fetching jobs from Apify..."
    });
    const jobs = await scrapeIndeedJobs({
      query: body.query || SOFTWARE_ENGINEERING_QUERY,
      location: body.location || "United States",
      maxItems: Number(body.maxItems || 1000),
      daysOld: Number(body.daysOld || 7),
      remote: "remote",
      jobType: body.jobType || "all",
      tokenId: selectedToken.id
    });

    setScrapeState({
      stage: "saving",
      message: `Saving ${jobs.length} jobs to MongoDB...`,
      count: jobs.length
    });
    await upsertJobs(jobs);
    setScrapeState({
      running: false,
      stage: "completed",
      message: `Completed. Saved ${jobs.length} jobs.`,
      finishedAt: new Date().toISOString(),
      error: null,
      count: jobs.length
    });
    return NextResponse.json({ count: jobs.length });
  } catch (error: any) {
    setScrapeState({
      running: false,
      stage: "failed",
      message: "Scrape failed.",
      finishedAt: new Date().toISOString(),
      error: error.message || "Scrape failed"
    });
    return NextResponse.json({ error: error.message || "Scrape failed" }, { status: 500 });
  }
}
