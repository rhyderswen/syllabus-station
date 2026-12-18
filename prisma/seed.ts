import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const connectionString = `${process.env.DATABASE_URL}`;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
async function main() {
  const hsc = await prisma.user.upsert({
    where: { id: "hsc" },
    update: {},
    create: {
      id: "hsc",
      isAdmin: true,
      isBanned: false,
    },
  });

  const hsc2 = await prisma.user.upsert({
    where: { id: "hsc2" },
    update: {},
    create: {
      id: "hsc2",
      isAdmin: false,
      isBanned: false,
    },
  });

  const introJava = await prisma.course.upsert({
    where: { id: "f0bd28a7-ffb9-4015-a62f-9523b723e1f5" },
    update: {},
    create: {
      id: "f0bd28a7-ffb9-4015-a62f-9523b723e1f5",
      title: "Programming in Java",
      catalogCode: "CSDS 132",
      aliases: {
        create: [{ catalogCode: "ECSE 132" }],
      },
    },
  });

  const calc1 = await prisma.course.upsert({
    where: { id: "fa4db26a-be1b-4738-93f0-79b119ae2f33" },
    update: {},
    create: {
      id: "fa4db26a-be1b-4738-93f0-79b119ae2f33",
      title: "Calculus for Science and Engineering I",
      catalogCode: "MATH 121",
    },
  });

  const seniorProject = await prisma.course.upsert({
    where: { id: "4c255eb2-f434-47f5-a59c-16e45c098a56" },
    update: {},
    create: {
      id: "4c255eb2-f434-47f5-a59c-16e45c098a56",
      title: "Senior Project in Computer Science",
      catalogCode: "CSDS 395",
    },
  });

  const haroldFallSyllabus = await prisma.syllabi.upsert({
    where: { id: "945cebfd-bd70-4268-8398-f0a227351de7" },
    update: {},
    create: {
      id: "945cebfd-bd70-4268-8398-f0a227351de7",
      professor: "Harold Connamacher",
      semester: "Fall 2025",
      course: {
        connect: {
          id: "f0bd28a7-ffb9-4015-a62f-9523b723e1f5",
        },
      },
      fileID: "945cebfd-bd70-4268-8398-f0a227351de7",
      uploadDate: new Date(Date.now()),
      filename: "CSDS132-F25-syllabus.pdf",
      user: {
        connect: {
          id: "hsc",
        },
      },
    },
  });

  const ozgunerSpringSyllabus = await prisma.syllabi.upsert({
    where: { id: "3057b6bd-8fe8-4939-a429-846caf6cbb22" },
    update: {},
    create: {
      id: "3057b6bd-8fe8-4939-a429-846caf6cbb22",
      professor: "Orhan Ozguner",
      semester: "Spring 2026",
      course: {
        connect: {
          id: "f0bd28a7-ffb9-4015-a62f-9523b723e1f5",
        },
      },
      fileID: "3057b6bd-8fe8-4939-a429-846caf6cbb22",
      uploadDate: new Date(Date.now()),
      filename: "CSDS132-S26-syllabus.pdf",
      user: {
        connect: {
          id: "hsc",
        },
      },
    },
  });

  const kruppSemester2 = await prisma.syllabi.upsert({
    where: { id: "96e89a81-a4ba-460f-8c2e-64962752db80" },
    update: {},
    create: {
      id: "96e89a81-a4ba-460f-8c2e-64962752db80",
      professor: "Brian Krupp",
      semester: "Spring 2026",
      course: {
        connect: {
          id: "f0bd28a7-ffb9-4015-a62f-9523b723e1f5",
        },
      },
      fileID: "3057b6bd-8fe8-4939-a429-846caf6cbb22",
      uploadDate: new Date(Date.now()),
      filename: "bkrupp-compsec-syllabus-s26.pdf",
      user: {
        connect: {
          id: "hsc",
        },
      },
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
    await pool.end();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    await pool.end();
    process.exit(1);
  });
