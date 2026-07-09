import { useCallback, useEffect, useMemo, useState } from "react";

import { getJson, postJson } from "../../api/http";
import { CreativeLineagePanel } from "../../components/CreativeLineagePanel";
import { Button, Drawer, DrawerPager, EmptyState, ImageViewer, PageHeader } from "../../components/ui";
import { FeedbackPanel } from "../feedback/FeedbackPanel";
import type {
  AssetDto,
  EvaluationReportDto,
  ImprovementPlanDto,
  PromptArtifactDto,
  ProjectDto,
  WorkbenchViewProps
} from "../../types";
import { assetStatusLabel, formatBytes, formatDateTime } from "../../utils";
import { assetStageLabel, buildAssetWorkflowGroups, filterAssets, isDraftAsset } from "./mappers";
import type { AssetFilters } from "./types";

const MOCK_IMAGE_SIZE_LIMIT_BYTES = 100;

export function AssetGalleryPanel(props: WorkbenchViewProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [filters, setFilters] = useState<AssetFilters>({
    stage: "all",
    status: "all",
    favorite: "all",
    query: ""
  });
  const selectedAsset = useMemo(
    () => props.assetGallery.find((asset) => asset.id === selectedAssetId) ?? null,
    [props.assetGallery, selectedAssetId]
  );
  const filteredAssets = useMemo(() => filterAssets(props.assetGallery, filters), [props.assetGallery, filters]);
  const allGroups = useMemo(
    () => buildAssetWorkflowGroups(props.assetGallery, props.confirmedAssetId),
    [props.assetGallery, props.confirmedAssetId]
  );
  const groups = useMemo(
    () => buildAssetWorkflowGroups(filteredAssets, props.confirmedAssetId),
    [filteredAssets, props.confirmedAssetId]
  );
  const assetNavigation = useMemo(
    () => buildAssetNavigation(filteredAssets, selectedAssetId),
    [filteredAssets, selectedAssetId]
  );

  return (
    <section className="panel">
      <PageHeader
        title="资产"
        description="查看项目图片资产，并执行确认、收藏、归档、删除等操作。"
        actions={
          <>
            <Button onClick={props.actions.scanDeletedAssetObjects} disabled={props.loading}>
              扫描已删除对象
            </Button>
            <Button onClick={props.actions.refreshProjectHistory} disabled={props.loading || !props.project}>
              刷新资产
            </Button>
          </>
        }
      />
      {props.assetGallery.length > 0 ? (
        <>
          <AssetFilterBar
            filters={filters}
            filteredCount={filteredAssets.length}
            totalCount={props.assetGallery.length}
            onChange={setFilters}
          />

          <DraftSourcePanel
            confirmedDraft={allGroups.confirmedDraft}
            loading={props.loading}
            refinementInstruction={props.refinementInstruction}
            setRefinementInstruction={props.setRefinementInstruction}
            onOpenDetail={setSelectedAssetId}
            onRefine={props.actions.refinePromptFromDraft}
          />

          <AssetGridSection
            title="多草图比较"
            description="选择一张草图作为高清生成来源，当前来源会置顶并高亮。"
            assets={groups.draftAssets}
            confirmedAssetId={props.confirmedAssetId}
            emptyTitle="暂无草图候选"
            emptyDescription="先在图片 Prompt 中生成草图/意向图，再选择高清来源。"
            loading={props.loading}
            onOpenDetail={setSelectedAssetId}
            onConfirmDraft={props.actions.confirmDraftAsset}
          />

          <AssetGridSection
            title="高清结果"
            description="基于当前草图和高清 Prompt 生成的正式图。"
            assets={groups.finalAssets}
            confirmedAssetId={props.confirmedAssetId}
            emptyTitle="暂无高清图"
            emptyDescription="确认草图并优化 Prompt 后，可以生成高清图。"
            loading={props.loading}
            onOpenDetail={setSelectedAssetId}
            onConfirmDraft={props.actions.confirmDraftAsset}
          />

          {groups.otherAssets.length > 0 ? (
            <AssetGridSection
              title="其他资产"
              description="历史或未标记生成模式的资产。"
              assets={groups.otherAssets}
              confirmedAssetId={props.confirmedAssetId}
              emptyTitle="暂无其他资产"
              emptyDescription="没有未归类资产。"
              loading={props.loading}
              onOpenDetail={setSelectedAssetId}
              onConfirmDraft={props.actions.confirmDraftAsset}
            />
          ) : null}
        </>
      ) : (
        <EmptyState
          title="暂无资产"
          description="生成草图、高清图或漫画 batch 后，资产会集中出现在这里。"
          actionLabel="前往图片生成"
          onAction={() => props.setActiveView("image")}
        />
      )}
      <AssetDetailDrawer
        asset={selectedAsset}
        confirmedAssetId={props.confirmedAssetId}
        loading={props.loading}
        onClose={() => setSelectedAssetId(null)}
        navigation={assetNavigation}
        onSelectAsset={setSelectedAssetId}
        onConfirmDraft={props.actions.confirmDraftAsset}
        onToggleFavorite={props.actions.toggleAssetFavorite}
        onArchive={props.actions.archiveAsset}
        onRestore={props.actions.restoreAsset}
        onDelete={(assetId) => {
          void props.actions.deleteAsset(assetId).then(() => setSelectedAssetId(null));
        }}
        onRefine={props.actions.refinePromptFromDraft}
        onSubmitFeedback={props.actions.submitFeedback}
      />
    </section>
  );
}

