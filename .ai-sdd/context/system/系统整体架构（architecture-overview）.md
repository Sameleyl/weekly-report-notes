<!--
【文档说明】
承载内容：系统整体架构，承载触点层、BFF、业务中心、外部系统、缓存和数据层关系。
适用范围：proposal/specs/design 阶段用于理解系统边界；tasks/apply 阶段用于定位实现落点。
填充指引：由 project-profile、代码扫描、GitNexus、API Registry、架构访谈和 context-update 补充；图中的模块名和链路必须可被证据校验。
加载建议：命中系统边界、模块能力、接口复用、调用链或架构设计时加载。
-->
# 系统整体架构（Architecture Overview）

> 本文提供目标工作区的架构描述结构。图中的模块均为通用占位，初始化后应由 project-profile、代码扫描和人工确认替换为真实模块。

---

## 一、系统定位

| 维度 | 说明 |
|------|------|
| 业务定位 | 单人使用的 Windows 桌面待办便签与周报素材工具：每日记录待办、定时提醒复盘、周五自动汇总当周已办与未办 |
| 技术定位 | 单机 Electron 桌面应用（Vue 3 渲染层 + 主进程本地业务/数据服务），无独立服务端 |
| 集成定位 | 无外部系统依赖；仅使用操作系统通知能力（提醒触达方式待设计确认） |
| 数据定位 | 本地 SQLite 单机库，数据不出本机；无跨设备同步（用户明确不考虑跨设备） |

---

## 二、技术栈

| 层级 | 技术 | 版本 | 证据来源 |
|------|------|------|----------|
| 前端 | Vue 3（Electron 渲染层） | 待设计确认 | 用户技术栈倾向 + project-profile.yaml |
| BFF/PSV | 不适用（单机应用无页面服务层） | - | 用户确认单机使用 |
| BSV | Electron 主进程本地业务/数据服务 | 待设计确认 | project-profile.yaml center_types |
| 数据层 | SQLite 本地文件库 | 待设计确认 | project-profile.yaml database |
| 后台任务 | 本地定时调度（11:30 / 16:30 / 周五 16:30） | 待设计确认 | 原始需求 |

---

## 三、子系统/仓库划分

<!-- 来源：.ai-sdd/raw/原始需求-周报便签.md，导入日期：2026-12-09；技术栈为用户倾向，待设计阶段确认 -->

| 子系统 | 类型 | 仓库路径 | 语言/框架 | 系统层级 | 说明 |
|--------|------|---------|----------|---------|------|
| 周报便签桌面应用 | frontend + bsv（同仓 fullstack） | `./` | TypeScript / Electron + Vue 3 | 触达层 + 本地业务层 + 数据层 | 单机运行，本地 SQLite；定时提醒与周五汇总由主进程本地调度 |

---

## 四、分层架构（占位）

```mermaid
graph TD
    subgraph CHANNELS["触点层"]
        WEB["前端应用"]
    end

    subgraph BFF["页面服务层"]
        GATEWAY["网关/HTTP 入口"]
        PAGE_SERVICE["BFF/PSV"]
    end

    subgraph BIZ["业务服务层"]
        BIZ_A["业务中心 A"]
        BIZ_B["业务中心 B"]
        SHARED["共享能力"]
        ASYNC["后台任务/调度"]
    end

    subgraph INTEGRATION["外部集成层"]
        EXT["外部系统"]
        MQ["消息/MQ"]
    end

    subgraph DATA["数据层"]
        DB_A["数据源 A"]
        DB_B["数据源 B"]
        DB_CFG["配置数据"]
        DB_LOG["日志/审计"]
    end

    WEB --> GATEWAY
    GATEWAY --> PAGE_SERVICE
    PAGE_SERVICE --> BIZ_A
    PAGE_SERVICE --> BIZ_B
    BIZ_A --> SHARED
    BIZ_A --> DB_A
    BIZ_B --> DB_B
    BIZ_A --> ASYNC
    ASYNC --> MQ
    ASYNC --> EXT
    BIZ_A --> DB_LOG
```

> 上图仅为分层占位；具体模块名、仓库名和调用关系须由 project-profile 与代码证据替换。

---

## 五、部署拓扑补充模板

| 节点/服务 | 部署方式 | 依赖 | 扩缩容/容灾 | 证据 |
|-----------|----------|------|-------------|------|
| 待补充 | 单体/集群/容器/批处理 | 待补充 | 待补充 | 部署文档/配置 |

---

## 六、架构特征总结

| 特征 | 说明 |
|------|------|
| 分层 | 前端、页面服务、业务服务、数据和外部集成职责分离 |
| 复用 | 设计阶段优先查接口目录、API drilldown 和代码模式 |
| 可追溯 | 架构图中的模块和调用关系必须能追溯到项目证据 |
| 可演进 | 新仓库、新模块和新外部依赖通过 context-update 同步维护 |
