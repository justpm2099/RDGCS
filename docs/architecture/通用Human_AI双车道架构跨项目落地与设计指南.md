# [Architecture Guide] 通用 Human + AI 双车道架构 (Dual-Engine Architecture) 跨项目落地与设计指南

Document ID: RDGCS-GUIDE-019
Document type: Architecture Guide & Design Best Practices
Artifact kind: SPEC
Last updated: 2026-08-05
Lifecycle status: Active
Implementation state: Standardized
Authority role: Standard Architecture Implementation Blueprint
Owner: PM
AI assisted: yes

遵循 ASOP (AI Software Organization Protocol) 规范，提炼 RDGCS **Human + AI 双车道架构 (Dual-Engine Architecture)** 的通用设计范式与跨项目落地指导说明。

---

## 1. 架构核心思想 (Core Philosophy)

1. **并行不分叉 (Parallel & Non-Divergent)**：通过共享底层 Domain 包保证业务真理源唯一，实现 Human GUI 与 AI Agent 接口的同步进化。
2. **AI 原生交互 (Agent-Native Contract)**：提供高阶语义与意图批处理接口（JSON-Native），避免让 AI 进行琐碎的 HTTP 步进往返。
3. **自愈诊断与防死循环 (Resilience & Self-Diagnostics)**：前置 Ping 通畅度探针与节点级 Diagnostic 断言，提供 30s 轮询 + 300s 超时防护墙。

---

## 2. 4 层通用落地方案 (4-Layer Standard Architecture Checklist)

### 2.1 存储与契约层 (Data Layer)
- 数据表必添 3 字段：
  - `deleted_at: timestamptz default null` (软删除控制)
  - `version: integer default 1` (版本快照)
  - `lane: text default 'human'` (车道隔离标记)

### 2.2 自愈探针与健康保护层 (Diagnostics Layer)
- 探针一：`POST /api/agent/v1/ping-check` (连通性/DB/密钥轻量预检)
- 探针二：`POST /api/agent/v1/validate-pipeline` (N 节点逻辑与 Schema 步进探针)
- 心跳与超时：`30s Heartbeat Polling` + `300s Timeout Guardian`

### 2.3 Agent 原生 Gateway 与 Manifest 层 (Gateway Layer)
- 动态契约：`GET /api/agent/v1/manifest` (自动推导导出最新 MCP Tool Schemas)
- 高阶提交：`POST /api/agent/v1/.../submit` (Agent 高阶意图组装)

### 2.4 Human UI 双车道感知层 (UI Layer)
- 常驻状态：`🤖 AI 车道: 就绪`
- 快照回滚：`vN 历史快照` 芯片与一键对比/还原恢复面板

---

## 3. 标准 5 步迁移流程图 (5-Step Migration Blueprint)

```text
Step 1: 数据库 Migration 添加 deleted_at / version / lane
Step 2: 下发共享 Domain 包，收纳核心业务逻辑
Step 3: 实现 /api/agent/v1/ 路由空间与 ping-check / validate-pipeline 探针
Step 4: 暴露 /api/agent/v1/manifest (MCP 工具与 Schema)
Step 5: 在前端 Web UI 上线 AI 车道状态徽章与快照回滚
```
