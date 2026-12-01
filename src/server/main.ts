import cookieParser from "cookie-parser";
import "dotenv/config";
import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import https from "node:https";
import ViteExpress from "vite-express";

import authRouter from "#/routes/auth.js";
import userRouter from "#/routes/ban.js";
import courseRouter from "#/routes/course.js";
import syllabusRouter from "#/routes/syllabus.js";
import { reqIsAdmin } from "#/util/checkReq.js";
import { addCourseMeta, sitemap } from "#/util/seo.js";

import * as fs from "node:fs";
import http from "node:http";
import path from "node:path";

const app = express();
const PORT = process.env.PORT || 3000;
const ONE_DAY = 24 * 60 * 60 * 1000;
const FIFTEEN_MINUTES = 15 * 60 * 1000;

app.use(cookieParser());

app.use((req, res, next) => {
  const token = req.cookies.token;
  if (token) {
    try {
      const user = jwt.verify(token, process.env.JWT_SECRET!) as any;
      req.user = user;
    } catch (err) {
      // Access token might be expired, clear it so frontend knows it needs refresh
      res.clearCookie("token");
      console.log("JWT token expired or invalid");
    }
  }
  next();
});

const keyGenerator = (req: any, res: any) => {
  if (req.user) return req.user.netId;
  return ipKeyGenerator(req.ip);
};

const generalAppLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  max: 10000,
  keyGenerator,
  message: "Too many requests from this IP/user, please try again later.",
  skip: reqIsAdmin,
});

const generalApiLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  max: 300,
  keyGenerator,
  message: "Too many requests from this IP/user, please try again later.",
  skip: reqIsAdmin,
});

const getSyllabiLimiter = rateLimit({
  windowMs: ONE_DAY,
  max: 500,
  keyGenerator,
  message: "Too many requests from this IP/user, please try again later.",
  skip: reqIsAdmin,
});

const uploadLimiter = rateLimit({
  windowMs: ONE_DAY,
  max: 25,
  keyGenerator,
  message: "Too many requests from this IP/user, please try again later.",
  skip: reqIsAdmin,
});

app.use(generalAppLimiter);

app.use("/login", generalApiLimiter);
app.use("/logout", generalApiLimiter);
app.use("/", authRouter);

app.use("/syllabus/list", getSyllabiLimiter);
app.use("/syllabus/upload", uploadLimiter);
app.use("/syllabus", syllabusRouter);

app.use("/course", generalApiLimiter);
app.use("/course", courseRouter);

app.use("/user", generalApiLimiter);
app.use("/user", userRouter);

app.get("/hello", (_, res) => {
  res.send("Hello Vite + React + TypeScript!");
});

app.get("/sitemap.xml", sitemap);

const isProduction = process.env.NODE_ENV === "production";

let server: http.Server;
if (isProduction) {
  // Apache terminates TLS and proxies to this port
  server = http.createServer(app);
  server.listen(Number(PORT), "127.0.0.1", () => {
    console.log(`Server running at http://127.0.0.1:${PORT}`);
  });
} else {
  server = https.createServer(
    {
      key: fs.readFileSync(path.resolve("./certs/localhost-key.pem")),
      cert: fs.readFileSync(path.resolve("./certs/localhost.pem")),
    },
    app,
  );
  server.listen(PORT, () => {
    console.log(`Server running at https://localhost:${PORT}`);
  });
}

ViteExpress.config({ transformer: addCourseMeta });
await ViteExpress.bind(app, server);