export function DraftBoxPanel(props: WorkbenchViewProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [globalAssets, setGlobalAssets] = useState<AssetDto[]>([]);
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState<AssetFilters>({
    stage: "all",
    status: "all",
    favorite: "all",
    query: ""
  });
  const loadGlobalAssets = useCallback(async () => {
    try {
      setLoadError("");
      const response = await getJson<{ items: AssetDto[] }>("/api/assets?type=image&limit=200");
      setGlobalAssets(response.items);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "草稿箱读取失败");
    }
  }, []);

  useEffect(() => {
    void loadGlobalAssets();
  }, [loadGlobalAssets]);

  const rawImageAssets = useMemo(
    () => (globalAssets.length > 0 ? globalAssets : props.assetGallery.filter((asset) => asset.type === "image")),
    [globalAssets, props.assetGallery]
  );
  const imageAssets = useMemo(() => rawImageAssets.filter(isVisibleDraftBoxAsset), [rawImageAssets]);
  const hiddenMockCount = rawImageAssets.length - imageAssets.length;
  const selectedAsset = useMemo(
    () => imageAssets.find((asset) => asset.id === selectedAssetId) ?? null,
    [imageAssets, selectedAssetId]
  );
  const filteredAssets = useMemo(() => filterAssets(imageAssets, filters), [imageAssets, filters]);
  const groups = useMemo(
    () => buildAssetWorkflowGroups(filteredAssets, props.confirmedAssetId),
    [filteredAssets, props.confirmedAssetId]
  );
  const allGroups = useMemo(
    () => buildAssetWorkflowGroups(imageAssets, props.confirmedAssetId),
    [imageAssets, props.confirmedAssetId]
  );
  const assetNavigation = useMemo(
    () => buildAssetNavigation(filteredAssets, selectedAssetId),
    [filteredAssets, selectedAssetId]
  );

  return (
    <section className="panel draftbox-panel">
      <PageHeader
        title="草稿箱"
        description="所有项目生成的图片都会集中在这里，草图、候选方案和高清成片可继续查看、选择和复用。"
        actions={
          <>
            <Button onClick={() => void loadGlobalAssets()} disabled={props.loading}>
              刷新草稿箱
            </Button>
            <Button onClick={() => props.setActiveView("image")} disabled={props.loading}>
              前往生成
            </Button>
          </>
        }
      />
      {loadError ? <p className="status-line">{loadError}</p> : null}
      {hiddenMockCount > 0 ? (
        <p className="status-line">已隐藏 {hiddenMockCount} 个 mock/空白测试样本。</p>
      ) : null}
      {imageAssets.length > 0 ? (
          <>
            <div className="draftbox-summary">
              <div>
                <span>草图/候选</span>
                <strong>{allGroups.draftAssets.length}</strong>
              </div>
              <div>
                <span>高清成片</span>
                <strong>{allGroups.finalAssets.length}</strong>
              </div>
              <div>
                <span>其他图片</span>
                <strong>{allGroups.otherAssets.length}</strong>
              </div>
            </div>
            <AssetFilterBar
              filters={filters}
              filteredCount={filteredAssets.length}
              totalCount={imageAssets.length}
              onChange={setFilters}
            />
            <AssetGridSection
              title="草图与候选方案"
              description="用于方案选择、高清来源确认和后续复用的生成图片。"
              assets={groups.draftAssets}
              confirmedAssetId={props.confirmedAssetId}
              emptyTitle="暂无草图"
              emptyDescription="在图片生成页创建草图后，会自动进入草稿箱。"
              loading={props.loading}
              onOpenDetail={setSelectedAssetId}
              onConfirmDraft={props.actions.confirmDraftAsset}
            />
            <AssetGridSection
              title="高清成片"
              description="已进入 final/standard 阶段的正式图片结果。"
              assets={groups.finalAssets}
              confirmedAssetId={props.confirmedAssetId}
              emptyTitle="暂无高清成片"
              emptyDescription="选择草图并生成高清图后，会出现在这里。"
              loading={props.loading}
              onOpenDetail={setSelectedAssetId}
              onConfirmDraft={props.actions.confirmDraftAsset}
            />
            {groups.otherAssets.length > 0 ? (
              <AssetGridSection
                title="其他图片"
                description="历史导入、未标记生成阶段或实验脚本产生的图片。"
                assets={groups.otherAssets}
                confirmedAssetId={props.confirmedAssetId}
                emptyTitle="暂无其他图片"
                emptyDescription="没有未归类图片。"
                loading={props.loading}
                onOpenDetail={setSelectedAssetId}
                onConfirmDraft={props.actions.confirmDraftAsset}
              />
            ) : null}
          </>
        ) : (
          <EmptyState
            title="草稿箱为空"
            description="还没有可展示的图片资产。生成草图、方案图或高清图后会自动出现在这里。"
            actionLabel="前往图片生成"
            onAction={() => props.setActiveView("image")}
          />
      )}
      <AssetDetailDrawer
        asset={selectedAsset}
        confirmedAssetId={props.confirmedAssetId}
        loading={props.loading}
        onClose={() => setSelectedAssetId(null)}
        navigation={assetNavigation}
        onSelectAsset={setSelectedAssetId}
        onConfirmDraft={props.actions.confirmDraftAsset}
        onToggleFavorite={props.actions.toggleAssetFavorite}
        onArchive={props.actions.archiveAsset}
        onRestore={props.actions.restoreAsset}
        onDelete={(assetId) => {
          void props.actions.deleteAsset(assetId).then(() => setSelectedAssetId(null));
        }}
        onRefine={props.actions.refinePromptFromDraft}
        onSubmitFeedback={props.actions.submitFeedback}
      />
    </section>
  );
}

