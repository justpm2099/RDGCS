# [Architecture Spec] RDGCS Human + AI 双车道架构 (Dual-Engine Architecture) 需求规约与执行路线

Document ID: RDGCS-SPEC-015
Document type: System Architecture Specification
Artifact kind: SPEC
Last updated: 2026-08-05
Lifecycle status: Active
Implementation state: In progress
Authority role: System Architecture Specification
Owner: PM
AI assisted: yes

遵循 ASOP (AI Software Organization Protocol) 规范，保存 Human + AI 双车道架构系统的正式架构与任务路线规约。

---

## 1. 核心架构规约

### 1.1 双车道隔离模式 (Dual-Track Lane)
- **Human Lane**：面向 Web GUI 视效，注重高密度渲染、手控精修与交互体验。
- **AI Agent Lane**：面向 Antigravity CLI / 外部 Agent，以高阶数据结构与结果落地为原则，统一落库 PostgreSQL，互不干扰。

### 1.2 双车道同步对齐法则 (Lane Synchronization Protocol, LSP)
- **共享 Domain 核心**：所有业务推理与处理逻辑统一收纳于底层共享 Package，Controller 仅做上层封装，保证源头单一。
- **Auto-Generated Agent Schema**：代码推导自动导出最新 Agent 契约与 MCP Schema，Agent 每次连接动态感知识别，决不分叉。
- **双车道回归测试**：CI 构建强制双车道协同对齐测试。

### 1.3 车道检测与节点级故障诊断 (Lane Health Check & Node Diagnostics)
- **快速 Ping 试驾 (`POST /api/agent/v1/ping-check`)**：长任务前置校验 Key、DB、模型通畅度，彻底消除死循环。
- **节点级 Diagnostic 探针 (`POST /api/agent/v1/validate-pipeline`)**：预先/步进校验 10 个操作节点，若第 5 个节点出现 schema/依赖不匹配，立即精确定位截断并返回具体诊断与修复建议。

### 1.4 30s 轮询与 300s 超时防护卫 (30s Polling + 300s Timeout Guardian)
- AI 智能体通过每 `30 秒` 轮询任务状态。后端挂靠 `300 秒` 超时防护墙，超时自动触发保护性防崩溃拦截。

### 1.5 软删除与版本快照 (Soft Delete & Versioning)
- **已知完成**：数据库已支持 `deleted_at` 软删除、`version` 快照与 `lane` 隔离字段。

---

## 2. 有序任务路线图 (Ordered Implementation Roadmap)

1. **阶段一：数据库底层软删除与版本快照支持** (`deleted_at`, `version`, `lane`) 【已完成】
2. **阶段二：车道健康检测与 300s 超时防护卫机制** (`ping-check`, `validate-pipeline`, `300s timeout guardian`)
3. **阶段三：AI 原生高阶接口层开发** (`/api/agent/v1/`, Agent Manifest, MCP Schema)
4. **阶段四：Web UI 双车道状态同步与版本还原功能** (前台通知与版本还原)
