import { randomBytes } from "crypto";
import { prisma } from "@repo/database"; // import prisma client instance from @repo/database package

// the "QuizArena" account that owns auto-generated content (weekly arena quizzes)
export const SYSTEM_USER_EMAIL = "system@quizarena.local";
const SYSTEM_USERNAME = "QuizArena";

let cachedSystemUserId: string | null = null;

// create the system user if it does not exist yet (safe to call on every boot)
export async function ensureSystemUser() {
  const user = await prisma.user.upsert({
    where: { email: SYSTEM_USER_EMAIL },
    update: { role: "system" },
    create: {
      email: SYSTEM_USER_EMAIL,
      username: SYSTEM_USERNAME,
      role: "system",
      // random secret nobody knows; login is also blocked for role "system"
      password: randomBytes(32).toString("hex"),
    },
    select: { id: true },
  });
  cachedSystemUserId = user.id;
  return user.id;
}

// get the system user id (creates the user on first use)
export async function getSystemUserId() {
  return cachedSystemUserId ?? (await ensureSystemUser());
}
