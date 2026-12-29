import { model, prop } from "@ts-grm/core";

export const HistoricalApplicationRecord = model(
  "HistoricalApplicationRecord",
  "id",
  class {
    /**
     * 来源历史申请记录标识。
     */
    id = prop.i64().asString();
    /**
     * 来源结果标签。
     */
    applicationResult = prop.text().nullable();
    /**
     * 来源入学年份。
     */
    admissionYear = prop.text().nullable();
    /**
     * 来源入学学期。
     */
    admissionSemester = prop.text().nullable();
    /**
     * 来源学位标签。
     */
    degree = prop.text().nullable();
    /**
     * 来源专业标签。
     */
    major = prop.text().nullable();
    /**
     * 来源目标学校原始名称。
     */
    schoolName = prop.text().nullable();
    /**
     * 来源本科院校档位。
     */
    undergraduateSchoolRank = prop.text().nullable();
    /**
     * 来源本科院校名称。
     */
    undergraduateSchoolName = prop.text().nullable();
    /**
     * 来源本科专业。
     */
    undergraduateMajor = prop.text().nullable();
    /**
     * 来源本科成绩描述。
     */
    undergraduateGpaRank = prop.text().nullable();
    /**
     * 来源研究生院校名称。
     */
    graduateSchoolName = prop.text().nullable();
    /**
     * 来源研究生专业。
     */
    graduateMajor = prop.text().nullable();
    /**
     * 来源研究生成绩描述。
     */
    graduateGpaRank = prop.text().nullable();
    /**
     * 来源研究生院校档位。
     */
    graduateSchoolRank = prop.text().nullable();
    /**
     * 来源项目名称。
     */
    specificProgramName = prop.text().nullable();
    /**
     * 来源 TOEFL 分项及总分。
     */
    tIndividualTotal = prop.text().nullable();
    /**
     * 来源 GRE 分项及总分。
     */
    gIndividualTotal = prop.text().nullable();
    /**
     * 本地分析用背景自由文本，OfferCard 不查询此字段。
     */
    additionalBackgroundInfo = prop.text().nullable();
  },
);
