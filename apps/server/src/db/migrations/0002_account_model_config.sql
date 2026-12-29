-- Encrypted, account-scoped OpenAI-compatible provider settings.
create table account_model_config (
  id bigint primary key,
  account_id bigint not null unique references account(id) on delete cascade,
  provider text not null check (provider = 'deepseek'),
  model text not null,
  encrypted_api_key text not null,
  updated_at timestamptz not null default now()
);

comment on column account_model_config.account_id is E'模型服务配置所属账号，每个账号至多一份配置。';
comment on column account_model_config.id is E'模型服务配置的全局唯一 Snowflake 标识。';
comment on column account_model_config.provider is E'使用的 OpenAI-compatible 服务商预设。';
comment on column account_model_config.model is E'服务商提供的模型标识。';
comment on column account_model_config.encrypted_api_key is E'使用部署密钥加密的服务商 API Key。';
comment on column account_model_config.updated_at is E'模型服务配置的最近更新时间。';
