import { auth } from '../../auth/auth.js';
import type { Role, UserStatus, UpdateProfileInput } from './profile.schema.js';

/** Better Auth-এর internalAdapter দিয়ে ইউজার আপডেট — আইডি/টাইপ সামঞ্জস্য বজায় থাকে */
async function internal() {
  return (await auth.$context).internalAdapter;
}

export async function updateProfile(userId: string, data: UpdateProfileInput) {
  const ia = await internal();
  return ia.updateUser(userId, data as Record<string, unknown>);
}

export async function setRole(userId: string, role: Role) {
  const ia = await internal();
  return ia.updateUser(userId, { role } as Record<string, unknown>);
}

export async function setStatus(userId: string, status: UserStatus) {
  const ia = await internal();
  await ia.updateUser(userId, { status } as Record<string, unknown>);
  if (status === 'blocked') await ia.deleteUserSessions(userId); // ব্লক করলে সব সেশন বাতিল
}

export async function findUser(userId: string) {
  const ia = await internal();
  return ia.findUserById(userId);
}
