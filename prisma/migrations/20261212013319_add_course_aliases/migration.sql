/*
  Warnings:

  - A unique constraint covering the columns `[catalogCode]` on the table `Course` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateTable
CREATE TABLE "CourseAlias" (
    "catalogCode" TEXT NOT NULL,
    "courseID" TEXT NOT NULL,

    CONSTRAINT "CourseAlias_pkey" PRIMARY KEY ("catalogCode")
);

-- CreateIndex
CREATE INDEX "CourseAlias_courseID_idx" ON "CourseAlias"("courseID");

-- CreateIndex
CREATE UNIQUE INDEX "Course_catalogCode_key" ON "Course"("catalogCode");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "Syllabi_courseID_idx" ON "Syllabi"("courseID");

-- AddForeignKey
ALTER TABLE "CourseAlias" ADD CONSTRAINT "CourseAlias_courseID_fkey" FOREIGN KEY ("courseID") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
