-- Add the kind of intake participant (client, witness, opposing party, etc.)
CREATE TYPE "ClientIntakeKind" AS ENUM ('CLIENT', 'CO_CLIENT', 'WITNESS', 'OPPOSING_PARTY', 'EXPERT', 'OTHER');

ALTER TABLE "client_intake_links"
ADD COLUMN "kind" "ClientIntakeKind" NOT NULL DEFAULT 'CLIENT';
