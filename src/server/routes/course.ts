import { reqIsAdmin, reqIsBanned } from "#/util/checkReq";
import { catalogCodeExists, catalogCodeExistsMultiple } from "#/util/dupes";
import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { Prisma } from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";
import express from "express";
import fuzzysort from "fuzzysort";
import multer from "multer";

import { prismaGlobal } from "~/sharedDb";
import { S3Global } from "~/sharedS3";
import { formatCourseCode, formatName } from "~/textFormatting";
import { catalogCodeRegex } from "~/types";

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
      return res.status(404).send("Course not found.");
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

    if (await catalogCodeExistsMultiple(formattedAliases)) {
      return res.status(409).send("An alias is already used by another course.");
    }

    const aliasData = aliases.map((alias: string) => ({
      catalogCode: formatCourseCode(alias),
      courseID: courseID,
    }));

    await prismaGlobal.courseAlias.createMany({
      data: aliasData,
    });

    res.sendStatus(204);
  } catch (error) {
    console.error(error);
    return res.status(500).send("Server Error.");
  }
});

router.patch("/changeName", multer().none(), async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  let { courseID, catalogCode, title, aliasToChange } = req.body ?? {};
  if (!courseID || !catalogCode || !title || !aliasToChange) {
    return res.status(400).send("Invalid request.");
  }
  if (!catalogCodeRegex.test(catalogCode)) {
    return res.status(400).send("Invalid catalog code.");
  }
  if (!catalogCodeRegex.test(aliasToChange)) {
    return res.status(400).send("Invalid alias to change.");
  }

  catalogCode = formatCourseCode(catalogCode);
  aliasToChange = formatCourseCode(aliasToChange);

  try {
    const course = await prismaGlobal.course.findUnique({
      where: { id: courseID },
      include: { aliases: true },
    });
    if (!course) return res.status(404).send("Course not found.");

    // if changing catalog code
    if (
      course.catalogCode !== catalogCode &&
      !course.aliases.some((a) => a.catalogCode === catalogCode)
    ) {
      if (await catalogCodeExists(catalogCode)) {
        return res.status(409).send("A course with this catalog code already exists.");
      }

      if (aliasToChange === course.catalogCode) {
        await prismaGlobal.course.update({
          where: { id: courseID },
          data: {
            catalogCode: catalogCode,
          },
        });
      } else {
        const alias = await prismaGlobal.courseAlias.findUnique({
          where: { catalogCode: aliasToChange },
        });
        if (!alias) return res.status(404).send("Alias not found.");

        await prismaGlobal.courseAlias.update({
          where: { catalogCode: aliasToChange },
          data: {
            catalogCode: catalogCode,
          },
        });
      }
    }

    await prismaGlobal.course.update({
      where: { id: courseID },
      data: {
        title: formatName(title),
      },
    });

    res.sendStatus(204);
  } catch (error) {
    console.error(error);
    return res.status(500).send("Server Error.");
  }
});

router.delete("/delete", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  const courseID = req.query.courseID as string;
  if (!courseID) {
    return res.status(400).send("Missing Course ID.");
  }

  try {
    const syllabi = await prismaGlobal.syllabi.findMany({
      where: { courseID },
      select: { fileID: true },
    });

    await prismaGlobal.course.delete({
      where: { id: courseID },
    });

    if (syllabi.length > 0) {
      try {
        await S3Global.send(
          new DeleteObjectsCommand({
            Bucket: "syllabus-station",
            Delete: { Objects: syllabi.map((s) => ({ Key: `${s.fileID}.pdf` })) },
          }),
        );
      } catch (s3Error) {
        console.error("Course deleted, but R2 deletions failed:", s3Error);
      }
    }

    res.sendStatus(204);
  } catch (error) {
    if (error instanceof PrismaClientKnownRequestError && error.code === "P2025") {
      return res.status(404).send("Course not found.");
    } else {
      console.error(error);
      return res.status(500).send("Server Error.");
    }
  }
});

router.delete("/deleteAlias", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  const catalogCode = req.query.catalogCode as string;
  if (!catalogCode) {
    return res.status(400).send("Missing catalog code.");
  }
  if (!catalogCodeRegex.test(catalogCode)) {
    return res.status(400).send("Invalid catalog code.");
  }

  try {
    const mainAlias = await prismaGlobal.course.findFirst({
      where: { catalogCode },
      include: { aliases: true },
    });

    if (mainAlias) {
      if (mainAlias.aliases.length == 0) {
        return res
          .status(422)
          .send(
            "There are no aliases to replace this course with. Please add an alias before deleting the main catalog code or delete the course entirely.",
          );
      }

      const newCode = mainAlias.aliases[0].catalogCode;
      await prismaGlobal.$transaction(
        async (tx) => {
          await tx.courseAlias.delete({ where: { catalogCode: newCode } });
          await tx.course.update({
            where: { id: mainAlias.id },
            data: { catalogCode: newCode },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } else {
      await prismaGlobal.courseAlias.delete({
        where: { catalogCode },
      });
    }

    res.sendStatus(204);
  } catch (error) {
    if (error instanceof PrismaClientKnownRequestError && error.code === "P2025") {
      return res.status(404).send("Catalog code not found.");
    } else {
      console.error(error);
      return res.status(500).send("Server Error.");
    }
  }
});

export default router;
