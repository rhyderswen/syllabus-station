import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import express, { ErrorRequestHandler } from "express";
import multer, { memoryStorage } from "multer";

import { getReqUser, reqIsAdmin, reqIsBanned } from "#/util/checkReq";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { prismaGlobal } from "~/sharedDb";
import { S3Global } from "~/sharedS3";
import { formatCourseCode, formatName } from "~/textFormatting";
import { catalogCodeRegex, catalogCodeRegexWithSpace, CourseData } from "~/types";

const router = express.Router();

const upload = multer({
  storage: memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      return cb(new Error("Invalid file type."));
    }
    cb(null, true);
  },
});

router.get("/list", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");

  const user = await getReqUser(req);
  if (user?.isBanned) return res.status(401).send("Unauthorized.");
  const isAdmin = user?.isAdmin;
  const catalogCode = decodeURIComponent(req.query.catalogCode as string).trim();

  if (!catalogCode) {
    return res.status(400).send("Missing catalog code.");
  }

  if (!new RegExp(catalogCodeRegexWithSpace).exec(catalogCode)) {
    return res.status(400).send("Invalid catalog code.");
  }

  try {
    const courseInfo = await prismaGlobal.course.findFirst({
      where: { OR: [{ catalogCode }, { aliases: { some: { catalogCode } } }] },
      include: { syllabi: true, aliases: true },
    });

    if (!courseInfo) {
      return res.status(404).send("Course not found.");
    }

    const syllabi = courseInfo.syllabi;

    let courseData: CourseData = {
      id: courseInfo.id,
      name: courseInfo.title,
      code: catalogCode,
      aliases: courseInfo.aliases.map((alias) => alias.catalogCode).concat(courseInfo.catalogCode),
      semesters: [],
    };

    let groupedBySemester = syllabi.reduce(
      (acc, syllabus) => {
        const semester = syllabus.semester;
        if (!acc[semester]) {
          acc[semester] = [];
        }
        acc[semester].push(syllabus);
        return acc;
      },
      {} as { [semester: string]: any[] },
    );

    for (const [semester, syllabi] of Object.entries(groupedBySemester)) {
      for (const syllabus of syllabi) {
        const command = new GetObjectCommand({
          Bucket: "syllabus-station",
          Key: `${syllabus.fileID}.pdf`,
        });

        const presigned = await getSignedUrl(S3Global, command, { expiresIn: 3600 });

        let semesterIndex = courseData.semesters.findIndex((s) => s.semester === semester);
        if (semesterIndex == -1) {
          courseData.semesters.push({
            semester: semester,
            syllabi: [
              {
                id: syllabus.id,
                filename: `${syllabus.filename}`,
                pdfLink: presigned,
                professor: syllabus.professor,
                uploadDate: syllabus.uploadDate,
                uploader: isAdmin ? syllabus.uploader : "",
              },
            ],
          });
        } else {
          courseData.semesters[semesterIndex].syllabi.push({
            id: syllabus.id,
            filename: `${syllabus.filename}`,
            pdfLink: presigned,
            professor: syllabus.professor,
            uploadDate: syllabus.uploadDate,
            uploader: isAdmin ? syllabus.uploader : "",
          });
        }
      }
    }

    courseData.semesters.sort((a, b) => {
      const semesterWeight: Record<string, number> = {
        Spring: 1,
        Summer: 2,
        Fall: 3,
      };
      const [seasonA, yearA] = a.semester.split(" ");
      const [seasonB, yearB] = b.semester.split(" ");

      return Number(yearB) - Number(yearA) || semesterWeight[seasonB] - semesterWeight[seasonA];
    });

    courseData.semesters.forEach((semester) => {
      semester.syllabi.sort((a, b) => {
        return new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime();
      });
    });

    if (!syllabi) {
      return res.status(404).send("Syllabus not found.");
    } else {
      res.send(courseData);
    }
  } catch (error) {
    console.error(error);
    res.status(500).send("Server error.");
  }
});

const handleUploadErrors: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).send("The file must be 10 MB or smaller.");
    }
    return res.status(400).send("Invalid file upload.");
  }

  next(err);
};

