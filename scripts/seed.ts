/** ইনডেক্স + বিষয়/অধ্যায় সিড (আইডেমপোটেন্ট) */
import { closeClient } from '../src/db/client.js';
import { syncIndexes } from '../src/db/indexes.js';
import { seedSubjects } from '../src/modules/subjects/subjects.service.js';

await syncIndexes();
console.log('✔ ইনডেক্স হালনাগাদ');
const added = await seedSubjects();
console.log(`✔ বিষয় সিড: নতুন ${added}টি`);
await closeClient();
