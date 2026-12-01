export function formatCourseCode(courseCode: string): string {
  const match = courseCode.match(/^([A-Za-z]{4})\s?(\d{1,4}[A-Za-z]?)$/);

  if (!match) {
    return courseCode;
  }

  return `${match[1].toUpperCase()} ${match[2]}`;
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
  "nor",
  "of",
  "on",
  "or",
  "per",
  "the",
  "to",
  "via",
  "vs",
  "with",
]);
const ROMAN_NUMERAL = /^(i{1,3}|iv)$/;

export function formatName(title: string): string {
  const text = title.trim().replace(/\s+/g, " ").toLocaleLowerCase();

  return text.replace(/\p{L}+(?:['’]\p{L}+)*/gu, (word: string, offset: number) => {
    if (ROMAN_NUMERAL.test(word)) return word.toLocaleUpperCase();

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
  return courseCode.replace(/_/g, " ");
}
