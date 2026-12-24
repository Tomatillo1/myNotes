-- CreateEnum
CREATE TYPE "LinkStyle" AS ENUM ('PLEIN', 'TIRETS', 'POINTILLES', 'DOUBLE');

-- CreateEnum
CREATE TYPE "LinkArrow" AS ENUM ('AUCUNE', 'UN_SENS', 'DEUX_SENS');

-- CreateTable
CREATE TABLE "RelNode" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "color" TEXT NOT NULL DEFAULT 'ardoise',
    "imageId" TEXT,
    "x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "y" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RelNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelType" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'bleu',
    "style" "LinkStyle" NOT NULL DEFAULT 'PLEIN',
    "arrow" "LinkArrow" NOT NULL DEFAULT 'AUCUNE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RelType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelLink" (
    "id" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RelLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RelNode_documentId_idx" ON "RelNode"("documentId");

-- CreateIndex
CREATE INDEX "RelType_documentId_idx" ON "RelType"("documentId");

-- CreateIndex
CREATE INDEX "RelLink_toId_idx" ON "RelLink"("toId");

-- CreateIndex
CREATE INDEX "RelLink_typeId_idx" ON "RelLink"("typeId");

-- CreateIndex
CREATE UNIQUE INDEX "RelLink_fromId_toId_typeId_key" ON "RelLink"("fromId", "toId", "typeId");

-- AddForeignKey
ALTER TABLE "RelNode" ADD CONSTRAINT "RelNode_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelType" ADD CONSTRAINT "RelType_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelLink" ADD CONSTRAINT "RelLink_fromId_fkey" FOREIGN KEY ("fromId") REFERENCES "RelNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelLink" ADD CONSTRAINT "RelLink_toId_fkey" FOREIGN KEY ("toId") REFERENCES "RelNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelLink" ADD CONSTRAINT "RelLink_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "RelType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

