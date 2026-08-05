import { useState } from "react";
import { EmptyState, PageHeader, StatusBadge } from "../components/ui";
import type { AiCenterConfigDto, AiProviderDto, AiRouteDto, WorkbenchViewProps } from "../types";

const routeOrder = ["assistant", "intent", "review", "image", "image_draft", "video"];

export function AiCenterView(props: WorkbenchViewProps) {
  const config = props.aiConfig;
  const [activeTab, setActiveTab] = useState<"routes" | "providers" | "costs">("routes");

  if (!config) {
    return (
      <div className="view-stack">
        <section className="panel">
          <PageHeader title="AI Center" description="正在读取 provider、密钥状态和成本估算配置。" />
          <EmptyState title="AI Center 配置未加载" description="刷新工作台后会重新读取运行时配置。" />
        </section>
      </div>
    );
  }

  const routes = orderedRoutes(config);
  const providers = Object.values(config.runtime.providers);
  const costConfig = config.runtime.costEstimates;

  return (
    <div className="view-stack ai-center-redesign">
      <section className="panel ai-center-header-panel">
        <PageHeader
          title="AI Center (模型与路由中心)"
          description="试点页面标杆：通过 Tab 分组收纳与紧凑结构化数据，管理模型路由、供应商与成本估算。"
        />

        <div className="ai-center-summary">
          <SummaryTile label="LLM 文本路由" value={countRoutes(routes, "text")} detail="assistant / intent / review" />
          <SummaryTile label="Image 生图路由" value={countRoutes(routes, "image")} detail="image / image_draft" />
          <SummaryTile
            label="Provider 密钥"
            value={`${providers.filter((provider) => provider.apiKeyConfigured).length}/${providers.length}`}
            detail="已联通"
          />
          <SummaryTile
            label="成本单位"
            value={costConfig.currency}
            detail={`${costConfig.image.defaultDraftQuality} 草图 / ${costConfig.image.defaultFinalQuality} 成片`}
          />
        </div>

        {/* 二级 Tab 页签收纳 */}
        <div className="ai-center-tabs">
          <button
            className={`tab-btn ${activeTab === "routes" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("routes")}
          >
            🔀 业务路由映射 ({routes.length})
          </button>
          <button
            className={`tab-btn ${activeTab === "providers" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("providers")}
          >
            🔌 供应商与密钥 ({providers.length})
          </button>
          <button
            className={`tab-btn ${activeTab === "costs" ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab("costs")}
          >
            💰 节点成本与计费
          </button>
        </div>
      </section>

      {/* Tab 1: 业务路由映射 (结构化数据表格) */}
      {activeTab === "routes" ? (
        <section className="panel ai-center-panel">
          <PageHeader title="业务路由映射" description="每个工作流入口当前使用的 provider、model 和默认参数预设。" />
          <div className="ai-table-wrap">
            <table className="ai-data-table">
              <thead>
                <tr>
                  <th>路由 Key</th>
                  <th>模态类型</th>
                  <th>主 Provider</th>
                  <th>模型名称</th>
                  <th>默认参数摘要</th>
                  <th>密钥状态</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((route) => {
                  const provider = config.runtime.providers[route.providerKey];
                  return (
                    <tr key={route.routeKey}>
                      <td>
                        <strong className="route-key-tag">{route.routeKey}</strong>
                      </td>
                      <td>
                        <span className={`modality-badge ${route.modality}`}>
                          {route.modality === "text" ? "💬 LLM 文本" : route.modality === "image" ? "🖼️ Image 生图" : "🎬 Video 视频"}
                        </span>
                      </td>
                      <td>{provider?.displayName ?? route.providerKey}</td>
                      <td><code>{route.modelKey}</code></td>
                      <td>
                        <code className="param-summary">{formatParametersInline(route.defaultParameters)}</code>
                      </td>
                      <td>
                        <StatusBadge
                          status={provider?.apiKeyConfigured ? "active" : "archived"}
                          label={provider?.apiKeyConfigured ? "密钥已配置" : "未配置"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Tab 2: 供应商与密钥 (结构化列表) */}
      {activeTab === "providers" ? (
        <section className="panel ai-center-panel">
          <PageHeader title="供应商矩阵与 Key 管理" description="运行时 provider 能力、Endpoint Base URL 和 Wire API 契约。" />
          <div className="ai-table-wrap">
            <table className="ai-data-table">
              <thead>
                <tr>
                  <th>供应商</th>
                  <th>Endpoint Base URL</th>
                  <th>API 协议</th>
                  <th>支持能力</th>
                  <th>参数配置</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((provider) => {
                  const capabilities = Object.entries(provider.capabilities)
                    .filter(([, enabled]) => enabled)
                    .map(([cap]) => cap)
                    .join(" / ");
                  return (
                    <tr key={provider.providerKey}>
                      <td>
                        <strong>{provider.displayName}</strong>
                        <small style={{ display: "block", color: "var(--color-text-muted)" }}>{provider.providerKey}</small>
                      </td>
                      <td><code>{provider.baseUrl || "标准默认"}</code></td>
                      <td><span>{provider.wireApi}</span></td>
                      <td><span className="badge-light">{capabilities || "-"}</span></td>
                      <td><small>{providerMetadataLabel(provider.metadata)}</small></td>
                      <td>
                        <StatusBadge
                          status={provider.apiKeyConfigured ? "active" : "archived"}
                          label={provider.apiKeyConfigured ? "密钥已配置" : "未配置"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Tab 3: 节点成本与计费 */}
      {activeTab === "costs" ? (
        <section className="panel ai-center-panel">
          <PageHeader title="节点消耗与成本智控" description="生成任务入队和队列摘要使用的成本估算口径与质量级别定价。" />
          <div className="ai-cost-grid">
            <CostRow label="草图 low" value={costConfig.image.low} currency={costConfig.currency} source={costConfig.image.sources.low} />
            <CostRow label="标准 medium" value={costConfig.image.medium} currency={costConfig.currency} source={costConfig.image.sources.medium} />
            <CostRow label="自动 auto" value={costConfig.image.auto} currency={costConfig.currency} source={costConfig.image.sources.auto} />
            <CostRow label="高清 high" value={costConfig.image.high} currency={costConfig.currency} source={costConfig.image.sources.high} />
          </div>
          <div className="ai-cost-notes">
            <DetailRow label="草图默认质量" value={costConfig.image.defaultDraftQuality} />
            <DetailRow label="成片默认质量" value={costConfig.image.defaultFinalQuality} />
            <DetailRow label="配置来源" value="IMAGE_COST_LOW / IMAGE_COST_MEDIUM / IMAGE_COST_AUTO / IMAGE_COST_HIGH / IMAGE_COST_CURRENCY" />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function CostRow(props: { label: string; value: number; currency: string; source?: "env" | "default" }) {
  return (
    <div className="ai-cost-row">
      <span>{props.label}</span>
      <strong>
        {props.value} {props.currency}
      </strong>
      <small>{props.source === "env" ? "环境变量覆盖" : "默认估算"}</small>
    </div>
  );
}

function SummaryTile(props: { label: string; value: string | number; detail: string }) {
  return (
    <div className="ai-summary-tile">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

function DetailRow(props: { label: string; value: string }) {
  return (
    <div className="ai-detail-row">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function orderedRoutes(config: AiCenterConfigDto) {
  const routes = config.runtime.routes;
  const known = routeOrder.flatMap((routeKey) => (routes[routeKey] ? [routes[routeKey]] : []));
  const rest = Object.values(routes).filter((route) => !routeOrder.includes(route.routeKey));
  return [...known, ...rest];
}

function countRoutes(routes: AiRouteDto[], modality: string) {
  return routes.filter((route) => route.modality === modality).length;
}

function formatParametersInline(parameters: Record<string, unknown>) {
  const entries = Object.entries(parameters).filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (entries.length === 0) return "{}";
  return entries.map(([k, v]) => `${k}: ${v}`).join(", ");
}

function providerMetadataLabel(metadata: Record<string, unknown>) {
  const labels = [
    typeof metadata.reasoningEffort === "string" ? `reasoning ${metadata.reasoningEffort}` : "",
    typeof metadata.timeoutSeconds === "number" ? `timeout ${metadata.timeoutSeconds}s` : "",
    metadata.disableResponseStorage === true ? "no response storage" : "",
    metadata.separateFromAssistantProvider === true ? "separate image key" : ""
  ].filter(Boolean);

  return labels.join(" · ") || "-";
}
