import { MongoClient, ObjectId } from "mongodb";

const dbName = process.env.MONGODB_DB || "indeed_scrapper";

type TokenDoc = {
  _id?: ObjectId;
  token: string;
  label?: string;
  active: boolean;
  selected?: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const globalForMongo = globalThis as unknown as {
  mongoClient?: MongoClient;
  mongoClientPromise?: Promise<MongoClient>;
};

async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is missing. Add it to .env.local.");
  if (!globalForMongo.mongoClient) {
    globalForMongo.mongoClient = new MongoClient(uri);
    globalForMongo.mongoClientPromise = globalForMongo.mongoClient.connect();
  }
  const connectedClient = await globalForMongo.mongoClientPromise!;
  return connectedClient.db(dbName);
}

export async function getStoredApifyTokens() {
  const db = await getDb();
  const docs = await db.collection<TokenDoc>("apify_tokens").find({ active: true }).sort({ selected: -1, updatedAt: -1 }).toArray();
  return docs.map((x) => ({
    id: String(x._id),
    token: x.token,
    label: x.label || "",
    active: x.active,
    selected: Boolean(x.selected),
    createdAt: x.createdAt,
    updatedAt: x.updatedAt
  }));
}

export async function getSelectedApifyToken() {
  const db = await getDb();
  const row = await db.collection<TokenDoc>("apify_tokens").findOne({ selected: true, active: true });
  if (!row) return null;
  return {
    id: String(row._id),
    token: row.token,
    label: row.label || "",
    active: row.active,
    selected: Boolean(row.selected),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

export async function getAllStoredApifyTokens() {
  const db = await getDb();
  const docs = await db.collection<TokenDoc>("apify_tokens").find({}).sort({ selected: -1, updatedAt: -1 }).toArray();
  return docs.map((x) => ({
    id: String(x._id),
    token: x.token,
    label: x.label || "",
    active: x.active,
    selected: Boolean(x.selected),
    createdAt: x.createdAt,
    updatedAt: x.updatedAt
  }));
}

export async function createApifyToken(input: { token: string; label?: string }) {
  const db = await getDb();
  const now = new Date();
  const doc: TokenDoc = {
    token: input.token.trim(),
    label: (input.label || "").trim(),
    active: true,
    selected: false,
    createdAt: now,
    updatedAt: now
  };
  const res = await db.collection<TokenDoc>("apify_tokens").insertOne(doc);
  return { id: String(res.insertedId) };
}

export async function updateApifyToken(id: string, input: { label?: string; active?: boolean }) {
  const db = await getDb();
  const update: any = { updatedAt: new Date() };
  if (typeof input.label === "string") update.label = input.label.trim();
  if (typeof input.active === "boolean") {
    update.active = input.active;
    if (!input.active) update.selected = false;
  }
  await db.collection<TokenDoc>("apify_tokens").updateOne({ _id: new ObjectId(id) }, { $set: update });
}

export async function setSelectedApifyToken(id: string) {
  const db = await getDb();
  const now = new Date();
  await db.collection<TokenDoc>("apify_tokens").updateMany({}, { $set: { selected: false, updatedAt: now } });
  await db.collection<TokenDoc>("apify_tokens").updateOne({ _id: new ObjectId(id), active: true }, { $set: { selected: true, updatedAt: now } });
}

export async function deleteApifyToken(id: string) {
  const db = await getDb();
  await db.collection<TokenDoc>("apify_tokens").deleteOne({ _id: new ObjectId(id) });
}
