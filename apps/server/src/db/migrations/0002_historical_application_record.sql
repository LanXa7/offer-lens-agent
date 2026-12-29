-- Historical application records are imported without applicant identity.
-- Source values are preserved as text except for the source numeric id.
create table HISTORICAL_APPLICATION_RECORD(
    ID bigint not null,
    APPLICATION_RESULT text,
    ADMISSION_YEAR text,
    ADMISSION_SEMESTER text,
    DEGREE text,
    MAJOR text,
    SCHOOL_NAME text,
    RESULT_SCHOOL_COUNTRY text,
    UNDERGRADUATE_SCHOOL_RANK text,
    UNDERGRADUATE_SCHOOL_NAME text,
    UNDERGRADUATE_MAJOR text,
    UNDERGRADUATE_GPA_RANK text,
    GRADUATE_SCHOOL_NAME text,
    GRADUATE_MAJOR text,
    GRADUATE_GPA_RANK text,
    GRADUATE_SCHOOL_RANK text,
    SPECIFIC_PROGRAM_NAME text,
    T_INDIVIDUAL_TOTAL text,
    G_INDIVIDUAL_TOTAL text,
    ADDITIONAL_BACKGROUND_INFO text
);

alter table HISTORICAL_APPLICATION_RECORD
    add constraint HISTORICAL_APPLICATION_RECORD_pk primary key(ID);

comment on table HISTORICAL_APPLICATION_RECORD is E'无申请人标识的共享历史申请结果记录。';
comment on column HISTORICAL_APPLICATION_RECORD.ID is E'来源记录标识。';
comment on column HISTORICAL_APPLICATION_RECORD.APPLICATION_RESULT is E'来源结果标签，按原值保存。';
comment on column HISTORICAL_APPLICATION_RECORD.ADMISSION_YEAR is E'来源入学年份，按原值保存。';
comment on column HISTORICAL_APPLICATION_RECORD.ADMISSION_SEMESTER is E'来源入学学期，按原值保存。';
comment on column HISTORICAL_APPLICATION_RECORD.DEGREE is E'来源学位或项目层级标签。';
comment on column HISTORICAL_APPLICATION_RECORD.MAJOR is E'来源专业标签。';
comment on column HISTORICAL_APPLICATION_RECORD.SCHOOL_NAME is E'来源目标学校名称。';
comment on column HISTORICAL_APPLICATION_RECORD.RESULT_SCHOOL_COUNTRY is E'来源目标学校国家或地区标签。';
comment on column HISTORICAL_APPLICATION_RECORD.UNDERGRADUATE_SCHOOL_RANK is E'来源本科院校档位描述。';
comment on column HISTORICAL_APPLICATION_RECORD.UNDERGRADUATE_SCHOOL_NAME is E'来源本科院校名称。';
comment on column HISTORICAL_APPLICATION_RECORD.UNDERGRADUATE_MAJOR is E'来源本科专业。';
comment on column HISTORICAL_APPLICATION_RECORD.UNDERGRADUATE_GPA_RANK is E'来源本科成绩描述，原值可能含多种格式。';
comment on column HISTORICAL_APPLICATION_RECORD.GRADUATE_SCHOOL_NAME is E'来源研究生院校名称。';
comment on column HISTORICAL_APPLICATION_RECORD.GRADUATE_MAJOR is E'来源研究生专业。';
comment on column HISTORICAL_APPLICATION_RECORD.GRADUATE_GPA_RANK is E'来源研究生成绩描述。';
comment on column HISTORICAL_APPLICATION_RECORD.GRADUATE_SCHOOL_RANK is E'来源研究生院校档位描述。';
comment on column HISTORICAL_APPLICATION_RECORD.SPECIFIC_PROGRAM_NAME is E'来源项目名称。';
comment on column HISTORICAL_APPLICATION_RECORD.T_INDIVIDUAL_TOTAL is E'来源 TOEFL 分项与总分复合文本。';
comment on column HISTORICAL_APPLICATION_RECORD.G_INDIVIDUAL_TOTAL is E'来源 GRE 分项与总分复合文本。';
comment on column HISTORICAL_APPLICATION_RECORD.ADDITIONAL_BACKGROUND_INFO is E'仅限受控本地分析的背景自由文本，不供 OfferCard 或外部模型使用。';

create table HISTORICAL_APPLICATION_DATASET_VERSION(
    DATASET_NAME text not null,
    DATASET_VERSION text not null,
    RECORD_COUNT integer not null,
    IMPORTED_AT timestamptz not null default now(),
    constraint HISTORICAL_APPLICATION_DATASET_VERSION_pk primary key(DATASET_NAME)
);

comment on table HISTORICAL_APPLICATION_DATASET_VERSION is E'记录当前成功导入的历史申请数据集版本。';
