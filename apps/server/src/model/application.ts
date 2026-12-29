import { model, prop } from "@ts-grm/core";
import { nextId } from "../shared/id";
import { ApplicantProfile } from "./applicant-profile";

export const Application = model(
  "Application",
  "id",
  class {
    /**
     * 学生申请的全局唯一 Snowflake 标识。
     */
    id = prop.i64().asString();

    /**
     * 申请所属的学生资料。
     */
    profile = prop.m2o(ApplicantProfile).joinColumns({ cascade: "DELETE" });

    /**
     * 申请学校名称。
     */
    schoolName = prop.text();

    /**
     * 申请的具体项目名称，未知时为空。
     */
    programName = prop.text().nullable();

    /**
     * 申请学位类型，未知时为空。
     */
    degree = prop.text().nullable();

    /**
     * 申请专业方向，未知时为空。
     */
    major = prop.text().nullable();

    /**
     * 计划入学年份。
     */
    admissionYear = prop.text();

    /**
     * 计划入学学期，未知时为空。
     */
    admissionSemester = prop.text().nullable();

    /**
     * 学生记录的申请结果，尚未出结果时为空。
     */
    result = prop.text().nullable();
  },
  (application) => application.id(nextId),
);
