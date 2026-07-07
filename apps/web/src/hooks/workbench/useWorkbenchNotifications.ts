import { useRef, useState } from "react";

import type { GenerationJobDto, WorkbenchNotification } from "../../types";

export function useWorkbenchNotifications() {
  const [notifications, setNotifications] = useState<WorkbenchNotification[]>([]);
  const knownJobStatusesRef = useRef<Map<string, GenerationJobDto["status"]>>(new Map());

  function pushNotification(input: Omit<WorkbenchNotification, "id" | "createdAt">) {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `notification-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setNotifications((current) =>
      [
        {
          id,
          createdAt: new Date().toISOString(),
          ...input
        },
        ...current
      ].slice(0, 12)
    );
  }

  function pushJobNotifications(jobs: GenerationJobDto[]) {
    const known = knownJobStatusesRef.current;
    if (known.size === 0) {
      knownJobStatusesRef.current = new Map(jobs.map((job) => [job.id, job.status]));
      return;
    }

    for (const job of jobs) {
      const previous = known.get(job.id);
      if (previous && previous !== job.status) {
        if (job.status === "completed") {
          pushNotification({
            type: "success",
            title: "生成任务已完成",
            description: `${job.providerKey}/${job.modelKey} 已生成 ${job.resultAssetCount} 个资产。`
          });
        }
        if (job.status === "failed") {
          pushNotification({
            type: "error",
            title: "生成任务失败",
            description: job.errorMessage ?? `${job.providerKey}/${job.modelKey} 返回失败。`
          });
        }
        if (job.status === "cancelled") {
          pushNotification({
            type: "warning",
            title: "生成任务已取消",
            description: `${job.providerKey}/${job.modelKey} 已停止。`
          });
        }
      }
      known.set(job.id, job.status);
    }
  }

  function resetNotifications() {
    setNotifications([]);
  }

  function resetJobStatusMemory(jobs: GenerationJobDto[] = []) {
    knownJobStatusesRef.current = new Map(jobs.map((job) => [job.id, job.status]));
  }

  function dismissNotification(notificationId: string) {
    setNotifications((current) => current.filter((item) => item.id !== notificationId));
  }

  return {
    notifications,
    pushNotification,
    pushJobNotifications,
    resetNotifications,
    resetJobStatusMemory,
    dismissNotification
  };
}
