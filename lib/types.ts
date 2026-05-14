export type Job = {
  id: number;
  externalId: string;
  title: string;
  company: string;
  location: string;
  remoteType: string;
  easyApply: number;
  stack: string;
  salary: string;
  jobType: string;
  postedAt: string;
  url: string;
  description: string;
  source: string;
  scrapedAt: string;
};

export type ScrapeFilters = {
  query: string;
  location: string;
  remote: string;
  easyApply: boolean;
  stack: string;
  daysOld: number;
  jobType: string;
  maxItems: number;
};