-- AlterTable
ALTER TABLE "client_intake_links" ADD COLUMN "voice_pin" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "client_intake_links_voice_pin_key" ON "client_intake_links"("voice_pin");

-- CreateTable
CREATE TABLE "client_intake_voice_sessions" (
    "id" TEXT NOT NULL,
    "client_intake_link_id" TEXT NOT NULL,
    "twilio_call_sid" TEXT NOT NULL,
    "state" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_intake_voice_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_intake_voice_sessions_twilio_call_sid_key" ON "client_intake_voice_sessions"("twilio_call_sid");

-- CreateIndex
CREATE INDEX "client_intake_voice_sessions_client_intake_link_id_idx" ON "client_intake_voice_sessions"("client_intake_link_id");

-- AddForeignKey
ALTER TABLE "client_intake_voice_sessions" ADD CONSTRAINT "client_intake_voice_sessions_client_intake_link_id_fkey" FOREIGN KEY ("client_intake_link_id") REFERENCES "client_intake_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;