function isVisibleDraftBoxAsset(asset: AssetDto) {
  if (asset.type !== "image") {
    return false;
  }
  if (asset.metadata.mock === true || asset.metadata.smoke === true) {
    return false;
  }
  if ((asset.fileSizeBytes ?? 0) > 0 && (asset.fileSizeBytes ?? 0) <= MOCK_IMAGE_SIZE_LIMIT_BYTES) {
    return false;
  }
  return true;
}

function AssetFilterBar(props: {
  filters: AssetFilters;
  totalCount: number;
  filteredCount: number;
  onChange: (filters: AssetFilters) => void;
}) {
  function update<Key extends keyof AssetFilters>(key: Key, value: AssetFilters[Key]) {
    props.onChange({ ...props.filters, [key]: value });
  }

  return (
    <div className="asset-filter-bar">
      <label>
        阶段
        <select value={props.filters.stage} onChange={(event) => update("stage", event.target.value as AssetFilters["stage"])}>
          <option value="all">全部</option>
          <option value="draft">草图</option>
          <option value="final">高清图</option>
          <option value="other">其他</option>
        </select>
      </label>
      <label>
        状态
        <select
          value={props.filters.status}
          onChange={(event) => update("status", event.target.value as AssetFilters["status"])}
        >
          <option value="all">全部</option>
          <option value="active">可用</option>
          <option value="archived">已归档</option>
        </select>
      </label>
      <label>
        收藏
        <select
          value={props.filters.favorite}
          onChange={(event) => update("favorite", event.target.value as AssetFilters["favorite"])}
        >
          <option value="all">全部</option>
          <option value="favorite">已收藏/来源</option>
        </select>
      </label>
      <label>
        定位
        <input
          value={props.filters.query}
          placeholder="batch / prompt / job / 标题"
          onChange={(event) => update("query", event.target.value)}
        />
      </label>
      <div className="asset-filter-summary">
        <span>
          {props.filteredCount}/{props.totalCount}
        </span>
        <Button onClick={() => props.onChange({ stage: "all", status: "all", favorite: "all", query: "" })}>清除筛选</Button>
      </div>
    </div>
  );
}

