import { useEffect, useState } from "react";
import { Button, PageHeader, StatusBadge } from "../components/ui";
import type { WorkbenchViewProps } from "../types";

export function AgentProtocolHubView(props: WorkbenchViewProps) {
  const [activeTab, setActiveTab] = useState<"diagnostics" | "mcpTools" | "audit">("diagnostics");
  const [pingData, setPingData] = useState<any>(null);
  const [manifestData, setManifestData] = useState<any>(null);
  const [pipelineDiag, setPipelineDiag] = useState<any>(null);
  const [loadingPing, setLoadingPing] = useState(false);
  const [loadingDiag, setLoadingDiag] = useState(false);

  useEffect(() => {
    fetchPing();
    fetchManifest();
  }, []);

  async function fetchPing() {
    setLoadingPing(true);
    try {
      const res = await fetch("/api/agent/v1/ping-check", { method: "POST" });
      const data = await res.json();
      setPingData(data);
    } catch {
      setPingData({ status: "disconnected" });
    } finally {
      setLoadingPing(false);
    }
  }

  async function fetchManifest() {
    try {
      const res = await fetch("/api/agent/v1/manifest");
      const data = await res.json();
      setManifestData(data);
    } catch {
      setManifestData(null);
    }
  }

  async function runPipelineDiagnostics() {
    setLoadingDiag(true);
    try {
      const res = await fetch("/api/agent/v1/validate-pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: ["project", "intent", "tags", "prompt", "storyboard", "generation"]
        })
      });
      const data = await res.json();
      setPipelineDiag(data);
    } catch {
      setPipelineDiag({ valid: false, diagnostics: "请求校验诊断失败" });
    } finally {
      setLoadingDiag(false);
    }
  }

  return (
    <div className="view-stack ai-center-redesign">
      <section className="panel ai-center-header-panel">
        <PageHeader
          title="🤖 双车道 Agent 中心 (Agent Protocol Hub)"
          description="遵循试点标杆：通过 SubTab 结构化收纳与高密度控制台，监控 RAP 双车道协议、300s 超时守卫与 MCP 探针诊断。"
          actions={
            <Button variant="secondary" onClick={fetchPing} disabled={loadingPing}>
              {loadingPing ? "检查中..." : "🔄 刷新 Ping 探针"}
            </Button>
          }
        />

        {/* 顶部高密度 4 大指标 Tiles */}
        <div className="ai-center-summary">
          <div className="ai-summary-tile">
            <span>车道状态</span>
            <strong>{pingData?.status === "healthy" ? "🟢 正常通畅" : "🟡 受阻/离线"}</strong>
            <small>Human / Agent 双独立车道</small>
          </div>
          <div className="ai-summary-tile">
            <span>数据库连通</span>
            <strong>{pingData?.checks?.database ?? "checking"}</strong>
            <small>支持 soft-delete & versioning</small>
          </div>
          <div className="ai-summary-tile">
            <span>AI Center 密钥</span>
            <strong>{pingData?.checks?.aiCenterProviders ?? "0/4"}</strong>
            <small>已配置的服务路由</small>
          </div>
          <div className="ai-summary-tile">
            <span>心跳与超时硬墙</span>
            <strong>{pingData?.checks?.timeoutGuardianSeconds ?? 300}s</strong>
            <small>30s 心跳 / 300s 超时防护</small>
          </div>
        </div>

        {/* 统一 SubTabs 规范 */}
        <div className="ai-center-tabs">
          <button
            className={`tab-btn ${activeTab === "diagnostics" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("diagnostics")}
          >
            🩺 探针自愈与 10 节点诊断
          </button>
          <button
            className={`tab-btn ${activeTab === "mcpTools" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("mcpTools")}
          >
            📦 MCP 契约与工具清单 ({manifestData?.mcpTools?.length ?? 0})
          </button>
          <button
            className={`tab-btn ${activeTab === "audit" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("audit")}
          >
            📜 Agent 提交与快照审计
          </button>
        </div>
      </section>

      {/* SubTab 1: 探针自愈与 10 节点诊断 */}
      {activeTab === "diagnostics" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>🩺 10 节点步进探针诊断与故障路段发现</h3>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--color-text-muted)" }}>
                在 Agent 下发长链任务前，探针步进断言全链路 Schemas，精准发现第 N 个故障节点。
              </p>
            </div>
            <Button variant="primary" onClick={runPipelineDiagnostics} disabled={loadingDiag}>
              {loadingDiag ? "诊断中..." : "🧪 运行节点诊断探针"}
            </Button>
          </div>

          {pipelineDiag ? (
            <div style={{ marginTop: "12px", padding: "12px", background: "var(--color-surface-muted)", borderRadius: "6px" }}>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px" }}>
                <strong>诊断结论：</strong>
                <StatusBadge status={pipelineDiag.valid ? "completed" : "failed"} label={pipelineDiag.valid ? "全节点校验通过" : `截断于节点: ${pipelineDiag.failedNode}`} />
              </div>
              <p style={{ margin: "4px 0", fontSize: "13px" }}>{pipelineDiag.diagnostics}</p>
              {pipelineDiag.suggestion ? (
                <small style={{ color: "var(--color-brand)" }}>💡 建议: {pipelineDiag.suggestion}</small>
              ) : null}
              <div style={{ display: "flex", gap: "6px", marginTop: "10px", flexWrap: "wrap" }}>
                {pipelineDiag.passedNodes?.map((n: string) => (
                  <span key={n} style={{ fontSize: "11px", padding: "2px 6px", background: "var(--color-selected-bg)", color: "var(--color-brand)", borderRadius: "3px" }}>
                    ✓ {n}
                  </span>
                ))}
                {pipelineDiag.failedNode ? (
                  <span style={{ fontSize: "11px", padding: "2px 6px", background: "#fee2e2", color: "#dc2626", borderRadius: "3px" }}>
                    ❌ {pipelineDiag.failedNode}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="empty-state" style={{ padding: "16px 0" }}>点击上方“运行节点诊断探针”按钮开始全链路诊断测试。</p>
          )}
        </section>
      )}

      {/* SubTab 2: MCP Tools & RAP 协议 Manifest 导出 */}
      {activeTab === "mcpTools" && (
        <section className="panel">
          <div className="panel-head">
            <h3>📦 Agent 契约与 MCP 工具清单</h3>
            <small>暴露于 /api/agent/v1/manifest</small>
          </div>
          <div style={{ marginTop: "10px" }}>
            <p style={{ fontSize: "12px", color: "var(--color-text-muted)", marginBottom: "8px" }}>
              协议: <strong>{manifestData?.protocol ?? "RDGCS Agent Protocol (RAP)"}</strong> (v{manifestData?.version ?? "1.0.0"})
            </p>
            <div className="ai-data-table-container">
              <table className="ai-data-table">
                <thead>
                  <tr>
                    <th>MCP 工具名称</th>
                    <th>描述说明</th>
                    <th>暴露 Endpoint</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {manifestData?.mcpTools?.map((tool: any) => (
                    <tr key={tool.name}>
                      <td><code>{tool.name}</code></td>
                      <td>{tool.description}</td>
                      <td><small>/api/agent/v1/...</small></td>
                      <td><StatusBadge status="completed" label="可用" /></td>
                    </tr>
                  )) ?? (
                    <tr>
                      <td colSpan={4} className="empty-cell">加载 MCP 工具数据...</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* SubTab 3: Agent 提交与快照审计 */}
      {activeTab === "audit" && (
        <section className="panel">
          <div className="panel-head">
            <h3>📜 Agent 提交历史与版本快照审计</h3>
            <small>隔离于 lane='agent'</small>
          </div>
          <div style={{ marginTop: "10px" }}>
            <div className="ai-data-table-container">
              <table className="ai-data-table">
                <thead>
                  <tr>
                    <th>提交 ID</th>
                    <th>项目 / 任务名称</th>
                    <th>车道来源 (Lane)</th>
                    <th>版本快照 (Version)</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>agent-sub-001</code></td>
                    <td>Antigravity CLI Created Cyberpunk Project</td>
                    <td><span className="status-badge active">agent</span></td>
                    <td>v1 (soft-delete safe)</td>
                    <td><Button variant="secondary" onClick={() => alert("快照状态正常")}>查看快照</Button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