router.post("/upload", upload.single("file"), async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (await reqIsBanned(req)) return res.status(401).send("Unauthorized.");
  if (!req.file) return res.status(400).send("Invalid request.");

  // @ts-ignore
  let { professor, semester, courseID, catalogCode, title, aliases = [] } = req.body ?? {};

  if (!professor || !semester || !courseID || !catalogCode || !title) {
    return res.status(400).send("Invalid request.");
  }

  professor = formatName(professor);
  title = formatName(title);

  semester = semester.trim();
  const semesterSplit = semester.split(" ");
  if (semesterSplit.length !== 2) {
    return res.status(400).send("Invalid semester.");
  }
  if (!["Spring", "Summer", "Fall"].includes(semesterSplit[0])) {
    return res.status(400).send("Invalid semester.");
  }
  if (semesterSplit[1].length !== 4 || !Number.isInteger(Number(semesterSplit[1]))) {
    return res.status(400).send("Invalid semester.");
  }

  if (!catalogCodeRegex.test(catalogCode)) {
    return res.status(400).send("Invalid catalog code.");
  }

  console.log(aliases);

  if (!Array.isArray(aliases)) {
    return res.status(400).send("Invalid aliases.");
  }
  let formattedAliases: string[] = [];
  const aliasesProvided = !(aliases.length === 0 || (aliases.length === 1 && aliases[0] === ""));
  if (aliasesProvided) {
    formattedAliases = [...new Set(aliases.map((a: string) => formatCourseCode(a.trim())))];
    // If aliases were provided
    if (formattedAliases.includes(formatCourseCode(catalogCode))) {
      return res.status(400).send("Aliases cannot include the main catalog code.");
    }
    if (formattedAliases.length > 10) {
      return res.status(400).send("Too many aliases provided.");
    }
  }

  let course = await prismaGlobal.course.findUnique({
    where: {
      id: courseID,
    },
  });

  if (!course) {
    const courses = await prismaGlobal.course.findMany({
      where: { OR: [{ catalogCode }, { aliases: { some: { catalogCode } } }] },
    });

    if (courses.length > 0) {
      return res
        .status(409)
        .send("A course with this catalog code already exists. Please use its ID instead.");
    }

    if (aliasesProvided) {
      const aliasesTaken = await prismaGlobal.course.findFirst({
        where: {
          OR: [
            { catalogCode: { in: formattedAliases } },
            { aliases: { some: { catalogCode: { in: formattedAliases } } } },
          ],
        },
      });

      if (aliasesTaken) return res.status(409).send("An alias is already used by another course.");
    }

    courseID = randomUUID();

    await prismaGlobal.course.create({
      data: {
        id: courseID,
        catalogCode: formatCourseCode(catalogCode),
        title: title,
      },
    });

    if (aliasesProvided) {
      const aliasData = formattedAliases.map((alias: string) => ({
        catalogCode: alias,
        courseID: courseID,
      }));

      await prismaGlobal.courseAlias.createMany({
        data: aliasData,
      });
    }
  }

  let fileID = randomUUID();

  let command = new PutObjectCommand({
    Bucket: "syllabus-station",
    Key: `${fileID}.pdf`,
    Body: req.file.buffer,
  });

  try {
    await S3Global.send(command);

    const created = await prismaGlobal.syllabi.create({
      data: {
        professor: professor,
        semester: semester,
        fileID: fileID,
        uploadDate: new Date(Date.now()),
        course: {
          connect: {
            id: courseID,
          },
        },
        filename: req.file.originalname,
        user: {
          connect: {
            id: (req.user as any).netId,
          },
        },
      },
    });

    res.status(200).send({ id: created.id });
  } catch (error) {
    if (!course) {
      await prismaGlobal.course.delete({
        where: {
          id: courseID,
        },
      });
    }

    console.error(error);
    res.status(500).send("Server error.");
  }
});

router.delete("/delete", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  const fileId = req.query.fileId as string;
  if (!fileId) return res.status(400).send("Invalid request.");

  const request = new DeleteObjectCommand({
    Bucket: "syllabus-station",
    Key: `${fileId}.pdf`,
  });

  try {
    await prismaGlobal.syllabi.delete({
      where: {
        id: fileId,
      },
    });
    await S3Global.send(request);
    res.status(204).send("File deleted.");
  } catch (error) {
    console.error(error);
    res.status(500).send("Server error.");
  }
});

router.use(handleUploadErrors);
export default router;
