# 留学申请建议

本上下文管理学生的申请资料、历史申请结果和基于历史数据的选校参考。

## Language

**Account**：
学生用于登录系统的身份，一个学生对应一个 **Account**。
_Avoid_：申请人、申请记录

**ApplicantProfile**：
一个学生的学术背景和留学目标资料，归属于一个 **Account**，并可关联多条 **Application**。
_Avoid_：历史案例、Offer

**Application**：
一个 **ApplicantProfile** 针对一个学校项目和入学周期提交的申请。
_Avoid_：申请人、申请结果

**ApplicationResult**：
一条 **Application** 的结果标签，来源可能是历史数据，也可能是学生自己的记录。
_Avoid_：录取概率、风险分档

**HistoricalApplicationRecord**：
从题目数据导入的一条历史申请结果记录。记录没有申请人标识，不能据此归到某个 **ApplicantProfile**。
_Avoid_：学生申请、个人 Offer

**OfferCard**：
面向学生展示一条历史申请结果及其经筛选的结构化背景信息的卡片。
_Avoid_：个人申请、模型预测

**AgentCorpus**：
Agent 可通过受控工具查询的共享历史申请和学校参考数据。
_Avoid_：学生资料、自由文本语料