function DraftSourcePanel(props: {
  confirmedDraft: WorkbenchViewProps["assetGallery"][number] | null;
  loading: boolean;
  refinementInstruction: string;
  setRefinementInstruction: (value: string) => void;
  onOpenDetail: (assetId: string) => void;
  onRefine: () => Promise<void>;
}) {
  return (
    <div className="draft-source-panel">
      <div className="draft-source-copy">
        <span>当前高清来源</span>
        <strong>{props.confirmedDraft ? props.confirmedDraft.title ?? "已选择草图" : "未选择草图"}</strong>
        <small>
          {props.confirmedDraft
            ? `${assetStageLabel(props.confirmedDraft)} · ${formatDateTime(props.confirmedDraft.createdAt)}`
            : "请在下方多草图比较中选择一张草图。"}
        </small>
      </div>
      {props.confirmedDraft?.type === "image" ? (
        <button className="draft-source-thumb" type="button" onClick={() => props.onOpenDetail(props.confirmedDraft!.id)}>
          <img src={props.confirmedDraft.uri} alt={props.confirmedDraft.title ?? "Current draft source"} />
        </button>
      ) : null}
      <label className="refine-control">
        高清优化要求
        <textarea
          value={props.refinementInstruction}
          onChange={(event) => props.setRefinementInstruction(event.target.value)}
        />
      </label>
      <div className="action-row">
        <Button onClick={props.onRefine} disabled={props.loading || !props.confirmedDraft}>
          基于当前草图优化 Prompt
        </Button>
      </div>
    </div>
  );
}

function AssetGridSection(props: {
  title: string;
  description: string;
  assets: WorkbenchViewProps["assetGallery"];
  confirmedAssetId: string | null;
  emptyTitle: string;
  emptyDescription: string;
  loading: boolean;
  onOpenDetail: (assetId: string) => void;
  onConfirmDraft: (assetId: string) => Promise<void>;
}) {
  return (
    <div className="asset-stage-section">
      <div className="asset-stage-heading">
        <div>
          <h3>{props.title}</h3>
          <p>{props.description}</p>
        </div>
        <span>{props.assets.length} 个</span>
      </div>
      {props.assets.length > 0 ? (
        <div className="generation-gallery draft-comparison-grid">
          {props.assets.map((asset) => (
            <AssetCard
              asset={asset}
              confirmedAssetId={props.confirmedAssetId}
              loading={props.loading}
              key={asset.id}
              onOpenDetail={props.onOpenDetail}
              onConfirmDraft={props.onConfirmDraft}
            />
          ))}
        </div>
      ) : (
        <EmptyState title={props.emptyTitle} description={props.emptyDescription} />
      )}
    </div>
  );
}

