import { model, prop } from "@ts-grm/core";
import { nextId } from "../shared/id";
import { Account } from "./account";

export const ApplicantProfile = model(
  "ApplicantProfile",
  "id",
  class {
    /**
     * 学生资料的全局唯一 Snowflake 标识。
     */
    id = prop.i64().asString();

    /**
     * 资料所属的登录账号。
     */
    account = prop.m2o(Account).joinColumns({ cascade: "DELETE" });

    /**
     * 本科院校名称，未知时为空。
     */
    undergraduateSchool = prop.text().nullable();

    /**
     * 本科院校层次或排名描述，未知时为空。
     */
    undergraduateSchoolRank = prop.text().nullable();

    /**
     * 本科专业，未知时为空。
     */
    undergraduateMajor = prop.text().nullable();

    /**
     * 本科 GPA 或成绩排名原始描述，未知时为空。
     */
    undergraduateGpa = prop.text().nullable();

    /**
     * 研究生院校名称，不适用或未知时为空。
     */
    graduateSchool = prop.text().nullable();

    /**
     * 研究生专业，不适用或未知时为空。
     */
    graduateMajor = prop.text().nullable();

    /**
     * 研究生 GPA 或成绩排名原始描述，不适用或未知时为空。
     */
    graduateGpa = prop.text().nullable();

    /**
     * 托福总分，未知或不适用时为空。
     */
    toeflTotal = prop.text().nullable();

    /**
     * GRE 总分，未知或不适用时为空。
     */
    greTotal = prop.text().nullable();

    /**
     * 计划申请的美国学位类型，未知时为空。
     */
    targetDegree = prop.text().nullable();

    /**
     * 计划申请的专业方向，未知时为空。
     */
    targetMajor = prop.text().nullable();

    /**
     * 计划入学年份，未知时为空。
     */
    targetAdmissionYear = prop.text().nullable();
  },
  (profile) => {
    profile.id(nextId);
    profile.unique("account");
  },
);
