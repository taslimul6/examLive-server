import dns from 'node:dns';
import { MongoClient } from 'mongodb';
import { env } from '../config/env.js';

if (env.DNS_SERVERS) {
  dns.setServers(
    env.DNS_SERVERS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/**
 * MongoClient তৈরি হয় সিঙ্ক্রোনাসভাবে এবং প্রথম অপারেশনে নিজে কানেক্ট করে।
 * সার্ভারলেসে (Vercel) প্রতি ইনভোকেশনে নতুন কানেকশন এড়াতে globalThis-এ ক্যাশ করা।
 */
const g = globalThis as unknown as { __examliveMongo?: MongoClient };

export const mongoClient: MongoClient =
  (g.__examliveMongo ??= new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  }));

export const db = mongoClient.db(env.MONGODB_DB);

export async function pingDb(): Promise<boolean> {
  await db.command({ ping: 1 });
  return true;
}

export async function closeClient(): Promise<void> {
  await mongoClient.close();
  g.__examliveMongo = undefined;
}
