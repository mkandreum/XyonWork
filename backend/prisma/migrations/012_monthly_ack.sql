-- Acuse mensual del registro de jornada por el trabajador (idempotente).
CREATE TABLE IF NOT EXISTS "MonthlyAck" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "recordsHash" TEXT NOT NULL,
    "records" INTEGER NOT NULL,
    "totalHours" DOUBLE PRECISION NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MonthlyAck_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MonthlyAck_userId_year_month_key" ON "MonthlyAck"("userId", "year", "month");
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MonthlyAck_userId_fkey') THEN
        ALTER TABLE "MonthlyAck" ADD CONSTRAINT "MonthlyAck_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
