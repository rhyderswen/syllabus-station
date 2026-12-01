import escapeHTML from "escape-html";
import type express from "express";
import { prismaGlobal } from "~/sharedDb";
import { formatCourseCodeForURL, parseCourseCodeFromURL } from "~/textFormatting";

const siteURL = process.env.APP_URL || "https://localhost:3000";

// replace a <meta> property with some new value
function setMeta(html: string, property: string, value: string) {
  const pattern = new RegExp(String.raw`(<meta\s+property="${property}"\s+content=")[^"]*(")`);
  return html.replace(pattern, `$1${value}$2`);
}

export async function addCourseMeta(html: string, req: express.Request) {
  const match = new RegExp(/^\/course\/([^/]+)\/?$/).exec(req.path);
  if (!match) return html;

  try {
    const code = parseCourseCodeFromURL(decodeURIComponent(match[1]));
    const course = await prismaGlobal.course.findFirst({ where: { catalogCode: code } });

    if (!course) {
      return html.replace("</head>", () => `<meta name="robots" content="noindex" /></head>`);
    }

    const title = escapeHTML(`${course.catalogCode}: ${course.title} | Syllabus Station`);
    const description = escapeHTML(`CWRU Syllabi for ${course.catalogCode}: ${course.title}`);
    const url = `${siteURL}/course/${encodeURIComponent(formatCourseCodeForURL(course.catalogCode))}`;

    html = html.replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`);
    html = setMeta(html, "og:title", title);
    html = setMeta(html, "og:description", description);
    html = setMeta(html, "og:url", url);

    return html.replace(
      "</head>",
      () => `<meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" /></head>`,
    );
  } catch (error) {
    console.error(error);
    return html;
  }
}

export async function sitemap(_req: express.Request, res: express.Response) {
  try {
    const courses = await prismaGlobal.course.findMany({ select: { catalogCode: true } });
    const paths = new Set(
      courses.map((c) => `/course/${encodeURIComponent(formatCourseCodeForURL(c.catalogCode))}`),
    );
    const urls = ["/", ...paths].map((p) => `<url><loc>${escapeHTML(siteURL + p)}</loc></url>`);

    res
      .type("application/xml")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`,
      );
  } catch (error) {
    console.error(error);
    res.status(500).send("Server error.");
  }
}
