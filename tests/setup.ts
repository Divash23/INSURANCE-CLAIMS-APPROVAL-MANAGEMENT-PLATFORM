import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, afterEach, beforeAll } from "vitest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "claimflow-uploads-"));

let memory: MongoMemoryServer | null = null;

beforeAll(async () => {
  // TEST_MONGO_URI lets CI / Docker point at a real MongoDB; default is an in-memory server.
  let uri = process.env.TEST_MONGO_URI;
  if (!uri) {
    memory = await MongoMemoryServer.create();
    uri = memory.getUri("claimflow_test");
  }
  await mongoose.connect(uri);
});

afterEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await memory?.stop();
});
