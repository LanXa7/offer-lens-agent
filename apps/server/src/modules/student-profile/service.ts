import { dsl, dto } from "@ts-grm/core"
import { sql } from "../../db"
import { Application } from "../../model/application"
import { ApplicantProfile } from "../../model/applicant-profile"
import { nextId } from "../../shared/id"
import type { StudentProfileModel } from "./model"

const profileView = dto.view(ApplicantProfile, (profile) => [profile.$allScalars])

const applicationView = dto.view(Application, (application) => [application.$allScalars])

type ProfileInput = StudentProfileModel["updateProfile"]
type ApplicationInput = StudentProfileModel["createApplication"]
type ApplicationPatch = StudentProfileModel["updateApplication"]

export class StudentProfileBusinessService {
  private static async ensureProfile(accountId: string): Promise<string> {
    const query = sql.createQuery(ApplicantProfile, (q, item) => {
      q.where(item.accountId.eq(accountId))
      return q.select(item.id)
    })
    const existing = await query.fetchOptional()
    if (existing) return existing

    const id = nextId()
    try {
      await sql.execute(() =>
        sql.createInsert(ApplicantProfile, "id", "accountId").row(id, accountId).execute(),
      )
      return id
    } catch (error) {
      // 首次登录时，资料和申请列表可能同时初始化同一份资料。
      if (error instanceof Error && "code" in error && error.code === "23505") {
        const created = await query.fetchOptional()
        if (created) return created
      }
      throw error
    }
  }

  static async getProfile(accountId: string) {
    const profileId = await this.ensureProfile(accountId)
    const row = await sql
      .createQuery(ApplicantProfile, (q, profile) => {
        q.where(profile.id.eq(profileId))
        return q.select(profile.fetch(profileView))
      })
      .fetchRequired()
    return { accountId, ...row }
  }

  static async updateProfile(accountId: string, input: ProfileInput) {
    const profileId = await this.ensureProfile(accountId)
    const update = sql.createUpdate(ApplicantProfile, (u, profile) => {
      u.set("undergraduateSchool", input.undergraduateSchool)
      u.set("undergraduateSchoolRank", input.undergraduateSchoolRank)
      u.set("undergraduateMajor", input.undergraduateMajor)
      u.set("undergraduateGpa", input.undergraduateGpa)
      u.set("graduateSchool", input.graduateSchool)
      u.set("graduateMajor", input.graduateMajor)
      u.set("graduateGpa", input.graduateGpa)
      u.set("toeflTotal", input.toeflTotal)
      u.set("greTotal", input.greTotal)
      u.set("targetDegree", input.targetDegree)
      u.set("targetMajor", input.targetMajor)
      u.set("targetAdmissionYear", input.targetAdmissionYear)
      u.where(profile.id.eq(profileId))
    })
    await sql.execute(() => update.execute())
    return this.getProfile(accountId)
  }

  static async listApplications(accountId: string) {
    const profileId = await this.ensureProfile(accountId)
    return sql
      .createQuery(Application, (q, application) => {
        q.where(application.profileId.eq(profileId))
        q.orderBy(application.admissionYear.desc(), application.schoolName.asc())
        return q.select(application.fetch(applicationView))
      })
      .fetchList()
  }

  static async createApplication(accountId: string, input: ApplicationInput) {
    const profileId = await this.ensureProfile(accountId)
    const insert = sql
      .createInsert(
        Application,
        "id",
        "profileId",
        "schoolName",
        "programName",
        "degree",
        "major",
        "admissionYear",
        "admissionSemester",
        "result",
      )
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
    const inserted = await sql.execute(() => insert.execute())
    return { id: inserted.rows[0], ...input }
  }

  static async updateApplication(
    accountId: string,
    applicationId: string,
    input: ApplicationPatch,
  ) {
    const profileId = await this.ensureProfile(accountId)
    const update = sql.createUpdate(Application, (u, application) => {
      if (input.schoolName !== undefined) u.set("schoolName", input.schoolName)
      if (input.programName !== undefined) u.set("programName", input.programName)
      if (input.degree !== undefined) u.set("degree", input.degree)
      if (input.major !== undefined) u.set("major", input.major)
      if (input.admissionYear !== undefined) u.set("admissionYear", input.admissionYear)
      if (input.admissionSemester !== undefined) u.set("admissionSemester", input.admissionSemester)
      if (input.result !== undefined) u.set("result", input.result)
      u.where(application.id.eq(applicationId))
      u.where(application.profileId.eq(profileId))
    })
    if (!(await sql.execute(() => update.execute())).affectedRowCount) return null
    return sql
      .createQuery(Application, (q, application) => {
        q.where(application.id.eq(applicationId))
        q.where(application.profileId.eq(profileId))
        return q.select(application.fetch(applicationView))
      })
      .fetchOptional()
  }

  static async deleteApplication(accountId: string, applicationId: string) {
    const profileId = await this.ensureProfile(accountId)
    const deletion = sql.createDelete(Application, (application) => {
      return dsl.and(application.id.eq(applicationId), application.profileId.eq(profileId))
    })
    const result = await sql.execute(() => deletion.execute())
    return result.affectedRowCount > 0
  }
}
