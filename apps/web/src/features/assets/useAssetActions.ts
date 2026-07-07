import type { Dispatch, SetStateAction } from "react";

import { deleteJson, patchJson, postJson } from "../../api/http";
import type { AssetDto, AssetPurgeScanDto } from "../../types";
import { upsertById } from "../../utils";

type SetState<T> = Dispatch<SetStateAction<T>>;

export function useAssetActions(input: {
  confirmedAssetId: string | null;
  setGeneratedAssets: SetState<AssetDto[]>;
  setProjectAssets: SetState<AssetDto[]>;
  setConfirmedAssetId: SetState<string | null>;
  setLoading: SetState<boolean>;
  setStatus: SetState<string>;
}) {
  async function confirmDraftAsset(assetId: string) {
    input.setLoading(true);
    input.setStatus("正在确认草图资产...");

    try {
      const asset = await postJson<AssetDto>(`/api/assets/${assetId}/confirm`, {
        confirmationSummary: "用户在工作台确认草图/意向图"
      });
      applyAssetUpdate(asset);
      input.setConfirmedAssetId(asset.id);
      input.setStatus("草图已确认，可以优化为高清 Prompt");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "草图确认失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function toggleAssetFavorite(asset: AssetDto) {
    input.setLoading(true);
    input.setStatus(asset.isFavorite ? "正在取消收藏资产..." : "正在收藏资产...");

    try {
      const updated = await patchJson<AssetDto>(`/api/assets/${asset.id}/favorite`, {
        isFavorite: !asset.isFavorite
      });
      applyAssetUpdate(updated);
      input.setStatus(updated.isFavorite ? "资产已收藏" : "资产已取消收藏");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "资产收藏状态更新失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function archiveAsset(assetId: string) {
    input.setLoading(true);
    input.setStatus("正在归档资产...");

    try {
      const updated = await postJson<AssetDto>(`/api/assets/${assetId}/archive`, {
        archiveSummary: "用户在工作台归档资产"
      });
      applyAssetUpdate(updated);
      input.setStatus("资产已归档，可随时恢复");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "资产归档失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function restoreAsset(assetId: string) {
    input.setLoading(true);
    input.setStatus("正在恢复资产...");

    try {
      const updated = await postJson<AssetDto>(`/api/assets/${assetId}/restore`, {
        restoreSummary: "用户在工作台恢复资产"
      });
      applyAssetUpdate(updated);
      input.setStatus("资产已恢复");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "资产恢复失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function deleteAsset(assetId: string) {
    input.setLoading(true);
    input.setStatus("正在删除资产...");

    try {
      const deleted = await deleteJson<AssetDto>(`/api/assets/${assetId}`, {
        deleteSummary: "用户在工作台删除资产"
      });
      applyAssetUpdate(deleted);
      if (input.confirmedAssetId === assetId) input.setConfirmedAssetId(null);
      input.setStatus("资产已删除");
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "资产删除失败");
    } finally {
      input.setLoading(false);
    }
  }

  async function scanDeletedAssetObjects() {
    input.setLoading(true);
    input.setStatus("正在扫描已删除资产对象...");

    try {
      const result = await postJson<AssetPurgeScanDto>("/api/maintenance/assets/purge-deleted", {
        dryRun: true,
        olderThanDays: 0,
        limit: 50
      });
      input.setStatus(
        result.candidates > 0
          ? `发现 ${result.candidates} 个已删除资产对象可清理，实际清理请运行维护脚本。`
          : "没有发现需要清理的已删除资产对象。"
      );
    } catch (error) {
      input.setStatus(error instanceof Error ? error.message : "已删除资产扫描失败");
    } finally {
      input.setLoading(false);
    }
  }

  function applyAssetUpdate(asset: AssetDto) {
    const update = (items: AssetDto[]) =>
      asset.status === "deleted"
        ? items.filter((item) => item.id !== asset.id)
        : upsertById([asset, ...items.filter((item) => item.id !== asset.id)]);

    input.setGeneratedAssets(update);
    input.setProjectAssets(update);
  }

  return {
    confirmDraftAsset,
    toggleAssetFavorite,
    archiveAsset,
    restoreAsset,
    deleteAsset,
    scanDeletedAssetObjects
  };
}
