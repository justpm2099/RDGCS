import { EmptyState, PageHeader, StatusBadge } from "../components/ui";
import type { AiCenterConfigDto, AiProviderDto, AiRouteDto, WorkbenchViewProps } from "../types";

const routeOrder = ["assistant", "intent", "review", "image", "image_draft"];

export function AiCenterView(props: WorkbenchViewProps) {
  const config = props.aiConfig;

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
    <div className="view-stack">
      <section className="panel ai-center-panel">
        <PageHeader title="AI Center" description="模型路由、provider、密钥状态和成本估算配置。" />

        <div className="ai-center-summary">
          <SummaryTile label="文本路由" value={countRoutes(routes, "text")} detail="assistant / intent / review" />
          <SummaryTile label="图片路由" value={countRoutes(routes, "image")} detail="image / image_draft" />
          <SummaryTile
            label="密钥状态"
            value={`${providers.filter((provider) => provider.apiKeyConfigured).length}/${providers.length}`}
            detail="仅显示是否配置，不显示密钥"
          />
          <SummaryTile
            label="成本单位"
            value={costConfig.currency}
            detail={`${costConfig.image.defaultDraftQuality} 草图 / ${costConfig.image.defaultFinalQuality} 成片`}
          />
        </div>
      </section>

      <section className="panel ai-center-panel">
        <PageHeader title="路由配置" description="每个工作流入口当前使用的 provider、model 和默认参数。" />
        <div className="ai-route-list">
          {routes.map((route) => (
            <RouteCard
              key={route.routeKey}
              route={route}
              provider={config.runtime.providers[route.providerKey]}
            />
          ))}
        </div>
      </section>

      <section className="panel ai-center-panel">
        <PageHeader title="Provider 状态" description="运行时 provider 能力、接口形态和密钥配置状态。" />
        <div className="ai-provider-grid">
          {providers.map((provider) => (
            <ProviderCard key={provider.providerKey} provider={provider} />
          ))}
        </div>
      </section>

      <section className="panel ai-center-panel">
        <PageHeader title="成本估算" description="生成任务入队和队列摘要使用的成本估算口径。" />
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
    </div>
  );
}

function RouteCard(props: { route: AiRouteDto; provider?: AiProviderDto }) {
  const route = props.route;
  const provider = props.provider;
  return (
    <article className="ai-route-card">
      <div className="ai-route-heading">
        <div>
          <span>{route.routeKey}</span>
          <strong>{route.modelKey}</strong>
        </div>
        <StatusBadge
          status={provider?.apiKeyConfigured ? "active" : "archived"}
          label={provider?.apiKeyConfigured ? "密钥已配置" : "密钥未配置"}
        />
      </div>
      <div className="ai-route-meta">
        <DetailRow label="Provider" value={provider?.displayName ?? route.providerKey} />
        <DetailRow label="Modality" value={route.modality} />
        <DetailRow label="Wire API" value={provider?.wireApi ?? "-"} />
      </div>
      <pre className="ai-parameters-preview">{formatParameters(route.defaultParameters)}</pre>
    </article>
  );
}

function ProviderCard(props: { provider: AiProviderDto }) {
  const provider = props.provider;
  const capabilities = Object.entries(provider.capabilities)
    .filter(([, enabled]) => enabled)
    .map(([capability]) => capability)
    .join(" / ");

  return (
    <article className="ai-provider-card">
      <div className="ai-provider-heading">
        <div>
          <span>{provider.providerKey}</span>
          <strong>{provider.displayName}</strong>
        </div>
        <StatusBadge
          status={provider.apiKeyConfigured ? "active" : "archived"}
          label={provider.apiKeyConfigured ? "密钥已配置" : "密钥未配置"}
        />
      </div>
      <DetailRow label="Base URL" value={provider.baseUrl || "-"} />
      <DetailRow label="Wire API" value={provider.wireApi} />
      <DetailRow label="Capabilities" value={capabilities || "-"} />
      <DetailRow label="参数" value={providerMetadataLabel(provider.metadata)} />
    </article>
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

function formatParameters(parameters: Record<string, unknown>) {
  const entries = Object.entries(parameters).filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (entries.length === 0) return "{}";
  return JSON.stringify(Object.fromEntries(entries), null, 2);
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
