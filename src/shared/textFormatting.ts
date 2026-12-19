import { catalogCodeRegex, catalogCodeWithTitleRegex } from "./types";

export function formatCourseCode(courseCode: string): string {
  courseCode = courseCode.replace(/\s+/g, " ").trim();
  const match = new RegExp(/^([A-Za-z]{4})\s?(\d{1,4}[A-Za-z]?)$/).exec(courseCode);

  if (!match) {
    return courseCode;
  }

  return `${match[1].toUpperCase()} ${match[2].toUpperCase()}`;
}

const LOWERCASE_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "its",
  "nor",
  "of",
  "on",
  "or",
  "per",
  "the",
  "through",
  "to",
  "via",
  "vs",
  "with",
]);
const UPPERCASE_WORDS = new Set([
  "i",
  "ii",
  "iii",
  "iv",
  "ba",
  "bs",
  "ma",
  "ms",
  "mba",
  "ai",
  "ml",
  "cwru",
]);

export function formatName(title: string): string {
  const text = title.trim().replace(/\s+/g, " ").toLocaleLowerCase();

  return text.replace(/\p{L}+(?:['’]\p{L}+)*/gu, (word: string, offset: number) => {
    if (UPPERCASE_WORDS.has(word)) return word.toLocaleUpperCase();

    const before = text.slice(0, offset).trimEnd();
    const startsPhrase = before === "" || /[:.?!(—–]$/.test(before);
    const isLast = offset + word.length === text.length;

    if (LOWERCASE_WORDS.has(word) && !startsPhrase && !isLast) return word;

    return word.charAt(0).toLocaleUpperCase() + word.slice(1);
  });
}

export function formatCourseCodeForURL(courseCode: string): string {
  return courseCode.trim().replace(/\s+/g, "_");
}

export function parseCourseCodeFromURL(courseCode: string): string {
  return courseCode.replaceAll("_", " ");
}

export function parseCourseTitle(value: string) {
  const match = catalogCodeWithTitleRegex.exec(value.trim());

  if (!match || !catalogCodeRegex.test(match[1])) {
    return null;
  }

  return {
    catalogCode: formatCourseCode(match[1]),
    title: match[2].trim(),
  };
}
