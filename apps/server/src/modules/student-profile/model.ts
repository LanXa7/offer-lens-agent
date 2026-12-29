import { type } from "arktype";
import type { UnwrapSchema } from "elysia";

const optionalText = "string | null";

export const StudentProfileModel = {
  updateProfile: type({
    undergraduateSchool: optionalText,
    undergraduateSchoolRank: optionalText,
    undergraduateMajor: optionalText,
    undergraduateGpa: optionalText,
    graduateSchool: optionalText,
    graduateMajor: optionalText,
    graduateGpa: optionalText,
    toeflTotal: optionalText,
    greTotal: optionalText,
    targetDegree: optionalText,
    targetMajor: optionalText,
    targetAdmissionYear: optionalText,
  }),
  createApplication: type({
    schoolName: "string > 0",
    programName: optionalText,
    degree: optionalText,
    major: optionalText,
    admissionYear: "string > 0",
    admissionSemester: optionalText,
    result: optionalText,
  }),
  updateApplication: type({
    schoolName: "string > 0",
    programName: optionalText,
    degree: optionalText,
    major: optionalText,
    admissionYear: "string > 0",
    admissionSemester: optionalText,
    result: optionalText,
  }).partial(),
};

export type StudentProfileModel = {
  [K in keyof typeof StudentProfileModel]: UnwrapSchema<(typeof StudentProfileModel)[K]>;
};
