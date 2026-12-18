export interface CourseData {
  id: string;
  name: string;
  code: string;
  aliases: string[];
  semesters: SemesterData[];
}

export interface SemesterData {
  semester: string;
  syllabi: SyllabusData[];
}

export interface SyllabusData {
  id: string;
  filename: string;
  pdfLink: string;
  professor: string;
  uploadDate: string;
  uploader: string;
}

// Information returned by search endpoint
export interface Course {
  id: string;
  title: string;
  catalogCode: string;
}

const coursedepartmentPattern = /[A-Za-z]{4}/.source;
const courseNumberPattern = /\d{1,4}[A-Za-z]?/.source;

export const catalogCodeRegex = new RegExp(
  String.raw`${coursedepartmentPattern}\s?${courseNumberPattern}`,
);
export const catalogCodeRegexWithSpace = new RegExp(
  String.raw`${coursedepartmentPattern}\s${courseNumberPattern}`,
);
export const catalogCodeWithTitleRegex = new RegExp(
  String.raw`^(${catalogCodeRegex.source})\s*:?\s+(.+)$`,
);
