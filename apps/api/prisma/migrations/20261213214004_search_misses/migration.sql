-- CreateTable
CREATE TABLE "SearchMiss" (
    "id" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "normalizedQuery" TEXT NOT NULL,
    "suggested" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchMiss_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SearchMiss_countryCode_normalizedQuery_idx" ON "SearchMiss"("countryCode", "normalizedQuery");

-- CreateIndex
CREATE INDEX "SearchMiss_createdAt_idx" ON "SearchMiss"("createdAt");
