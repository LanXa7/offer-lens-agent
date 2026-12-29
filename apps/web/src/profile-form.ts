export const profileFields = [
  ["undergraduateSchool", "本科院校"],
  ["undergraduateSchoolRank", "本科院校层次"],
  ["undergraduateMajor", "本科专业"],
  ["undergraduateGpa", "本科 GPA / 成绩排名"],
  ["graduateSchool", "研究生院校"],
  ["graduateMajor", "研究生专业"],
  ["graduateGpa", "研究生 GPA / 成绩排名"],
  ["toeflTotal", "托福总分"],
  ["greTotal", "GRE 总分"],
  ["targetDegree", "计划申请学位"],
  ["targetMajor", "计划申请专业"],
  ["targetAdmissionYear", "计划入学年份"],
] as const;

export type ProfileField = (typeof profileFields)[number][0];
export type ProfileForm = Record<ProfileField, string>;
export type ProfileUpdate = Record<ProfileField, string | null>;

export function emptyProfileForm(): ProfileForm {
  return Object.fromEntries(profileFields.map(([field]) => [field, ""])) as ProfileForm;
}

export function toProfileUpdate(form: ProfileForm): ProfileUpdate {
  return Object.fromEntries(
    profileFields.map(([field]) => [field, form[field].trim() || null]),
  ) as ProfileUpdate;
}
