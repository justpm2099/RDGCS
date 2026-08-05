import { useEffect, useState, type ReactNode } from "react";

import type { ActiveView, AiCenterConfigDto, GenerationBatchDto, GenerationJobDto, ProjectDto, WorkbenchNotification } from "../types";
import { navGroups } from "../types";

export function AppShell(props: { sidebar: ReactNode; toolbar: ReactNode; children: ReactNode }) {
  return (
    <main className="app-shell">
      <aside className="app-sidebar">{props.sidebar}</aside>
      <header className="app-toolbar">{props.toolbar}</header>
      <section className="app-main">{props.children}</section>
    </main>
  );
}

export function SidebarNav(props: {
  activeView: ActiveView;
  onChange: (view: ActiveView) => void;
  aiConfig: AiCenterConfigDto | null;
}) {
  const imageRoute = props.aiConfig?.runtime.routes.image;
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<string[]>([]);

  function toggleGroup(groupId: string) {
    setCollapsedGroupIds((current) =>
      current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId]
    );
  }

  return (
    <div className="sidebar-shell">
      <div className="brand-block">
        <p className="eyebrow">RDGCS MVP</p>
        <strong>创作意图编译器</strong>
      </div>
      <nav className="sidebar-nav" aria-label="主导航">
        {navGroups.map((group) => {
          const isCollapsed = collapsedGroupIds.includes(group.id);
          return (
            <div className={`sidebar-nav-group ${isCollapsed ? "collapsed" : ""}`} key={group.id}>
              <button
                className="sidebar-nav-group-title-btn"
                type="button"
                onClick={() => toggleGroup(group.id)}
              >
                <span>{group.label}</span>
                <span className="group-toggle-arrow">{isCollapsed ? "▶" : "▼"}</span>
              </button>
              {!isCollapsed ? (
                <div className="sidebar-nav-group-items">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      className={item.id === props.activeView ? "active" : ""}
                      type="button"
                      onClick={() => props.onChange(item.id)}
                    >
                      <span>{item.icon ? `${item.icon} ` : ""}{item.label}</span>
                      <small>{item.description}</small>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
      <button
        className="sidebar-status"
        type="button"
        onClick={() => props.onChange("aiCenter")}
        title="点击查看 AI Center 模型配置与状态"
      >
        <div className="sidebar-status-head">
          <span>主生图路由</span>
          <small>配置 ➔</small>
        </div>
        <strong>{imageRoute ? `${imageRoute.providerKey} / ${imageRoute.modelKey}` : "未配置"}</strong>
      </button>
    </div>
  );
}

export function TopToolbar(props: {
  title: string;
  description: string;
  project: ProjectDto | null;
  status: string;
  apiHealth?: {
    status: "checking" | "connected" | "degraded" | "disconnected";
    label: string;
    lastCheckedAt: string | null;
    onRetry: () => void;
  };
  agentLaneStatus?: {
    active: boolean;
    lastAction?: string;
    versionCount?: number;
  };
}) {
  return (
    <div className="toolbar-shell">
      <div className="toolbar-left">
        <span className="toolbar-breadcrumb">
          工作台 ➔ <strong className="current-view-name">{props.title}</strong>
        </span>
      </div>
      <div className="toolbar-right">
        <div className="toolbar-agent-badge" title="AI Agent 双车道状态：协同中">
          <span className="agent-dot">🤖</span>
          <span className="agent-text">AI 车道: 就绪</span>
          {props.agentLaneStatus?.versionCount ? (
            <span className="version-pill" title="软删除与快照版本历史记录">
              v{props.agentLaneStatus.versionCount} 历史快照
            </span>
          ) : null}
        </div>
        <div className="toolbar-project-tag" title="当前活跃项目上下文">
          <span className="proj-icon">📁</span>
          <span className="proj-title">{props.project?.title ?? "未创建项目"}</span>
          {props.project ? <span className="proj-type">{props.project.type}</span> : null}
        </div>
        {props.apiHealth ? (
          <button
            className={`toolbar-health ${props.apiHealth.status}`}
            type="button"
            onClick={props.apiHealth.onRetry}
            title={props.apiHealth.lastCheckedAt ? `上次检查：${props.apiHealth.lastCheckedAt}` : "检查 API 状态"}
          >
            {props.apiHealth.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function PageHeader(props: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h2>{props.title}</h2>
        {props.description ? <p>{props.description}</p> : null}
      </div>
      {props.actions ? <div className="page-actions">{props.actions}</div> : null}
    </div>
  );
}

export type SubTabItem<T extends string = string> = {
  id: T;
  label: string;
  description?: string;
  count?: number;
};

export function SubTabs<T extends string>(props: {
  items: SubTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="subtabs" role="tablist" aria-label={props.ariaLabel ?? "页面分区"}>
      {props.items.map((item) => (
        <button
          key={item.id}
          className={item.id === props.activeId ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={item.id === props.activeId}
          onClick={() => props.onChange(item.id)}
        >
          <span>
            {item.label}
            {typeof item.count === "number" ? <strong>{item.count}</strong> : null}
          </span>
          {item.description ? <small>{item.description}</small> : null}
        </button>
      ))}
    </div>
  );
}

export function Button(props: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  type?: "button" | "submit";
}) {
  return (
    <button
      className={`ui-button ${props.variant ?? "secondary"}`}
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
    </button>
  );
}

export function Modal(props: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header">
          <div>
            <h2 id="modal-title">{props.title}</h2>
            {props.description ? <p>{props.description}</p> : null}
          </div>
          <button className="icon-button" type="button" onClick={props.onClose} aria-label="关闭">
            x
          </button>
        </div>
        <div className="modal-body">{props.children}</div>
        {props.footer ? <div className="modal-footer">{props.footer}</div> : null}
      </section>
    </div>
  );
}

export function Drawer(props: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!props.open) return null;

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-header">
          <div>
            <h2 id="drawer-title">{props.title}</h2>
            {props.description ? <p>{props.description}</p> : null}
          </div>
          <button className="icon-button" type="button" onClick={props.onClose} aria-label="关闭">
            x
          </button>
        </div>
        <div className="drawer-body">{props.children}</div>
        {props.footer ? <div className="drawer-footer">{props.footer}</div> : null}
      </aside>
    </div>
  );
}

export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!props.open) return null;

  return (
    <Modal
      title={props.title}
      description={props.description}
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose}>取消</Button>
          <Button variant="danger" onClick={props.onConfirm}>
            {props.confirmLabel}
          </Button>
        </>
      }
    >
      <p className="empty-state">请确认该操作。</p>
    </Modal>
  );
}

export function EmptyState(props: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty-panel">
      <strong>{props.title}</strong>
      <p>{props.description}</p>
      {props.actionLabel && props.onAction ? (
        <Button variant="primary" onClick={props.onAction}>
          {props.actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function MetricCard(props: { label: string; value: string; detail: string }) {
  return (
    <div className="metric-card">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
      <small>{props.detail}</small>
    </div>
  );
}

export function StatusBadge(props: {
  status: GenerationJobDto["status"] | GenerationBatchDto["status"] | "paused" | "active" | "archived" | "deleted";
  label: string;
}) {
  return <span className={`status-badge ${props.status}`}>{props.label}</span>;
}

export function DrawerPager(props: {
  label: string;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  return (
    <div className="drawer-pager">
      <Button onClick={props.onPrevious} disabled={!props.onPrevious}>
        上一项
      </Button>
      <span>{props.label}</span>
      <Button onClick={props.onNext} disabled={!props.onNext}>
        下一项
      </Button>
    </div>
  );
}

export function ImageViewer(props: {
  open: boolean;
  title: string;
  subtitle?: string;
  imageSrc: string;
  imageAlt: string;
  counter?: string;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  actions?: ReactNode;
  metadata?: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (props.open) {
      setZoom(1);
    }
  }, [props.open, props.imageSrc]);

  if (!props.open) return null;

  const zoomLabel = zoom === 1 ? "适应" : `${Math.round(zoom * 100)}%`;
  const canZoomOut = zoom > 1;
  const canZoomIn = zoom < 4;

  function updateZoom(nextZoom: number) {
    setZoom(Math.min(4, Math.max(1, Number(nextZoom.toFixed(2)))));
  }

  return (
    <div className="image-viewer-backdrop" role="presentation">
      <section className="image-viewer-panel" role="dialog" aria-modal="true" aria-labelledby="image-viewer-title">
        <header className="image-viewer-header">
          <div>
            <span>大图查看</span>
            <h2 id="image-viewer-title">{props.title}</h2>
            {props.subtitle ? <p>{props.subtitle}</p> : null}
          </div>
          <div className="image-viewer-header-actions">
            {props.counter ? <strong>{props.counter}</strong> : null}
            <div className="image-viewer-zoom-controls" aria-label="缩放控制">
              <button type="button" onClick={() => updateZoom(zoom - 0.25)} disabled={!canZoomOut} aria-label="缩小">
                -
              </button>
              <button type="button" onClick={() => updateZoom(1)} aria-label="适应窗口">
                适应
              </button>
              <button type="button" onClick={() => updateZoom(zoom + 0.25)} disabled={!canZoomIn} aria-label="放大">
                +
              </button>
              <span>{zoomLabel}</span>
            </div>
            <button className="icon-button" type="button" onClick={props.onClose} aria-label="关闭大图">
              x
            </button>
          </div>
        </header>

        <div className="image-viewer-stage">
          <Button onClick={props.onPrevious} disabled={!props.onPrevious}>
            上一项
          </Button>
          <div className={`image-viewer-image-wrap ${zoom === 1 ? "fit" : "zoomed"}`}>
            <img
              src={props.imageSrc}
              alt={props.imageAlt}
              style={
                zoom === 1
                  ? undefined
                  : {
                      width: `${zoom * 100}%`
                    }
              }
            />
          </div>
          <Button onClick={props.onNext} disabled={!props.onNext}>
            下一项
          </Button>
        </div>

        <footer className="image-viewer-footer">
          {props.metadata ? <div className="image-viewer-metadata">{props.metadata}</div> : null}
          {props.actions ? <div className="image-viewer-actions">{props.actions}</div> : null}
        </footer>
      </section>
    </div>
  );
}

export function NotificationCenter(props: {
  notifications: WorkbenchNotification[];
  onDismiss: (id: string) => void;
}) {
  if (props.notifications.length === 0) return null;

  return (
    <div className="notification-center" aria-live="polite">
      {props.notifications.slice(0, 4).map((item) => (
        <div key={item.id} className={`notification-card ${item.type}`}>
          <div>
            <strong>{item.title}</strong>
            <span>{item.description}</span>
          </div>
          <button type="button" onClick={() => props.onDismiss(item.id)} aria-label="关闭通知">
            x
          </button>
        </div>
      ))}
    </div>
  );
}

export function AddTagControl(props: { onAdd: (category: string) => void }) {
  const [category, setCategory] = useState("");

  return (
    <form
      className="add-tag"
      onSubmit={(event) => {
        event.preventDefault();
        const normalized = category.trim();
        if (!normalized) return;
        props.onAdd(normalized);
        setCategory("");
      }}
    >
      <input
        aria-label="新增标签类别"
        placeholder="新增标签类别"
        value={category}
        onChange={(event) => setCategory(event.target.value)}
      />
      <button type="submit">添加</button>
    </form>
  );
}
