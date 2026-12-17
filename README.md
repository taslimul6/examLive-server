# examlive-api

examLive REST API — Express + TypeScript + MongoDB (অফিসিয়াল ড্রাইভার) + Better Auth।
পরিকল্পনা: `../docs/`

## চালানো
```bash
cp .env.example .env     # মান বসান (MONGODB_URI আবশ্যক)
npm install
npm run dev              # http://localhost:4000
```
লোকাল MongoDB: `docker run -d -p 27017:27017 --name examlive-mongo mongo:7`

## স্ক্রিপ্ট
`dev` · `build` · `start` · `typecheck` · `lint` · `test` · `format`

## ডিপ্লয় (Vercel)
`api/index.ts` Express অ্যাপ এক্সপোর্ট করে, `vercel.json` সব পাথ সেদিকে পাঠায়।
Vercel-এ `.env.example`-এর সব ভেরিয়েবল সেট করুন। চেক: `/health`, `/health/db`।