function AssetCard(props: {
  asset: WorkbenchViewProps["assetGallery"][number];
  confirmedAssetId: string | null;
  loading: boolean;
  onOpenDetail: (assetId: string) => void;
  onConfirmDraft: (assetId: string) => Promise<void>;
}) {
  const isCurrentDraft = props.asset.id === props.confirmedAssetId;
  const canConfirmDraft = isDraftAsset(props.asset);

  return (
    <figure
      className={[
        "asset-card",
        props.asset.status === "archived" ? "archived" : "",
        isCurrentDraft ? "current-draft" : ""
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {isCurrentDraft ? <span className="asset-ribbon">当前来源</span> : null}
      {props.asset.type === "image" ? (
        <button className="asset-thumb-button" type="button" onClick={() => props.onOpenDetail(props.asset.id)}>
          <img src={props.asset.uri} alt={props.asset.title ?? "Generated image"} />
        </button>
      ) : props.asset.type === "video" ? (
        <button className="asset-thumb-button video-thumb-button" type="button" onClick={() => props.onOpenDetail(props.asset.id)}>
          <span>VIDEO</span>
          <strong>{props.asset.title ?? "Generated video"}</strong>
        </button>
      ) : null}
      <figcaption>
        <span>
          {assetStageLabel(props.asset)} · {props.asset.mimeType ?? props.asset.type} · {formatBytes(props.asset.fileSizeBytes)}
        </span>
        <span>{assetStatusLabel(props.asset)}</span>
      </figcaption>
      <div className="asset-actions">
        {canConfirmDraft ? (
          <Button onClick={() => props.onConfirmDraft(props.asset.id)} disabled={props.loading || isCurrentDraft}>
            {isCurrentDraft ? "当前草图" : "设为高清来源"}
          </Button>
        ) : null}
        <DownloadAssetLink asset={props.asset} />
        <Button onClick={() => props.onOpenDetail(props.asset.id)} disabled={props.loading}>
          详情
        </Button>
      </div>
    </figure>
  );
}

function AssetDetailDrawer(props: {
  asset: WorkbenchViewProps["assetGallery"][number] | null;
  confirmedAssetId: string | null;
  loading: boolean;
  onClose: () => void;
  navigation: AssetNavigation | null;
  onSelectAsset: (assetId: string) => void;
  onConfirmDraft: (assetId: string) => Promise<void>;
  onToggleFavorite: (asset: WorkbenchViewProps["assetGallery"][number]) => Promise<void>;
  onArchive: (assetId: string) => Promise<void>;
  onRestore: (assetId: string) => Promise<void>;
  onDelete: (assetId: string) => void;
  onRefine: () => Promise<void>;
  onSubmitFeedback: WorkbenchViewProps["actions"]["submitFeedback"];
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const asset = props.asset;
  const canConfirmDraft = asset ? isDraftAsset(asset) : false;
  const isCurrentDraft = asset?.id === props.confirmedAssetId;

  return (
    <Drawer
      open={Boolean(asset)}
      title={asset?.title ?? "资产详情"}
      description="查看资产来源、状态和可执行操作。"
      onClose={props.onClose}
      footer={
        asset ? (
          <>
            {canConfirmDraft ? (
              <Button onClick={() => props.onConfirmDraft(asset.id)} disabled={props.loading || isCurrentDraft}>
                {isCurrentDraft ? "当前草图" : "设为高清来源"}
              </Button>
            ) : null}
            <Button onClick={() => props.onToggleFavorite(asset)} disabled={props.loading}>
              {asset.isFavorite ? "取消收藏" : "收藏"}
            </Button>
            <DownloadAssetLink asset={asset} />
            {asset.status === "archived" ? (
              <Button onClick={() => props.onRestore(asset.id)} disabled={props.loading}>
                恢复
              </Button>
            ) : (
              <Button onClick={() => props.onArchive(asset.id)} disabled={props.loading}>
                归档
              </Button>
            )}
            <Button onClick={props.onRefine} disabled={props.loading || !isCurrentDraft}>
              基于草图优化 Prompt
            </Button>
            <Button variant="danger" onClick={() => props.onDelete(asset.id)} disabled={props.loading}>
              删除
            </Button>
          </>
        ) : null
      }
    >
      {asset ? (
        <div className="asset-detail">
          {props.navigation ? (
            <DrawerPager
              label={`${props.navigation.index + 1}/${props.navigation.total}`}
              onPrevious={props.navigation.previousId ? () => props.onSelectAsset(props.navigation!.previousId!) : undefined}
              onNext={props.navigation.nextId ? () => props.onSelectAsset(props.navigation!.nextId!) : undefined}
            />
          ) : null}
          {asset.type === "image" ? (
            <button className="asset-detail-image-button" type="button" onClick={() => setViewerOpen(true)}>
              <img src={asset.uri} alt={asset.title ?? "Generated image"} />
              <span>查看大图</span>
            </button>
          ) : asset.type === "video" ? (
            <video className="asset-detail-video" src={asset.uri} controls />
          ) : null}
          <div className="asset-detail-list">
            <div>
              <span>阶段</span>
              <strong>
                {assetStageLabel(asset)}
                {isCurrentDraft ? " · 当前高清来源" : ""}
              </strong>
            </div>
            <div>
              <span>状态</span>
              <strong>{assetStatusLabel(asset)}</strong>
            </div>
            <div>
              <span>MIME / 大小</span>
              <strong>
                {asset.mimeType ?? asset.type} · {formatBytes(asset.fileSizeBytes)}
              </strong>
            </div>
            <div>
              <span>创建时间</span>
              <strong>{formatDateTime(asset.createdAt)}</strong>
            </div>
            <div>
              <span>Generation Job</span>
              <code>{asset.generationJobId ?? "-"}</code>
            </div>
            <div>
              <span>Prompt Artifact</span>
              <code>{asset.promptArtifactId ?? "-"}</code>
            </div>
            <div>
              <span>Checksum</span>
              <code>{asset.checksum ?? "-"}</code>
            </div>
            <div>
              <span>本地路径</span>
              <code>{typeof asset.metadata.localPath === "string" ? asset.metadata.localPath : "-"}</code>
            </div>
          </div>
          <AssetCreativeGraphPanel asset={asset} />
          <details className="asset-metadata">
            <summary>Metadata</summary>
            <pre>{JSON.stringify(asset.metadata, null, 2)}</pre>
          </details>
          <AssetEvaluationPanel asset={asset} disabled={props.loading} />
          <FeedbackPanel
            title="资产反馈"
            target={{
              assetId: asset.id,
              generationJobId: asset.generationJobId ?? undefined,
              promptArtifactId: asset.promptArtifactId ?? undefined
            }}
            disabled={props.loading}
            onSubmit={props.onSubmitFeedback}
          />
          {asset.type === "image" ? (
            <ImageViewer
              open={viewerOpen}
              title={asset.title ?? "Generated image"}
              subtitle={`${assetStageLabel(asset)} · ${assetStatusLabel(asset)}`}
              imageSrc={asset.uri}
              imageAlt={asset.title ?? "Generated image"}
              counter={props.navigation ? `${props.navigation.index + 1}/${props.navigation.total}` : undefined}
              onClose={() => setViewerOpen(false)}
              onPrevious={
                props.navigation?.previousId ? () => props.onSelectAsset(props.navigation!.previousId!) : undefined
              }
              onNext={props.navigation?.nextId ? () => props.onSelectAsset(props.navigation!.nextId!) : undefined}
              metadata={
                <>
                  <span>{asset.mimeType ?? asset.type}</span>
                  <span>{formatBytes(asset.fileSizeBytes)}</span>
                  <span>{formatDateTime(asset.createdAt)}</span>
                </>
              }
              actions={
                <>
                  {canConfirmDraft ? (
                    <Button onClick={() => props.onConfirmDraft(asset.id)} disabled={props.loading || isCurrentDraft}>
                      {isCurrentDraft ? "当前草图" : "设为高清来源"}
                    </Button>
                  ) : null}
                  <Button onClick={() => props.onToggleFavorite(asset)} disabled={props.loading}>
                    {asset.isFavorite ? "取消收藏" : "收藏"}
                  </Button>
                  <DownloadAssetLink asset={asset} />
                  {asset.status === "archived" ? (
                    <Button onClick={() => props.onRestore(asset.id)} disabled={props.loading}>
                      恢复
                    </Button>
                  ) : (
                    <Button onClick={() => props.onArchive(asset.id)} disabled={props.loading}>
                      归档
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => props.onDelete(asset.id)} disabled={props.loading}>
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

function DownloadAssetLink(props: { asset: AssetDto }) {
  return (
    <a className="ui-button secondary" href={assetDownloadUrl(props.asset)} download={assetDownloadFilename(props.asset)}>
      下载
    </a>
  );
}

function assetDownloadUrl(asset: AssetDto) {
  const separator = asset.uri.includes("?") ? "&" : "?";
  return `${asset.uri}${separator}download=1`;
}

function assetDownloadFilename(asset: AssetDto) {
  const extension = asset.mimeType?.split("/")[1]?.split(";")[0] || "bin";
  const safeTitle = (asset.title || assetStageLabel(asset) || asset.id)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${safeTitle || asset.id}.${extension === "jpeg" ? "jpg" : extension}`;
}

function AssetCreativeGraphPanel(props: { asset: AssetDto }) {
  return (
    <CreativeLineagePanel
      projectId={props.asset.projectId}
      focus={{ id: props.asset.id, type: "asset", label: props.asset.title ?? "资产" }}
      title="创作脉络"
      emptyDescription="生成、审稿或改稿后，会显示当前资产的来源和后续关系。"
      className="asset-metadata"
    />
  );
}

function AssetEvaluationPanel(props: { asset: AssetDto; disabled?: boolean }) {
  const [reports, setReports] = useState<EvaluationReportDto[]>([]);
  const [plans, setPlans] = useState<ImprovementPlanDto[]>([]);
  const [status, setStatus] = useState("等待审稿");
  const [busy, setBusy] = useState(false);
  const latest = reports[0] ?? null;
  const latestPlan = plans[0] ?? null;

  useEffect(() => {
    let active = true;
    setStatus("正在读取审稿记录...");
    Promise.all([
      getJson<{ items: EvaluationReportDto[] }>(`/api/assets/${props.asset.id}/evaluations`),
      getJson<{ items: ImprovementPlanDto[] }>(`/api/assets/${props.asset.id}/improvement-plans`)
    ])
      .then(([evaluationResponse, planResponse]) => {
        if (!active) return;
        setReports(evaluationResponse.items);
        setPlans(planResponse.items);
        setStatus(evaluationResponse.items.length > 0 ? "已读取最近审稿" : "暂无 AI 审稿记录");
      })
      .catch((error) => {
        if (!active) return;
        setStatus(error instanceof Error ? error.message : "审稿记录读取失败");
      });
    return () => {
      active = false;
    };
  }, [props.asset.id]);

  async function evaluate() {
    setBusy(true);
    setStatus("AI 正在审稿...");
    try {
      const response = await postJson<{ evaluationReport: EvaluationReportDto }>(
        `/api/assets/${props.asset.id}/evaluate`,
        {
          metadata: {
            source: "asset_detail_drawer"
          }
        }
      );
      setReports((current) => [response.evaluationReport, ...current]);
      setStatus("AI 审稿已完成");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "AI 审稿失败");
    } finally {
      setBusy(false);
    }
  }

  async function createPlan() {
    if (!latest) return;
    setBusy(true);
    setStatus("正在生成改稿方案...");
    try {
      const response = await postJson<{ improvementPlan: ImprovementPlanDto }>(
        `/api/evaluation-reports/${latest.id}/improvement-plan`,
        {
          metadata: {
            source: "asset_detail_drawer"
          }
        }
      );
      setPlans((current) => [response.improvementPlan, ...current]);
      setStatus("改稿方案已生成，等待确认");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "改稿方案生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function applyPlan(plan: ImprovementPlanDto) {
    setBusy(true);
    setStatus("正在应用改稿方案...");
    try {
      const response = await postJson<{
        improvementPlan: ImprovementPlanDto;
        promptArtifact: PromptArtifactDto | null;
        project: ProjectDto;
      }>(`/api/improvement-plans/${plan.id}/apply`, {
        applyPromptDelta: true,
        applyMatrixDelta: true,
        metadata: {
          source: "asset_detail_drawer"
        }
      });
      setPlans((current) => [response.improvementPlan, ...current.filter((item) => item.id !== response.improvementPlan.id)]);
      setStatus(
        response.promptArtifact
          ? `已应用方案并生成 Prompt v${response.promptArtifact.version}`
          : "已应用方案"
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "改稿方案应用失败");
    } finally {
      setBusy(false);
    }
  }

  async function regenerateFromPlan(plan: ImprovementPlanDto) {
    setBusy(true);
    setStatus("正在用改稿 Prompt 重新入队...");
    try {
      const response = await postJson<{
        improvementPlan: ImprovementPlanDto;
        promptArtifact: PromptArtifactDto;
        generationJob: { id: string; estimatedReadyAt: string | null };
      }>(`/api/improvement-plans/${plan.id}/regenerate`, {
        mode: "standard",
        metadata: {
          source: "asset_detail_drawer"
        }
      });
      setPlans((current) => [response.improvementPlan, ...current.filter((item) => item.id !== response.improvementPlan.id)]);
      setStatus(`已重新入队：${response.generationJob.id}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "重新入队失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="feedback-panel">
      <div className="feedback-panel-head">
        <strong>AI 审稿</strong>
        <span>{status}</span>
      </div>
      {latest ? (
        <>
          <div className="asset-detail-list">
            <div>
              <span>综合评分</span>
              <strong>{Math.round(latest.scoreOverall)}</strong>
            </div>
            <div>
              <span>推荐策略</span>
              <strong>{evaluationStrategyLabel(latest.recommendedStrategy)}</strong>
            </div>
            {evaluationScoreEntries(latest).map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{Math.round(value)}</strong>
              </div>
            ))}
          </div>
          {latest.problemTags.length > 0 ? (
            <div className="feedback-tag-row">
              {latest.problemTags.map((tag) => (
                <span className="status-badge archived" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
          <EvaluationList title="优点" items={latest.strengths} />
          <EvaluationList title="问题" items={latest.issues} />
          <EvaluationList title="改稿建议" items={latest.improvementSuggestions} />
        </>
      ) : (
        <p>还没有审稿报告。可先让 AI 从创作定位、画面完成度、角色一致性和交付可用性做一次快速评估。</p>
      )}
      <div className="feedback-actions">
        <Button variant="primary" onClick={() => void evaluate()} disabled={busy || props.disabled}>
          {busy ? "审稿中..." : "开始 AI 审稿"}
        </Button>
        <Button onClick={() => void createPlan()} disabled={busy || props.disabled || !latest}>
          生成改稿方案
        </Button>
      </div>
      {latestPlan ? (
        <ImprovementPlanPreview
          plan={latestPlan}
          busy={busy || props.disabled}
          onApply={() => void applyPlan(latestPlan)}
          onRegenerate={() => void regenerateFromPlan(latestPlan)}
        />
      ) : null}
    </section>
  );
}

function ImprovementPlanPreview(props: {
  plan: ImprovementPlanDto;
  busy?: boolean;
  onApply: () => void;
  onRegenerate: () => void;
}) {
  const matrixItems = flattenMatrixDelta(props.plan.matrixDelta);
  return (
    <div className="asset-metadata">
      <strong>{props.plan.title}</strong>
      <p>{props.plan.summary}</p>
      <div className="asset-detail-list">
        <div>
          <span>状态</span>
          <strong>{props.plan.status === "applied" ? "已应用" : "待确认"}</strong>
        </div>
        <div>
          <span>策略</span>
          <strong>{evaluationStrategyLabel(props.plan.strategy)}</strong>
        </div>
        <div>
          <span>应用 Prompt</span>
          <code>{props.plan.appliedPromptArtifactId ?? "-"}</code>
        </div>
        <div>
          <span>重新生成 Job</span>
          <code>{readLatestRegenerationJobId(props.plan) ?? "-"}</code>
        </div>
      </div>
      <EvaluationList title="Prompt 正向增量" items={props.plan.promptDelta.positiveAdditions} />
      <EvaluationList title="Prompt 负向增量" items={props.plan.promptDelta.negativeAdditions} />
      <EvaluationList title="Matrix 增量" items={matrixItems} />
      <div className="feedback-actions">
        <Button variant="primary" onClick={props.onApply} disabled={props.busy || props.plan.status === "applied"}>
          {props.plan.status === "applied" ? "方案已应用" : "确认应用方案"}
        </Button>
        <Button onClick={props.onRegenerate} disabled={props.busy || props.plan.status !== "applied"}>
          重新入队生成
        </Button>
      </div>
    </div>
  );
}

function EvaluationList(props: { title: string; items: string[] }) {
  if (props.items.length === 0) return null;
  return (
    <div className="asset-metadata">
      <strong>{props.title}</strong>
      <ul>
        {props.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function evaluationScoreEntries(report: EvaluationReportDto): Array<[string, number]> {
  return [
    ["定位匹配", report.scores.briefAlignment],
    ["画面质量", report.scores.visualQuality],
    ["角色一致性", report.scores.characterConsistency],
    ["叙事清晰", report.scores.narrativeClarity],
    ["Prompt 遵循", report.scores.promptAdherence],
    ["交付可用", report.scores.commercialUsability]
  ];
}

function evaluationStrategyLabel(strategy: EvaluationReportDto["recommendedStrategy"]) {
  const labels: Record<EvaluationReportDto["recommendedStrategy"], string> = {
    none: "保留当前版本",
    retry_same_prompt: "重试同 Prompt",
    revise_prompt: "修改 Prompt",
    new_variation: "生成新变体",
    manual_review: "人工复核"
  };
  return labels[strategy];
}

function flattenMatrixDelta(delta: Record<string, unknown>) {
  const items: string[] = [];
  for (const [section, value] of Object.entries(delta)) {
    if (!isPlainRecord(value)) continue;
    for (const [field, fieldValue] of Object.entries(value)) {
      if (!Array.isArray(fieldValue)) continue;
      for (const item of fieldValue) {
        if (typeof item === "string" && item.trim()) items.push(`${section}.${field}: ${item.trim()}`);
      }
    }
  }
  return items;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readLatestRegenerationJobId(plan: ImprovementPlanDto) {
  const value = plan.metadata.latestRegenerationJobId;
  return typeof value === "string" ? value : null;
}

type AssetNavigation = {
  index: number;
  total: number;
  previousId: string | null;
  nextId: string | null;
};

function buildAssetNavigation(assets: WorkbenchViewProps["assetGallery"], selectedAssetId: string | null): AssetNavigation | null {
  if (!selectedAssetId) return null;
  const index = assets.findIndex((asset) => asset.id === selectedAssetId);
  if (index < 0) return null;
  return {
    index,
    total: assets.length,
    previousId: assets[index - 1]?.id ?? null,
    nextId: assets[index + 1]?.id ?? null
  };
}
