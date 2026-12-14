-- DropForeignKey
ALTER TABLE "Syllabi" DROP CONSTRAINT "Syllabi_courseID_fkey";

-- AddForeignKey
ALTER TABLE "Syllabi" ADD CONSTRAINT "Syllabi_courseID_fkey" FOREIGN KEY ("courseID") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
