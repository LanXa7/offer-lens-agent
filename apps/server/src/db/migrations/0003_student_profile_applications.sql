-- Review and add PostgreSQL statements.
create table APPLICANT_PROFILE(
    ID bigint not null,
    ACCOUNT_ID bigint not null,
    UNDERGRADUATE_SCHOOL text,
    UNDERGRADUATE_SCHOOL_RANK text,
    UNDERGRADUATE_MAJOR text,
    UNDERGRADUATE_GPA text,
    GRADUATE_SCHOOL text,
    GRADUATE_MAJOR text,
    GRADUATE_GPA text,
    TOEFL_TOTAL text,
    GRE_TOTAL text,
    TARGET_DEGREE text,
    TARGET_MAJOR text,
    TARGET_ADMISSION_YEAR text
);
alter table APPLICANT_PROFILE add constraint APPLICANT_PROFILE_PK primary key (ID);
alter table APPLICANT_PROFILE add constraint APPLICANT_PROFILE_ACCOUNT_UQ unique (ACCOUNT_ID);
alter table APPLICANT_PROFILE add constraint APPLICANT_PROFILE_ACCOUNT_FK
    foreign key (ACCOUNT_ID) references ACCOUNT(ID) on delete cascade;

create table APPLICATION(
    ID bigint not null,
    PROFILE_ID bigint not null,
    SCHOOL_NAME text not null,
    PROGRAM_NAME text,
    DEGREE text,
    MAJOR text,
    ADMISSION_YEAR text not null,
    ADMISSION_SEMESTER text,
    RESULT text
);
alter table APPLICATION add constraint APPLICATION_PK primary key (ID);
alter table APPLICATION add constraint APPLICATION_PROFILE_FK
    foreign key (PROFILE_ID) references APPLICANT_PROFILE(ID) on delete cascade;
create index APPLICATION_PROFILE_IDX on APPLICATION(PROFILE_ID);

comment on column "account"."email" is E'用于识别和联系账号的邮箱地址。';
comment on column "account"."id" is E'账号的全局唯一 Snowflake 标识。';
comment on column "applicant_profile"."account_id" is E'资料所属的登录账号。';
comment on column "applicant_profile"."graduate_gpa" is E'研究生 GPA 或成绩排名原始描述，不适用或未知时为空。';
comment on column "applicant_profile"."graduate_major" is E'研究生专业，不适用或未知时为空。';
comment on column "applicant_profile"."graduate_school" is E'研究生院校名称，不适用或未知时为空。';
comment on column "applicant_profile"."gre_total" is E'GRE 总分，未知或不适用时为空。';
comment on column "applicant_profile"."id" is E'学生资料的全局唯一 Snowflake 标识。';
comment on column "applicant_profile"."target_admission_year" is E'计划入学年份，未知时为空。';
comment on column "applicant_profile"."target_degree" is E'计划申请的美国学位类型，未知时为空。';
comment on column "applicant_profile"."target_major" is E'计划申请的专业方向，未知时为空。';
comment on column "applicant_profile"."toefl_total" is E'托福总分，未知或不适用时为空。';
comment on column "applicant_profile"."undergraduate_gpa" is E'本科 GPA 或成绩排名原始描述，未知时为空。';
comment on column "applicant_profile"."undergraduate_major" is E'本科专业，未知时为空。';
comment on column "applicant_profile"."undergraduate_school" is E'本科院校名称，未知时为空。';
comment on column "applicant_profile"."undergraduate_school_rank" is E'本科院校层次或排名描述，未知时为空。';
comment on column "application"."admission_semester" is E'计划入学学期，未知时为空。';
comment on column "application"."admission_year" is E'计划入学年份。';
comment on column "application"."degree" is E'申请学位类型，未知时为空。';
comment on column "application"."id" is E'学生申请的全局唯一 Snowflake 标识。';
comment on column "application"."major" is E'申请专业方向，未知时为空。';
comment on column "application"."profile_id" is E'申请所属的学生资料。';
comment on column "application"."program_name" is E'申请的具体项目名称，未知时为空。';
comment on column "application"."result" is E'学生记录的申请结果，尚未出结果时为空。';
comment on column "application"."school_name" is E'申请学校名称。';
