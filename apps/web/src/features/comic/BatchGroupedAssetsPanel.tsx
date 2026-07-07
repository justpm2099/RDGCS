import { useMemo, useState, type ReactNode } from "react";

import { Button, Drawer, DrawerPager, EmptyState, ImageViewer, PageHeader, StatusBadge } from "../../components/ui";
import type { AssetDto, BatchAssetGroup, GenerationJobDto, PromptArtifactDto, WorkbenchViewProps } from "../../types";
import {
  assetStatusLabel,
  batchProgress,
  formatBytes,
  formatDateTime,
  generationBatchDisplayStatus,
  isActiveJob,
  isGenerationBatchPaused,
  jobStatusLabel
} from "../../utils";

type BatchPanel = BatchAssetGroup["panels"][number];
type SelectedPanel = {
  group: BatchAssetGroup;
  panel: BatchPanel;
};
type PanelStatusFilter = "all" | "active" | "completed" | "retryable" | "with_assets" | "favorite";
type BatchPanelFilters = {
  batchId: string;
  status: PanelStatusFilter;
  query: string;
};

export function BatchGroupedAssetsPanel(props: WorkbenchViewProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [filters, setFilters] = useState<BatchPanelFilters>({
    batchId: "all",
    status: "all",
    query: ""
  });
  const filteredGroups = useMemo(
    () => filterBatchAssetGroups(props.batchAssetGroups, filters),
    [filters, props.batchAssetGroups]
  );
  const totalPanelCount = useMemo(
    () => props.batchAssetGroups.reduce((sum, group) => sum + group.panels.length, 0),
    [props.batchAssetGroups]
  );
  const filteredPanelCount = useMemo(
    () => filteredGroups.reduce((sum, group) => sum + group.panels.length, 0),
    [filteredGroups]
  );
  const selected = useMemo(
    () => findSelectedPanel(props.batchAssetGroups, selectedJobId),
    [props.batchAssetGroups, selectedJobId]
  );
  const selectedNavigation = useMemo(
    () => buildPanelNavigation(filteredGroups, selectedJobId),
    [filteredGroups, selectedJobId]
  );
  const hasFilters = filters.batchId !== "all" || filters.status !== "all" || Boolean(filters.query.trim());

  return (
    <section className="panel">
      <PageHeader
        title="套图资产分组"
        description="按 batch -> panel -> asset 管理漫画套图结果、失败项和资产状态。"
        actions={
          <Button onClick={props.actions.refreshProjectHistory} disabled={props.loading || !props.project}>
            刷新资产
          </Button>
        }
      />
      {props.batchAssetGroups.length > 0 ? (
        <>
          <BatchPanelFilterBar
            groups={props.batchAssetGroups}
            filters={filters}
            filteredPanelCount={filteredPanelCount}
            totalPanelCount={totalPanelCount}
            onChange={setFilters}
            onReset={() => setFilters({ batchId: "all", status: "all", query: "" })}
          />
          {filteredGroups.length > 0 ? (
            <div className="batch-asset-list">
              {filteredGroups.map((group) => (
                <BatchAssetGroupCard
                  key={group.batch.id}
                  group={group}
                  loading={props.loading}
                  onOpenPanel={(jobId) => setSelectedJobId(jobId)}
                  onCancelBatch={() => props.actions.cancelGenerationBatch(group.batch.id)}
                  onRetryFailedPanels={() => props.actions.retryBatchFailedJobs(group.batch.id)}
                  onCancelJob={props.actions.cancelQueuedJob}
                  onRetryJob={props.actions.retryQueuedJob}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="没有匹配的 panel"
              description="调整 batch、状态或 panel 关键词后再查看。"
              actionLabel={hasFilters ? "清除筛选" : undefined}
              onAction={hasFilters ? () => setFilters({ batchId: "all", status: "all", query: "" }) : undefined}
            />
          )}
        </>
      ) : (
        <EmptyState title="暂无套图资产" description="漫画 batch 入队并生成完成后，会按分镜格在这里展示。" />
      )}

      <PanelAssetDrawer
        selected={selected}
        navigation={selectedNavigation}
        promptHistory={props.promptHistory}
        loading={props.loading}
        onClose={() => setSelectedJobId(null)}
        onSelectPanel={setSelectedJobId}
        onCancelJob={props.actions.cancelQueuedJob}
        onRetryJob={props.actions.retryQueuedJob}
        onToggleFavorite={props.actions.toggleAssetFavorite}
        onArchive={props.actions.archiveAsset}
        onRestore={props.actions.restoreAsset}
        onDelete={props.actions.deleteAsset}
      />
    </section>
  );
}

function BatchPanelFilterBar(input: {
  groups: BatchAssetGroup[];
  filters: BatchPanelFilters;
  filteredPanelCount: number;
  totalPanelCount: number;
  onChange: (filters: BatchPanelFilters) => void;
  onReset: () => void;
}) {
  function update(next: Partial<BatchPanelFilters>) {
    input.onChange({ ...input.filters, ...next });
  }

  return (
    <div className="batch-filter-bar">
      <label>
        Batch
        <select value={input.filters.batchId} onChange={(event) => update({ batchId: event.target.value })}>
          <option value="all">全部 Batch</option>
          {input.groups.map((group) => (
            <option key={group.batch.id} value={group.batch.id}>
              {group.batch.name ?? `Batch ${group.batch.id.slice(0, 8)}`}
            </option>
          ))}
        </select>
      </label>
      <label>
        状态
        <select
          value={input.filters.status}
          onChange={(event) => update({ status: event.target.value as PanelStatusFilter })}
        >
          <option value="all">全部状态</option>
          <option value="completed">已完成</option>
          <option value="active">运行/等待</option>
          <option value="retryable">失败/取消</option>
          <option value="with_assets">有资产</option>
          <option value="favorite">精选资产</option>
        </select>
      </label>
      <label>
        Panel
        <input
          value={input.filters.query}
          placeholder="编号、panel id、故事节拍"
          onChange={(event) => update({ query: event.target.value })}
        />
      </label>
      <div className="batch-filter-summary">
        <span>
          {input.filteredPanelCount}/{input.totalPanelCount} 格
        </span>
        <Button onClick={input.onReset}>清除筛选</Button>
      </div>
    </div>
  );
}

function BatchAssetGroupCard(input: {
  group: BatchAssetGroup;
  loading: boolean;
  onOpenPanel: (jobId: string) => void;
  onCancelBatch: () => Promise<void>;
  onRetryFailedPanels: () => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onRetryJob: (jobId: string) => Promise<void>;
}) {
  const summary = summarizeBatchGroup(input.group);
  const canCancelBatch = summary.activeCount > 0;
  const canRetryFailed = summary.retryableCount > 0;

  return (
    <div className="batch-asset-group">
      <div className="batch-asset-title">
        <div>
          <strong>{input.group.batch.name ?? "Image Batch"}</strong>
          <span>
            <StatusBadge
              status={isGenerationBatchPaused(input.group.batch) ? "paused" : input.group.batch.status}
              label={generationBatchDisplayStatus(input.group.batch)}
            />{" "}
            · {input.group.completedPanels}/{input.group.panels.length} 格有资产 · 进度{" "}
            {batchProgress(input.group.batch)}%
          </span>
        </div>
        <div className="batch-asset-actions">
          {canCancelBatch ? (
            <Button onClick={input.onCancelBatch} disabled={input.loading}>
              取消 Batch
            </Button>
          ) : null}
          {canRetryFailed ? (
            <Button variant="primary" onClick={input.onRetryFailedPanels} disabled={input.loading}>
              重试失败项
            </Button>
          ) : null}
        </div>
      </div>

      <div className="batch-asset-metrics">
        <div>
          <span>完成</span>
          <strong>{summary.completedCount}</strong>
        </div>
        <div>
          <span>运行/等待</span>
          <strong>{summary.activeCount}</strong>
        </div>
        <div>
          <span>失败/取消</span>
          <strong>{summary.retryableCount}</strong>
        </div>
        <div>
          <span>资产</span>
          <strong>{summary.assetCount}</strong>
        </div>
      </div>

      {summary.retryablePanels.length > 0 ? (
        <div className="batch-failure-strip">
          <span>失败 panel</span>
          {summary.retryablePanels.slice(0, 6).map((panel) => (
            <button key={panel.job.id} type="button" onClick={() => input.onOpenPanel(panel.job.id)}>
              第 {panel.order} 格 · {jobStatusLabel(panel.job.status)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="panel-asset-grid">
        {input.group.panels.map((panel) => (
          <PanelAssetCard
            key={panel.job.id}
            panel={panel}
            loading={input.loading}
            onOpen={() => input.onOpenPanel(panel.job.id)}
            onCancel={() => input.onCancelJob(panel.job.id)}
            onRetry={() => input.onRetryJob(panel.job.id)}
          />
        ))}
      </div>
    </div>
  );
}

function PanelAssetCard(input: {
  panel: BatchPanel;
  loading: boolean;
  onOpen: () => void;
  onCancel: () => Promise<void>;
  onRetry: () => Promise<void>;
}) {
  const { panel } = input;
  const retryable = isRetryableJob(panel.job);
  const active = isActiveJob(panel.job);

  return (
    <div className={`panel-asset-card ${panel.job.status}`}>
      <div className="panel-asset-meta">
        <strong>第 {panel.order} 格</strong>
        <span>{panel.storyBeat}</span>
        <small>
          {jobStatusLabel(panel.job.status)} · {panel.job.progress}%
          {panel.job.costEstimate !== null ? ` · 成本 ${panel.job.costEstimate}` : ""}
        </small>
      </div>
      {panel.assets.length > 0 ? (
        <div className="panel-asset-images">
          {panel.assets.map((asset) =>
            asset.type === "image" ? (
              <button key={asset.id} className="panel-asset-thumb" type="button" onClick={input.onOpen}>
                <img src={asset.uri} alt={asset.title ?? `Panel ${panel.order}`} />
                {asset.isFavorite ? <span>精选</span> : null}
              </button>
            ) : null
          )}
        </div>
      ) : (
        <p className="panel-asset-empty">{retryable ? "生成失败，可重试" : active ? "等待生成结果" : "暂无资产"}</p>
      )}
      <div className="panel-asset-actions">
        <Button onClick={input.onOpen} disabled={input.loading}>
          详情
        </Button>
        {active ? (
          <Button onClick={input.onCancel} disabled={input.loading}>
            取消本格
          </Button>
        ) : null}
        {retryable ? (
          <Button variant="primary" onClick={input.onRetry} disabled={input.loading}>
            重试本格
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function PanelAssetDrawer(input: {
  selected: SelectedPanel | null;
  navigation: PanelNavigation | null;
  promptHistory: PromptArtifactDto[];
  loading: boolean;
  onClose: () => void;
  onSelectPanel: (jobId: string) => void;
  onCancelJob: (jobId: string) => Promise<void>;
  onRetryJob: (jobId: string) => Promise<void>;
  onToggleFavorite: (asset: AssetDto) => Promise<void>;
  onArchive: (assetId: string) => Promise<void>;
  onRestore: (assetId: string) => Promise<void>;
  onDelete: (assetId: string) => Promise<void>;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerAssetId, setViewerAssetId] = useState<string | null>(null);
  const selected = input.selected;
  const panel = selected?.panel ?? null;
  const job = panel?.job ?? null;
  const prompt = job ? input.promptHistory.find((item) => item.id === job.promptArtifactId) ?? null : null;
  const imageAssets = useMemo(
    () => panel?.assets.filter((asset) => asset.type === "image") ?? [],
    [panel?.assets]
  );
  const viewerAsset = imageAssets.find((asset) => asset.id === viewerAssetId) ?? imageAssets[0] ?? null;
  const viewerIndex = viewerAsset ? imageAssets.findIndex((asset) => asset.id === viewerAsset.id) : -1;
  const previousViewerAsset = viewerIndex > 0 ? imageAssets[viewerIndex - 1] : null;
  const nextViewerAsset = viewerIndex >= 0 ? imageAssets[viewerIndex + 1] ?? null : null;

  function openViewer(assetId: string) {
    setViewerAssetId(assetId);
    setViewerOpen(true);
  }

  return (
    <Drawer
      open={Boolean(selected)}
      title={panel ? `第 ${panel.order} 格资产详情` : "Panel 详情"}
      description={selected ? `${selected.group.batch.name ?? "Image Batch"} · ${generationBatchDisplayStatus(selected.group.batch)}` : undefined}
      onClose={input.onClose}
      footer={
        job ? (
          <>
            {isActiveJob(job) ? (
              <Button onClick={() => input.onCancelJob(job.id)} disabled={input.loading}>
                取消本格
              </Button>
            ) : null}
            {isRetryableJob(job) ? (
              <Button variant="primary" onClick={() => input.onRetryJob(job.id)} disabled={input.loading}>
                重试本格
              </Button>
            ) : null}
            <Button onClick={input.onClose}>关闭</Button>
          </>
        ) : null
      }
    >
      {selected && panel && job ? (
        <div className="panel-detail-drawer">
          {input.navigation ? (
            <DrawerPager
              label={`${input.navigation.index + 1}/${input.navigation.total}`}
              onPrevious={input.navigation.previousJobId ? () => input.onSelectPanel(input.navigation!.previousJobId!) : undefined}
              onNext={input.navigation.nextJobId ? () => input.onSelectPanel(input.navigation!.nextJobId!) : undefined}
            />
          ) : null}
          <PanelDetailSection title="Panel">
            <DetailRow label="Panel ID" value={panel.panelId} />
            <DetailRow label="故事节拍" value={panel.storyBeat} />
            <DetailRow label="顺序" value={`第 ${panel.order} 格`} />
          </PanelDetailSection>

          <PanelDetailSection title="Job">
            <DetailRow label="状态" value={`${jobStatusLabel(job.status)} · ${job.progress}%`} />
            <DetailRow label="Provider" value={`${job.providerKey} / ${job.modelKey}`} />
            <DetailRow label="尝试次数" value={`${job.attemptCount}/${job.maxAttempts}`} />
            <DetailRow label="预计完成" value={formatDateTime(job.estimatedReadyAt)} />
            <DetailRow label="错误" value={job.errorMessage ?? "-"} />
          </PanelDetailSection>

          <PanelDetailSection title="Prompt">
            <DetailRow label="Prompt Artifact" value={job.promptArtifactId ?? "-"} />
            <pre className="panel-prompt-preview">
              {prompt?.positivePrompt ?? readPromptFromJob(job) ?? "当前项目历史中暂无本格 Prompt 内容。"}
            </pre>
          </PanelDetailSection>

          <PanelDetailSection title={`Assets · ${panel.assets.length}`}>
            {panel.assets.length > 0 ? (
              <div className="panel-detail-assets">
                {panel.assets.map((asset) => (
                  <PanelAssetDetailCard
                    key={asset.id}
                    asset={asset}
                    loading={input.loading}
                    onOpenViewer={() => openViewer(asset.id)}
                    onToggleFavorite={() => input.onToggleFavorite(asset)}
                    onArchive={() => input.onArchive(asset.id)}
                    onRestore={() => input.onRestore(asset.id)}
                    onDelete={() => input.onDelete(asset.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="panel-asset-empty">本格还没有生成资产。</p>
            )}
          </PanelDetailSection>

          {viewerAsset ? (
            <ImageViewer
              open={viewerOpen}
              title={viewerAsset.title ?? `第 ${panel.order} 格资产`}
              subtitle={`第 ${panel.order} 格 · ${assetStatusLabel(viewerAsset)}`}
              imageSrc={viewerAsset.uri}
              imageAlt={viewerAsset.title ?? `Panel ${panel.order}`}
              counter={viewerIndex >= 0 ? `${viewerIndex + 1}/${imageAssets.length}` : undefined}
              onClose={() => setViewerOpen(false)}
              onPrevious={previousViewerAsset ? () => setViewerAssetId(previousViewerAsset.id) : undefined}
              onNext={nextViewerAsset ? () => setViewerAssetId(nextViewerAsset.id) : undefined}
              metadata={
                <>
                  <span>{viewerAsset.mimeType ?? viewerAsset.type}</span>
                  <span>{formatBytes(viewerAsset.fileSizeBytes)}</span>
                  <span>{formatDateTime(viewerAsset.createdAt)}</span>
                </>
              }
              actions={
                <>
                  <Button onClick={() => input.onToggleFavorite(viewerAsset)} disabled={input.loading}>
                    {viewerAsset.isFavorite ? "取消精选" : "设为精选"}
                  </Button>
                  {viewerAsset.status === "archived" ? (
                    <Button onClick={() => input.onRestore(viewerAsset.id)} disabled={input.loading}>
                      恢复
                    </Button>
                  ) : (
                    <Button onClick={() => input.onArchive(viewerAsset.id)} disabled={input.loading}>
                      归档
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => input.onDelete(viewerAsset.id)} disabled={input.loading}>
                    删除
                  </Button>
                </>
              }
            />
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}

function PanelAssetDetailCard(input: {
  asset: AssetDto;
  loading: boolean;
  onOpenViewer: () => void;
  onToggleFavorite: () => Promise<void>;
  onArchive: () => Promise<void>;
  onRestore: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { asset } = input;

  return (
    <figure className={`panel-detail-asset ${asset.status}`}>
      {asset.type === "image" ? (
        <button className="panel-detail-asset-image-button" type="button" onClick={input.onOpenViewer}>
          <img src={asset.uri} alt={asset.title ?? "Panel asset"} />
          <span>查看大图</span>
        </button>
      ) : null}
      <figcaption>
        <strong>{asset.title ?? "Panel Asset"}</strong>
        <span>
          {assetStatusLabel(asset)} · {asset.mimeType ?? asset.type} · {formatBytes(asset.fileSizeBytes)}
        </span>
        <small>{formatDateTime(asset.createdAt)}</small>
      </figcaption>
      <div className="panel-detail-asset-actions">
        <Button onClick={input.onOpenViewer} disabled={input.loading}>
          大图
        </Button>
        <Button onClick={input.onToggleFavorite} disabled={input.loading}>
          {asset.isFavorite ? "取消精选" : "设为精选"}
        </Button>
        {asset.status === "archived" ? (
          <Button onClick={input.onRestore} disabled={input.loading}>
            恢复
          </Button>
        ) : (
          <Button onClick={input.onArchive} disabled={input.loading}>
            归档
          </Button>
        )}
        <Button variant="danger" onClick={input.onDelete} disabled={input.loading}>
          删除
        </Button>
      </div>
    </figure>
  );
}

function PanelDetailSection(props: { title: string; children: ReactNode }) {
  return (
    <section className="panel-detail-section">
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

function DetailRow(props: { label: string; value: string }) {
  return (
    <div className="panel-detail-row">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function findSelectedPanel(groups: BatchAssetGroup[], selectedJobId: string | null): SelectedPanel | null {
  if (!selectedJobId) return null;
  for (const group of groups) {
    const panel = group.panels.find((item) => item.job.id === selectedJobId);
    if (panel) return { group, panel };
  }
  return null;
}

type PanelNavigation = {
  index: number;
  total: number;
  previousJobId: string | null;
  nextJobId: string | null;
};

function buildPanelNavigation(groups: BatchAssetGroup[], selectedJobId: string | null): PanelNavigation | null {
  if (!selectedJobId) return null;
  const panels = groups.flatMap((group) => group.panels);
  const index = panels.findIndex((panel) => panel.job.id === selectedJobId);
  if (index < 0) return null;
  return {
    index,
    total: panels.length,
    previousJobId: panels[index - 1]?.job.id ?? null,
    nextJobId: panels[index + 1]?.job.id ?? null
  };
}

function filterBatchAssetGroups(groups: BatchAssetGroup[], filters: BatchPanelFilters): BatchAssetGroup[] {
  const query = filters.query.trim().toLowerCase();
  return groups
    .filter((group) => filters.batchId === "all" || group.batch.id === filters.batchId)
    .map((group) => {
      const panels = group.panels.filter((panel) => {
        if (!matchesPanelStatus(panel, filters.status)) return false;
        if (!query) return true;
        return [
          panel.panelId,
          String(panel.order),
          `第 ${panel.order} 格`,
          panel.storyBeat,
          panel.job.id,
          panel.job.status,
          panel.assets.map((asset) => asset.title ?? asset.id).join(" ")
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      });

      return {
        ...group,
        panels,
        completedPanels: panels.filter((panel) => panel.assets.length > 0).length
      };
    })
    .filter((group) => group.panels.length > 0);
}

function matchesPanelStatus(panel: BatchPanel, status: PanelStatusFilter) {
  if (status === "all") return true;
  if (status === "completed") return panel.job.status === "completed";
  if (status === "active") return isActiveJob(panel.job);
  if (status === "retryable") return isRetryableJob(panel.job);
  if (status === "with_assets") return panel.assets.length > 0;
  if (status === "favorite") return panel.assets.some((asset) => asset.isFavorite);
  return true;
}

function summarizeBatchGroup(group: BatchAssetGroup) {
  const retryablePanels = group.panels.filter((panel) => isRetryableJob(panel.job));
  return {
    completedCount: group.panels.filter((panel) => panel.job.status === "completed").length,
    activeCount: group.panels.filter((panel) => isActiveJob(panel.job)).length,
    retryableCount: retryablePanels.length,
    assetCount: group.panels.reduce((sum, panel) => sum + panel.assets.length, 0),
    retryablePanels
  };
}

function isRetryableJob(job: GenerationJobDto) {
  return job.status === "failed" || job.status === "cancelled";
}

function readPromptFromJob(job: GenerationJobDto) {
  const prompt = isRecord(job.requestPayload.prompt) ? job.requestPayload.prompt : null;
  if (!prompt) return null;
  const positive = prompt.positivePrompt ?? prompt.positive_prompt ?? prompt.prompt;
  return typeof positive === "string" ? positive : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
