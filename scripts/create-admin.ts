/**
 * প্রথম Admin তৈরি/উন্নীত করা।
 * ব্যবহার: ADMIN_EMAIL=… ADMIN_PASSWORD=… [ADMIN_NAME=…] npm run create-admin
 * ইমেইলে ব্যবহারকারী আগে থাকলে শুধু রোল `admin` করা হয়।
 */
import { auth } from '../src/auth/auth.js';
import { closeClient } from '../src/db/client.js';
import { users } from '../src/db/collections.js';
import { setRole } from '../src/modules/users/users.service.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || 'Admin';

if (!email || !password) {
  console.error('ADMIN_EMAIL ও ADMIN_PASSWORD দিন');
  process.exit(1);
}

let existing = await users().findOne({ email });
if (!existing) {
  await auth.api.signUpEmail({ body: { name, email, password } });
  existing = await users().findOne({ email });
}
if (!existing) throw new Error('ব্যবহারকারী তৈরি হয়নি');

await setRole(existing._id.toString(), 'admin');
console.log(`✔ ${email} এখন Admin`);
await closeClient();
