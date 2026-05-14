import { MongoClient } from "mongodb";

const dbName = process.env.MONGODB_DB || "indeed_scrapper";

type MetaDoc = { _id: string; lastScrapedAt: Date };

type JobDoc = {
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
  postedAtDate?: string;
  url: string;
  description: string;
  bestMatchScore?: number;
  source: string;
  createdAt?: Date;
  updatedAt?: Date;
};

const globalForMongo = globalThis as unknown as {
  mongoClient?: MongoClient;
  mongoClientPromise?: Promise<MongoClient>;
};

async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is missing. Add it to .env.local.");
  }

  if (!globalForMongo.mongoClient) {
    globalForMongo.mongoClient = new MongoClient(uri);
    globalForMongo.mongoClientPromise = globalForMongo.mongoClient.connect();
  }

  const connectedClient = await globalForMongo.mongoClientPromise!;
  return connectedClient.db(dbName);
}

export async function upsertJobs(jobs: JobDoc[]) {
  const db = await getDb();
  const col = db.collection<JobDoc>("jobs");

  if (jobs.length > 0) {
    await col.bulkWrite(
      jobs.map((job) => ({
        updateOne: {
          filter: { externalId: job.externalId },
          update: {
            $set: {
              ...job,
              updatedAt: new Date()
            },
            $setOnInsert: { createdAt: new Date() }
          },
          upsert: true
        }
      }))
    );
  }

  await db.collection<MetaDoc>("meta").updateOne(
    { _id: "scrape" },
    { $set: { lastScrapedAt: new Date() } },
    { upsert: true }
  );
}

export async function getJobs(filters: {
  query?: string;
  remote?: string;
  easyApply?: string;
  stack?: string;
  jobType?: string;
}) {
  const db = await getDb();
  const query: any = {};

  if (filters.query) {
    query.$or = [
      { title: { $regex: filters.query, $options: "i" } },
      { company: { $regex: filters.query, $options: "i" } },
      { description: { $regex: filters.query, $options: "i" } }
    ];
  }
  if (filters.remote && filters.remote !== "all") query.remoteType = filters.remote;
  if (filters.easyApply && filters.easyApply !== "all") query.easyApply = filters.easyApply === "yes" ? 1 : 0;
  if (filters.stack && filters.stack !== "all") query.stack = { $regex: filters.stack, $options: "i" };
  if (filters.jobType && filters.jobType !== "all") query.jobType = filters.jobType;

  const docs = await db.collection<JobDoc>("jobs").find(query).sort({ postedAtDate: -1, updatedAt: -1 }).limit(300).toArray();

  return docs.map((x: any) => ({
    id: String(x._id),
    externalId: x.externalId,
    title: x.title,
    company: x.company,
    location: x.location,
    remoteType: x.remoteType,
    easyApply: x.easyApply,
    stack: x.stack,
    salary: x.salary,
    jobType: x.jobType,
    postedAt: x.postedAt,
    postedAtDate: x.postedAtDate ?? "",
    url: x.url,
    description: x.description,
    source: x.source,
    bestMatchScore: x.bestMatchScore ?? 0,
    scrapedAt: x.updatedAt?.toISOString?.() ?? ""
  }));
}

export async function getFilterValues() {
  const db = await getDb();
  const [remoteTypes, stacks, jobTypes] = await Promise.all([
    db.collection<JobDoc>("jobs").distinct("remoteType", { remoteType: { $ne: "" } }),
    db.collection<JobDoc>("jobs").distinct("stack", { stack: { $ne: "" } }),
    db.collection<JobDoc>("jobs").distinct("jobType", { jobType: { $ne: "" } })
  ]);

  return { remoteTypes, stacks, jobTypes };
}

export async function getLastScrapedAt() {
  const db = await getDb();
  const row = await db.collection<MetaDoc>("meta").findOne({ _id: "scrape" });
  if (!row?.lastScrapedAt) return null;
  return new Date(row.lastScrapedAt).toISOString();
}
