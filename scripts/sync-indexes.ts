import { closeClient } from '../src/db/client.js';
import { syncIndexes } from '../src/db/indexes.js';

await syncIndexes();
console.log('✔ ইনডেক্স হালনাগাদ হয়েছে');
await closeClient();
