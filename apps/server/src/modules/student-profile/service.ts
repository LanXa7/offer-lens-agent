import { dsl } from "@ts-grm/core";
import { Application } from "../../model/application";
import { ApplicantProfile } from "../../model/applicant-profile";
import { nextId } from "../../shared/id";
import type { StudentProfileModel } from "./model";

const profileFields = [
  "undergraduateSchool",
  "undergraduateSchoolRank",
  "undergraduateMajor",
  "undergraduateGpa",
  "graduateSchool",
  "graduateMajor",
  "graduateGpa",
  "toeflTotal",
  "greTotal",
  "targetDegree",
  "targetMajor",
  "targetAdmissionYear",
] as const;

const applicationFields = [
  "schoolName",
  "programName",
  "degree",
  "major",
  "admissionYear",
  "admissionSemester",
  "result",
] as const;

type ProfileInput = StudentProfileModel["updateProfile"];
type ApplicationInput = StudentProfileModel["createApplication"];
type ApplicationPatch = StudentProfileModel["updateApplication"];

export type StudentProfileRepository = {
  getProfile(accountId: string): Promise<Record<string, unknown>>;
  updateProfile(accountId: string, input: ProfileInput): Promise<Record<string, unknown>>;
  listApplications(accountId: string): Promise<Array<Record<string, unknown>>>;
  createApplication(accountId: string, input: ApplicationInput): Promise<Record<string, unknown>>;
  updateApplication(
    accountId: string,
    applicationId: string,
    input: ApplicationPatch,
  ): Promise<Record<string, unknown> | null>;
  deleteApplication(accountId: string, applicationId: string): Promise<boolean>;
};

async function ensureProfile(
  sql: typeof import("../../db").sql,
  accountId: string,
): Promise<string> {
  await sql
    .createInsert(ApplicantProfile, "id", "accountId")
    .row(nextId(), accountId)
    .onConflict("accountId")
    .doNothing()
    .execute();
  const profile = await sql
    .createQuery(ApplicantProfile, (q, profile) => {
      q.where(profile.accountId.eq(accountId));
      return q.select(profile.id);
    })
    .fetchRequired();
  return profile[0];
}

async function profileView(accountId: string) {
  const { sql } = await import("../../db");
  const profileId = await ensureProfile(sql, accountId);
  const row = await sql
    .createQuery(ApplicantProfile, (q, profile) => {
      q.where(profile.id.eq(profileId));
      return q.select({
        id: profile.id,
        ...Object.fromEntries(profileFields.map((field) => [field, profile[field]])),
      });
    })
    .fetchRequired();
  return { accountId, ...row };
}

async function getProfileId(accountId: string): Promise<string> {
  const { sql } = await import("../../db");
  return ensureProfile(sql, accountId);
}

export const studentProfileRepository: StudentProfileRepository = {
  getProfile: profileView,

  async updateProfile(accountId, input) {
    const { sql } = await import("../../db");
    const profileId = await ensureProfile(sql, accountId);
    await sql
      .createUpdate(ApplicantProfile, (u, profile) => {
        for (const field of profileFields) {
          u.set(field, input[field]);
        }
        u.where(profile.id.eq(profileId));
      })
      .execute();
    return profileView(accountId);
  },

  async listApplications(accountId) {
    const { sql } = await import("../../db");
    const profileId = await getProfileId(accountId);
    return sql
      .createQuery(Application, (q, application) => {
        q.where(application.profileId.eq(profileId));
        q.orderBy(application.admissionYear.desc(), application.schoolName.asc());
        return q.select({
          id: application.id,
          ...Object.fromEntries(applicationFields.map((field) => [field, application[field]])),
        });
      })
      .fetchList();
  },

  async createApplication(accountId, input) {
    const { sql } = await import("../../db");
    const profileId = await getProfileId(accountId);
    const inserted = await sql
      .createInsert(Application, "id", "profileId", ...applicationFields)
      .row(
        nextId(),
        profileId,
        input.schoolName,
        input.programName,
        input.degree,
        input.major,
        input.admissionYear,
        input.admissionSemester,
        input.result,
      )
      .returning("id")
      .execute();
    return { id: inserted.rows[0], ...input };
  },

  async updateApplication(accountId, applicationId, input) {
    const { sql } = await import("../../db");
    const profileId = await getProfileId(accountId);
    let matches = 0;
    const update = sql.createUpdate(Application, (u, application) => {
      for (const field of applicationFields) {
        if (field in input) {
          u.set(field, input[field]);
        }
      }
      u.where(application.id.eq(applicationId));
      u.where(application.profileId.eq(profileId));
    });
    matches = (await update.execute()).affectedRowCount;
    if (!matches) {
      return null;
    }
    const row = await sql
      .createQuery(Application, (q, application) => {
        q.where(application.id.eq(applicationId));
        q.where(application.profileId.eq(profileId));
        return q.select({
          id: application.id,
          ...Object.fromEntries(applicationFields.map((field) => [field, application[field]])),
        });
      })
      .fetchOptional();
    return row;
  },

  async deleteApplication(accountId, applicationId) {
    const { sql } = await import("../../db");
    const profileId = await getProfileId(accountId);
    const result = await sql
      .createDelete(Application, (application) => {
        return dsl.and(application.id.eq(applicationId), application.profileId.eq(profileId));
      })
      .execute();
    return result.affectedRowCount > 0;
  },
};
