import { useState, type ReactNode } from "react";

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
  project: ProjectDto | null;
  aiConfig: AiCenterConfigDto | null;
}) {
  const imageRoute = props.aiConfig?.runtime.routes.image;

  return (
    <div className="sidebar-shell">
      <div className="brand-block">
        <p className="eyebrow">RDGCS MVP</p>
        <strong>创作意图编译器</strong>
      </div>
      <div className="current-project">
        <span>当前项目</span>
        <strong>{props.project?.title ?? "未选择项目"}</strong>
        <small>{props.project?.type ?? "等待创建"}</small>
      </div>
      <nav className="sidebar-nav" aria-label="主导航">
        {navGroups.map((group) => (
          <div className="sidebar-nav-group" key={group.id}>
            <span className="sidebar-nav-group-title">{group.label}</span>
            <div className="sidebar-nav-group-items">
              {group.items.map((item) => (
                <button
                  key={item.id}
                  className={item.id === props.activeView ? "active" : ""}
                  type="button"
                  onClick={() => props.onChange(item.id)}
                >
                  <span>{item.label}</span>
                  <small>{item.description}</small>
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="sidebar-status">
        <span>AI Center</span>
        <strong>{imageRoute ? `${imageRoute.providerKey} / ${imageRoute.modelKey}` : "未配置"}</strong>
      </div>
    </div>
  );
}

export function TopToolbar(props: {
  title: string;
  description: string;
  project: ProjectDto | null;
  status: string;
  loading: boolean;
  onOpenProject: () => void;
  onOpenIntent: () => void;
  onRefresh: () => void;
  canRefresh: boolean;
}) {
  return (
    <div className="toolbar-shell">
      <div className="toolbar-title">
        <h1>{props.title}</h1>
        <span>{props.description}</span>
      </div>
      <div className="toolbar-context">
        <span>{props.project?.title ?? "未创建项目"}</span>
        <small>{props.status}</small>
      </div>
      <div className="toolbar-actions">
        <Button onClick={props.onOpenProject}>新建项目</Button>
        <Button variant="primary" onClick={props.onOpenIntent}>
          AI 解析需求
        </Button>
        <Button onClick={props.onRefresh} disabled={props.loading || !props.canRefresh}>
          刷新
        </Button>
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
  if (!props.open) return null;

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
            <button className="icon-button" type="button" onClick={props.onClose} aria-label="关闭大图">
              x
            </button>
          </div>
        </header>

        <div className="image-viewer-stage">
          <Button onClick={props.onPrevious} disabled={!props.onPrevious}>
            上一项
          </Button>
          <div className="image-viewer-image-wrap">
            <img src={props.imageSrc} alt={props.imageAlt} />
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
