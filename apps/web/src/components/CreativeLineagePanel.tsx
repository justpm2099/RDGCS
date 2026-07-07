import { useEffect, useMemo, useState } from "react";

import { getJson } from "../api/http";
import type { CreativeGraphEdgeDto, CreativeGraphNodeDto, CreativeGraphProjectionDto } from "../types";

type CreativeLineageFocus = {
  id: string;
  type: string;
  label?: string;
};

export function CreativeLineagePanel(props: {
  projectId?: string | null;
  focus: CreativeLineageFocus;
  title?: string;
  emptyDescription?: string;
  className?: string;
}) {
  const [graph, setGraph] = useState<CreativeGraphProjectionDto | null>(null);
  const [status, setStatus] = useState("正在读取创作脉络...");
  const projectId = props.projectId;
  const nodeKey = `${props.focus.type}:${props.focus.id}`;
  const nodeMap = useMemo(() => buildNodeMap(graph?.nodes ?? []), [graph]);
  const directEdges = useMemo(() => {
    if (!graph) return [];
    return graph.edges
      .filter((edge) => isFocusEdge(edge, props.focus))
      .sort(compareEdgesByUpdatedAt);
  }, [graph, props.focus.id, props.focus.type]);
  const incomingEdges = useMemo(() => directEdges.filter((edge) => edge.targetId === props.focus.id), [directEdges, props.focus.id]);
  const outgoingEdges = useMemo(() => directEdges.filter((edge) => edge.sourceId === props.focus.id), [directEdges, props.focus.id]);
  const continuationEdges = useMemo(() => {
    if (!graph || directEdges.length === 0) return [];
    const neighborKeys = new Set<string>();
    directEdges.forEach((edge) => {
      if (edge.sourceId !== props.focus.id) neighborKeys.add(`${edge.sourceType}:${edge.sourceId}`);
      if (edge.targetId !== props.focus.id) neighborKeys.add(`${edge.targetType}:${edge.targetId}`);
    });
    return graph.edges
      .filter((edge) => {
        if (isFocusEdge(edge, props.focus)) return false;
        return neighborKeys.has(`${edge.sourceType}:${edge.sourceId}`) || neighborKeys.has(`${edge.targetType}:${edge.targetId}`);
      })
      .sort(compareEdgesByUpdatedAt)
      .slice(0, 8);
  }, [directEdges, graph, props.focus.id, props.focus.type]);
  const flowEdges = useMemo(
    () => [...incomingEdges.slice(0, 3), ...outgoingEdges.slice(0, 3), ...continuationEdges.slice(0, 4)].slice(0, 8),
    [continuationEdges, incomingEdges, outgoingEdges]
  );

  useEffect(() => {
    if (!projectId) {
      setGraph(null);
      setStatus("缺少项目上下文");
      return;
    }
    let active = true;
    setStatus("正在读取创作脉络...");
    getJson<CreativeGraphProjectionDto>(`/api/projects/${projectId}/creative-graph`)
      .then((response) => {
        if (!active) return;
        setGraph(response);
        setStatus(response.summary.edgeCount > 0 ? "创作脉络已加载" : "暂无创作关系记录");
      })
      .catch((error) => {
        if (!active) return;
        setStatus(error instanceof Error ? error.message : "创作脉络读取失败");
      });
    return () => {
      active = false;
    };
  }, [projectId, nodeKey]);

  return (
    <section className={`creative-lineage-panel ${props.className ?? ""}`}>
      <div className="creative-lineage-header">
        <div>
          <strong>{props.title ?? "创作脉络"}</strong>
          <p>{status}</p>
        </div>
        <code>{shortGraphId(props.focus.id)}</code>
      </div>

      {graph ? (
        <div className="creative-lineage-metrics">
          <LineageMetric label="项目节点" value={graph.summary.nodeCount} />
          <LineageMetric label="直接关系" value={directEdges.length} />
          <LineageMetric label="上游" value={incomingEdges.length} />
          <LineageMetric label="下游" value={outgoingEdges.length} />
        </div>
      ) : null}

      {flowEdges.length > 0 ? (
        <div className="creative-lineage-flow" aria-label="创作关系流">
          {flowEdges.map((edge) => (
            <LineageFlowEdge
              edge={edge}
              focus={props.focus}
              key={edge.id}
              nodeMap={nodeMap}
            />
          ))}
        </div>
      ) : (
        <p className="creative-lineage-empty">
          {props.emptyDescription ?? "生成、审稿或改稿后，会显示当前节点的来源和后续关系。"}
        </p>
      )}

      {directEdges.length > 0 ? (
        <div className="creative-lineage-columns">
          <LineageEdgeList title="上游来源" edges={incomingEdges} focus={props.focus} nodeMap={nodeMap} emptyText="暂无上游来源。" />
          <LineageEdgeList title="下游去向" edges={outgoingEdges} focus={props.focus} nodeMap={nodeMap} emptyText="暂无下游去向。" />
        </div>
      ) : null}

      {continuationEdges.length > 0 ? (
        <LineageEdgeList
          title="相邻延展"
          edges={continuationEdges}
          focus={props.focus}
          nodeMap={nodeMap}
          emptyText=""
          mode="path"
        />
      ) : null}
    </section>
  );
}

