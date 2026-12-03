import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import express, { ErrorRequestHandler } from "express";
import multer, { memoryStorage } from "multer";

import { getReqUser, reqIsAdmin, reqIsBanned } from "#/util/checkReq";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { prismaGlobal } from "~/sharedDb";
import { S3Global } from "~/sharedS3";
import { catalogCodeRegex, catalogCodeRegexWithSpace, CourseData } from "~/types";
import { formatName } from "~/textFormatting";

let router = express.Router();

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
  const courseID = decodeURIComponent(req.query.courseID as string).trim();

  if (!courseID) {
    return res.status(400).send("Missing course ID.");
  }

  try {
    let syllabi;
    let courseInfo;

    if (courseID.match(catalogCodeRegexWithSpace)) {
      console.log("Catalog code match " + courseID);
      syllabi = await prismaGlobal.syllabi.findMany({
        where: {
          course: {
            catalogCode: courseID,
          },
        },
      });

      courseInfo = await prismaGlobal.course.findFirst({
        where: {
          catalogCode: courseID,
        },
      });
    } else {
      syllabi = await prismaGlobal.syllabi.findMany({
        where: {
          courseID: courseID,
        },
      });

      courseInfo = await prismaGlobal.course.findUnique({
        where: {
          id: courseID,
        },
      });
    }

    if (!courseInfo) {
      return res.status(404).send("Course not found.");
    }

    let courseData: CourseData = {
      id: courseInfo.id,
      name: courseInfo.title,
      code: courseInfo.catalogCode,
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
  let { professor, semester, courseID, catalogCode, title } = req.body;

  if (!professor || !semester || !courseID || !catalogCode || !title) {
    return res.status(400).send("Invalid request.");
  }

  professor = professor.trim();
  professor = formatName(professor);

  semester = semester.trim().split();

  if (semester.length !== 2) {
    return res.status(400).send("Invalid semester.");
  }

  if (!["Fall", "Summer", "Spring"].includes(semester[0])) {
    return res.status(400).send("Invalid semester season.");
  }

  if (semester[1].length !== 4 && Number.isInteger(Number(semester[1]))) {
    return res.status(400).send("Invalid semester year.");
  }

  courseID = courseID.trim();
  catalogCode = catalogCode.trim();

  if (!catalogCodeRegex.test(catalogCode)) {
    return res.status(400).send("Invalid catalog code.");
  }

  title = title.trim();
  title = formatName(title);

  let course = await prismaGlobal.course.findUnique({
    where: {
      id: courseID,
    },
  });

  if (!course) {
    courseID = randomUUID();

    await prismaGlobal.course.create({
      data: {
        id: courseID,
        catalogCode: catalogCode,
        title: title,
      },
    });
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
