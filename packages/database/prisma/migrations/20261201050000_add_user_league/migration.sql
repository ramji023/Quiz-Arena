-- CreateEnum
CREATE TYPE "League" AS ENUM ('bronze', 'silver', 'gold', 'platinum', 'diamond');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "league" "League";