function LineageMetric(props: { label: string; value: number }) {
  return (
    <div>
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function LineageFlowEdge(props: {
  edge: CreativeGraphEdgeDto;
  focus: CreativeLineageFocus;
  nodeMap: Map<string, CreativeGraphNodeDto>;
}) {
  return (
    <div className="creative-lineage-flow-row">
      <LineageNodePill id={props.edge.sourceId} type={props.edge.sourceType} focus={props.focus} nodeMap={props.nodeMap} />
      <span>{graphRelationLabel(props.edge.relationType)}</span>
      <LineageNodePill id={props.edge.targetId} type={props.edge.targetType} focus={props.focus} nodeMap={props.nodeMap} />
    </div>
  );
}

function LineageNodePill(props: {
  id: string;
  type: string;
  focus: CreativeLineageFocus;
  nodeMap: Map<string, CreativeGraphNodeDto>;
}) {
  const isFocus = props.id === props.focus.id && props.type === props.focus.type;
  const node = props.nodeMap.get(`${props.type}:${props.id}`);
  return (
    <span className={isFocus ? "creative-lineage-node focus" : "creative-lineage-node"}>
      <strong>{isFocus ? props.focus.label ?? graphNodeTypeLabel(props.type) : node?.label ?? graphNodeTypeLabel(props.type)}</strong>
      <code>{shortGraphId(props.id)}</code>
    </span>
  );
}

function LineageEdgeList(props: {
  title: string;
  edges: CreativeGraphEdgeDto[];
  focus: CreativeLineageFocus;
  nodeMap: Map<string, CreativeGraphNodeDto>;
  emptyText: string;
  mode?: "peer" | "path";
}) {
  return (
    <div className="creative-lineage-list">
      <strong>{props.title}</strong>
      {props.edges.length > 0 ? (
        <div className="queue-list compact">
          {props.edges.map((edge) => (
            <LineageEdgeRow edge={edge} focus={props.focus} key={edge.id} mode={props.mode ?? "peer"} nodeMap={props.nodeMap} />
          ))}
        </div>
      ) : props.emptyText ? (
        <p>{props.emptyText}</p>
      ) : null}
    </div>
  );
}

function LineageEdgeRow(props: {
  edge: CreativeGraphEdgeDto;
  focus: CreativeLineageFocus;
  mode: "peer" | "path";
  nodeMap: Map<string, CreativeGraphNodeDto>;
}) {
  const isIncoming = props.edge.targetId === props.focus.id && props.edge.targetType === props.focus.type;
  const peerType = isIncoming ? props.edge.sourceType : props.edge.targetType;
  const peerId = isIncoming ? props.edge.sourceId : props.edge.targetId;
  const peer = props.nodeMap.get(`${peerType}:${peerId}`);
  return (
    <div className="queue-row">
      <div>
        <strong>
          {props.mode === "path" ? graphRelationLabel(props.edge.relationType) : `${isIncoming ? "来源" : "去向"} · ${graphRelationLabel(props.edge.relationType)}`}
        </strong>
        <p>
          {props.mode === "path"
            ? `${graphNodeTypeLabel(props.edge.sourceType)} -> ${graphNodeTypeLabel(props.edge.targetType)}`
            : peer?.label ?? graphNodeTypeLabel(peerType)}
        </p>
      </div>
      <code>{props.mode === "path" ? `${shortGraphId(props.edge.sourceId)} -> ${shortGraphId(props.edge.targetId)}` : shortGraphId(peerId)}</code>
    </div>
  );
}

function buildNodeMap(nodes: CreativeGraphNodeDto[]) {
  return new Map(nodes.map((node) => [`${node.type}:${node.id}`, node]));
}

function isFocusEdge(edge: CreativeGraphEdgeDto, focus: CreativeLineageFocus) {
  return (edge.sourceType === focus.type && edge.sourceId === focus.id) || (edge.targetType === focus.type && edge.targetId === focus.id);
}

function compareEdgesByUpdatedAt(left: CreativeGraphEdgeDto, right: CreativeGraphEdgeDto) {
  return right.updatedAt.localeCompare(left.updatedAt);
}

function graphRelationLabel(relation: string) {
  const labels: Record<string, string> = {
    derived_from: "派生自",
    compiled_from: "编译自",
    generated_by: "生成自",
    produced: "产出",
    produced_asset: "产出资产",
    uses: "使用",
    uses_content_item: "使用素材",
    references: "引用",
    reviews: "审稿",
    reviewed_by: "审稿",
    improves: "改稿",
    selected_as: "选为来源",
    belongs_to: "归属",
    belongs_to_batch: "属于批次",
    has_step: "包含步骤"
  };
  return labels[relation] ?? relation;
}

function graphNodeTypeLabel(type: string) {
  const labels: Record<string, string> = {
    project: "项目",
    creative_detail_matrix: "细节矩阵",
    intent_session: "意图分析",
    tag_set: "标签集",
    prompt_artifact: "Prompt",
    generation_batch: "Batch",
    generation_job: "生成任务",
    asset: "资产",
    feedback: "反馈",
    evaluation_report: "审稿报告",
    improvement_plan: "改稿方案",
    character: "角色",
    content_item: "内容素材"
  };
  return labels[type] ?? type;
}

function shortGraphId(id: string) {
  return id.length > 12 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id;
}
