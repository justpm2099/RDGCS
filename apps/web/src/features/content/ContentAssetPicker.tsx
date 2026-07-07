import { useEffect, useMemo, useState } from "react";

import { getJson } from "../../api/http";
import { Button, EmptyState } from "../../components/ui";
import type { ContentItemDto, ContentItemType, ProjectDto } from "../../types";

type ContentItemFilter = "all" | ContentItemType;

export type ContentAssetApplyTarget = "tag" | "character";

type ContentAssetPickerProps = {
  projectType?: ProjectDto["type"];
  allowedTypes?: ContentItemType[];
  applyTarget: ContentAssetApplyTarget;
  onApply: (item: ContentItemDto) => void | Promise<void>;
};

const typeLabels: Record<ContentItemFilter, string> = {
  all: "全部类型",
  scene: "场景",
  character_archetype: "角色原型",
  profession: "职业/身份",
  expression: "微表情",
  pose: "动作/姿态",
  makeup: "妆造",
  outfit: "服装",
  prop: "道具",
  lighting: "灯光",
  camera: "镜头",
  composition: "构图",
  mood: "情绪氛围",
  style: "风格",
  negative_constraint: "负面约束"
};

const targetLabels: Record<ContentAssetApplyTarget, string> = {
  tag: "写入标签",
  character: "写入角色"
};

export function ContentAssetPicker(props: ContentAssetPickerProps) {
  const [items, setItems] = useState<ContentItemDto[]>([]);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ContentItemFilter>("all");
  const [status, setStatus] = useState("正在读取素材...");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ limit: "500" });
    if (props.projectType) params.set("contentType", props.projectType);
    getJson<{ items: ContentItemDto[] }>(`/api/libraries/content/items?${params.toString()}`)
      .then((response) => {
        if (cancelled) return;
        const allowed = props.allowedTypes?.length
          ? response.items.filter((item) => props.allowedTypes?.includes(item.type))
          : response.items;
        setItems(allowed);
        setStatus(`可套用素材 ${allowed.length} 条`);
      })
      .catch((error) => {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "素材读取失败");
      });
    return () => {
      cancelled = true;
    };
  }, [props.allowedTypes, props.projectType]);

  const typeOptions = useMemo(() => {
    const types = Array.from(new Set(items.map((item) => item.type))).sort();
    return ["all", ...types] as ContentItemFilter[];
  }, [items]);

  const filteredItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!keyword) return true;
      return [item.nameZh, item.nameEn ?? "", item.promptZh, item.promptEn ?? "", item.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
  }, [items, query, typeFilter]);

  return (
    <div className="content-apply-panel">
      <div className="content-apply-heading">
        <strong>素材套用</strong>
        <span>{status}</span>
      </div>
      <div className="content-apply-controls">
        <label>
          搜索素材
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索场景、服装、镜头、表情..." />
        </label>
        <label>
          类型
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as ContentItemFilter)}>
            {typeOptions.map((type) => (
              <option key={type} value={type}>
                {typeLabels[type]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {filteredItems.length ? (
        <div className="content-apply-list">
          {filteredItems.slice(0, 18).map((item) => (
            <article className="content-apply-item" key={item.id}>
              <div>
                <span>{typeLabels[item.type]}</span>
                <strong>{item.nameZh}</strong>
                <p>{item.promptZh}</p>
              </div>
              <Button onClick={() => void props.onApply(item)}>{targetLabels[props.applyTarget]}</Button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="暂无可套用素材" description="调整搜索词或类型后继续选择。" />
      )}
    </div>
  );
}

export function contentItemTypeLabel(type: ContentItemType) {
  return typeLabels[type];
}
