export type PromptExportFormat = "json" | "markdown" | "provider_pack";

type PromptExportResponse = {
  format: PromptExportFormat;
  filename: string;
  mimeType: string;
  content: string;
  sizeBytes: number;
};

export async function downloadPromptArtifactExport(input: {
  projectId: string;
  promptArtifactId: string;
  format: PromptExportFormat;
}) {
  const params = new URLSearchParams({ format: input.format });
  const response = await fetch(`/api/projects/${input.projectId}/prompts/${input.promptArtifactId}/export?${params}`);
  const data = (await response.json().catch(() => ({}))) as Partial<PromptExportResponse> & { message?: string; error?: string };

  if (!response.ok) {
    throw new Error(data.message ?? data.error ?? `HTTP ${response.status}`);
  }

  if (!data.content || !data.filename || !data.mimeType) {
    throw new Error("导出响应缺少文件内容");
  }

  const blob = new Blob([data.content], { type: data.mimeType });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = data.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);

  return data as PromptExportResponse;
}

export function promptExportLabel(format: PromptExportFormat) {
  if (format === "markdown") return "Markdown";
  if (format === "provider_pack") return "模型包";
  return "JSON";
}
