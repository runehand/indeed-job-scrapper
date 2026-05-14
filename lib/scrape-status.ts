export type ScrapeState = {
  running: boolean;
  stage: string;
  message: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  count: number;
};

const state: ScrapeState = {
  running: false,
  stage: "idle",
  message: "Idle",
  startedAt: null,
  finishedAt: null,
  error: null,
  count: 0
};

export function getScrapeState() {
  return state;
}

export function setScrapeState(next: Partial<ScrapeState>) {
  Object.assign(state, next);
  console.log("[scrape-status]", JSON.stringify(state));
}