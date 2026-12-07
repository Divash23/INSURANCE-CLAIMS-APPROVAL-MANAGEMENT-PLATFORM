import mongoose from "mongoose";
import { env } from "./env";

export async function connectDatabase(uri: string = env.mongoUri): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  if (!env.isTest) console.log(`[DB] Connected to ${uri.replace(/\/\/.*@/, "//***@")}`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
