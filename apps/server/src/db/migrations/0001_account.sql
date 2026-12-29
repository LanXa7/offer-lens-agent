-- Generated from ts-grm schema. Review before applying.
-- Entity table for "Account"

-- Entity table for "Account"
create table ACCOUNT(
    ID bigint not null,
    EMAIL text not null
);

alter table ACCOUNT
    add constraint ACCOUNT_constraint_1
        primary key(ID);

alter table ACCOUNT
    add constraint ACCOUNT_constraint_2
        unique(EMAIL);

comment on column "account"."email" is E'用于识别和联系账号的邮箱地址。';
comment on column "account"."id" is E'账号的全局唯一 Snowflake 标识。';
