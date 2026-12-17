import 'dotenv/config';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      // ইন্টিগ্রেশন টেস্ট সবসময় আলাদা ডেটাবেসে — dev/prod ডেটায় হাত দেয় না
      MONGODB_DB: 'examlive_test',
      MONGODB_URI: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? 'test-secret-test-secret-test-secret-123',
      CRON_SECRET: 'test-cron-secret',
      WEB_ORIGIN: 'http://localhost:3200',
      DNS_SERVERS: process.env.DNS_SERVERS ?? '',
    },
  },
});
