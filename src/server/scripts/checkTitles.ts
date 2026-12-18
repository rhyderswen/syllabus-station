// pnpm check-titles

import * as cheerio from "cheerio";
import "dotenv/config";
import { prismaGlobal } from "~/sharedDb";

async function getDepartmentTitles(department: string) {
  const url = `https://bulletin.case.edu/course-descriptions/${department.toLowerCase()}/`;

  let response: Response | undefined;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      response = await fetch(url);

      if (response.status === 404) {
        console.warn(`${department} not found in bulletin (404). Skipping.`);
        return new Map<string, string>();
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      break;
    } catch (error) {
      if (attempt === 3) throw error;

      console.warn(`Fetch failed for ${department}, retrying (${attempt}/3)...`);
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }

  if (!response) throw new Error(`Failed to fetch ${department}`);

  const $ = cheerio.load(await response.text());
  const courses = new Map<string, string>();

  $(".courseblocktitle").each((_, element) => {
    const text = $(element).text().replace(/\s+/g, " ").trim();

    const split = text.split(". ");

    if (split.length < 3) {
      console.warn(`Unexpected course title format: ${text}`);
    } else if (split.length === 3) {
      courses.set(split[0], split[1]);
    } else {
      courses.set(split[0], split.slice(1, -1).join(". "));
    }
  });

  return courses;
}

const courses = await prismaGlobal.course.findMany({
  orderBy: {
    catalogCode: "asc",
  },
});
const aliases = await prismaGlobal.courseAlias.findMany({
  orderBy: {
    catalogCode: "asc",
  },
  select: {
    catalogCode: true,
    course: {
      select: {
        title: true,
      },
    },
  },
});
const allCourses = [
  ...courses.map((course) => ({
    catalogCode: course.catalogCode,
    title: course.title,
  })),
  ...aliases.map((alias) => ({
    catalogCode: alias.catalogCode,
    title: alias.course.title,
  })),
].sort((a, b) => a.catalogCode.localeCompare(b.catalogCode));
console.log("\n");

const firstDepartment = allCourses[0].catalogCode.split(" ")[0];
let currentDepartment = firstDepartment;
let currentDepartmentTitles: Map<string, string> = await getDepartmentTitles(firstDepartment);
for (const course of allCourses) {
  const departmentCode = course.catalogCode.split(" ")[0];
  if (departmentCode !== currentDepartment) {
    console.log(`Checking ${departmentCode}...`);
    currentDepartment = departmentCode;
    currentDepartmentTitles = await getDepartmentTitles(departmentCode);
  }

  const bulletinTitle = currentDepartmentTitles.get(course.catalogCode);

  if (!bulletinTitle) {
    console.warn(`?? ${course.catalogCode} not found in bulletin.`);
    continue;
  }

  if (course.title.toLowerCase() !== bulletinTitle.toLowerCase()) {
    console.log(
      `!! ${course.catalogCode}\n  Database: ${course.title}\n  Bulletin: ${bulletinTitle}`,
    );
  }
}
