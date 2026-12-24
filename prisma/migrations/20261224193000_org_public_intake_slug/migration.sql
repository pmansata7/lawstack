-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "intake_slug" TEXT;
ALTER TABLE "organizations" ADD COLUMN "public_intake_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "organizations_intake_slug_key" ON "organizations"("intake_slug");

-- CreateEnum
CREATE TYPE "ClientIntakeLinkSource" AS ENUM ('LAWYER', 'FIRM_PORTAL');

-- AlterTable
ALTER TABLE "client_intake_links" ADD COLUMN "source" "ClientIntakeLinkSource" NOT NULL DEFAULT 'LAWYER';

-- CreateIndex
CREATE INDEX "client_intake_links_organization_id_source_idx" ON "client_intake_links"("organization_id", "source");