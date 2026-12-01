-- "User"."createdAt" was added later with a DB default, so existing users got the
-- migration time. Use each user's earliest known activity instead (quiz created or
-- session hosted); users with no activity get the oldest of those dates so they
-- don't look newer than people who signed up after the migration.
WITH activity AS (
  SELECT u.id,
         LEAST(
           (SELECT MIN(q."createdAt") FROM "Quiz" q WHERE q."userId" = u.id),
           (SELECT MIN(h."start_date") FROM "HostedQuizzes" h WHERE h."hostId" = u.id)
         ) AS first_seen
  FROM "User" u
),
fallback AS (
  SELECT COALESCE(
    (SELECT MIN("createdAt") FROM "Quiz"),
    (SELECT MIN("start_date") FROM "HostedQuizzes"),
    CURRENT_TIMESTAMP
  ) AS ts
)
UPDATE "User" u
SET "createdAt" = COALESCE(a.first_seen, (SELECT ts FROM fallback))
FROM activity a
WHERE a.id = u.id
  AND u."createdAt" >= (SELECT MAX(finished_at) - INTERVAL '1 day' FROM "_prisma_migrations" WHERE migration_name LIKE '%simplify_arenas_sessions_notifications');
