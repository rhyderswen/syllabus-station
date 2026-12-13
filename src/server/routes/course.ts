import { reqIsAdmin, reqIsBanned } from "#/util/checkReq";
import express from "express";
import fuzzysort from "fuzzysort";
import multer from "multer";

import { prismaGlobal } from "~/sharedDb";
import { formatCourseCode } from "~/textFormatting";

const router = express.Router();

router.get("/search", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (await reqIsBanned(req)) return res.status(401).send("Unauthorized.");

  const courseSearch = (req.query.query as string).trim();

  if (!courseSearch) {
    return res.status(400).send("Missing Course ID.");
  }

  try {
    const courses = await prismaGlobal.course.findMany({
      include: { aliases: true },
    });

    if (!courses) {
      return res.status(404).send("No courses found.");
    }

    const entries = courses.flatMap((course) => [
      { id: course.id, catalogCode: course.catalogCode, title: course.title },
      ...course.aliases.map((alias) => ({
        id: course.id,
        catalogCode: alias.catalogCode,
        title: course.title,
      })),
    ]);

    const sortedCourses = fuzzysort
      .go(courseSearch, entries, { keys: ["catalogCode", "title"], threshold: 0, limit: 10 })
      .map((result) => result.obj);

    res.send({ courses: sortedCourses });
  } catch (error) {
    console.error(error);
    res.status(500).send("Server Error.");
  }
});

router.get("/listInstructors", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (await reqIsBanned(req)) return res.status(401).send("Unauthorized.");

  const courseID = req.query.courseID as string;

  if (!courseID) {
    return res.status(400).send("Missing Course ID.");
  }

  try {
    const course = await prismaGlobal.course.findUnique({
      where: { id: courseID },
      select: {
        syllabi: {
          distinct: ["professor"],
          select: { professor: true },
        },
      },
    });

    if (!course) {
      return res.status(400).send("Course not found.");
    }

    res.send({ instructors: course.syllabi });
  } catch (error) {
    console.error(error);
    res.status(500).send("Server Error.");
  }
});

router.post("/addAliases", multer().none(), async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  let { courseID, aliases = [] } = req.body ?? {};
  if (!courseID || !Array.isArray(aliases) || aliases.length === 0) {
    return res.status(400).send("Invalid request.");
  }
  if (aliases.length === 1 && aliases[0] === "") {
    return res.status(400).send("Invalid request.");
  }

  let formattedAliases: string[] = [
    ...new Set(aliases.map((a: string) => formatCourseCode(a.trim()))),
  ];

  try {
    const course = await prismaGlobal.course.findUnique({ where: { id: courseID } });
    if (!course) return res.status(404).send("Course not found.");

    const aliasesTaken = await prismaGlobal.course.findFirst({
      where: {
        OR: [
          { catalogCode: { in: formattedAliases } },
          { aliases: { some: { catalogCode: { in: formattedAliases } } } },
        ],
      },
    });

    if (aliasesTaken) return res.status(409).send("An alias is already used by another course.");

    const aliasData = aliases.map((alias: string) => ({
      catalogCode: formatCourseCode(alias),
      courseID: courseID,
    }));

    await prismaGlobal.courseAlias.createMany({
      data: aliasData,
    });

    res.send("Success!");
  } catch (error) {
    console.error(error);
    return res.status(500).send("Server Error.");
  }
});

export default router;
