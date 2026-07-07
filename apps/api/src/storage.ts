import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";

export interface PersistedObject {
  storageProvider: "local" | "s3";
  bucket?: string;
  key: string;
  uri: string;
  publicUrl?: string;
  mimeType: string;
  fileSizeBytes: number;
  checksum: string;
  metadata: Record<string, unknown>;
}

export interface StorageAssetRef {
  uri: string;
  mimeType?: string | null;
  metadata?: Record<string, unknown>;
}

export interface StoredAssetDeleteResult {
  deleted: boolean;
  skipped: boolean;
  provider: "local" | "s3" | "external" | "unknown";
  key?: string;
  reason?: string;
}

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

export async function persistGeneratedAsset(input: {
  projectId: string;
  generationJobId: string;
  promptArtifactId: string;
  sourceUri: string;
  mimeType: string;
  metadata?: Record<string, unknown>;
}): Promise<PersistedObject> {
  if (input.sourceUri.startsWith("data:")) {
    const parsed = parseDataUri(input.sourceUri);
    return putObject({
      projectId: input.projectId,
      generationJobId: input.generationJobId,
      promptArtifactId: input.promptArtifactId,
      body: parsed.body,
      mimeType: parsed.mimeType || input.mimeType,
      extension: extensionFromMimeType(parsed.mimeType || input.mimeType),
      metadata: input.metadata
    });
  }

  if (isHttpUrl(input.sourceUri) && process.env.ASSET_COPY_REMOTE_URLS === "true") {
    const response = await fetch(input.sourceUri);
    if (!response.ok) {
      throw new StorageError(`Failed to copy remote asset: HTTP ${response.status}.`);
    }

    const mimeType = response.headers.get("content-type") || input.mimeType || "application/octet-stream";
    const body = Buffer.from(await response.arrayBuffer());
    return putObject({
      projectId: input.projectId,
      generationJobId: input.generationJobId,
      promptArtifactId: input.promptArtifactId,
      body,
      mimeType,
      extension: extensionFromMimeType(mimeType),
      metadata: {
        ...input.metadata,
        sourceUri: input.sourceUri
      }
    });
  }

  const checksum = createHash("sha256").update(input.sourceUri).digest("hex");
  return {
    storageProvider: "local",
    key: input.sourceUri,
    uri: input.sourceUri,
    mimeType: input.mimeType,
    fileSizeBytes: 0,
    checksum,
    metadata: {
      ...input.metadata,
      externalUri: true
    }
  };
}

export async function readStoredAsset(asset: StorageAssetRef) {
  const metadata = asset.metadata ?? {};
  const provider = metadata.storageProvider;
  const key = typeof metadata.storageKey === "string" ? metadata.storageKey : undefined;

  if (!key) {
    if (isHttpUrl(asset.uri)) {
      const response = await fetch(asset.uri);
      if (!response.ok) throw new StorageError(`Remote asset fetch failed with HTTP ${response.status}.`);
      return {
        body: response.body,
        mimeType: response.headers.get("content-type") || asset.mimeType || "application/octet-stream"
      };
    }

    throw new StorageError("Asset does not include a readable storage key.");
  }

  if (provider === "s3") {
    const storage = getStorageConfig();
    if (storage.driver !== "s3") {
      throw new StorageError("Asset was stored in S3/R2, but current storage driver is not S3.");
    }
    const s3 = createS3Client(storage);
    const response = await s3.send(
      new GetObjectCommand({
        Bucket: storage.bucket,
        Key: key
      })
    );

    return {
      body: response.Body && "transformToWebStream" in response.Body ? response.Body.transformToWebStream() : response.Body,
      mimeType: response.ContentType || asset.mimeType || "application/octet-stream"
    };
  }

  const localPath = resolveLocalAssetPath(key);
  if (!existsSync(localPath)) throw new StorageError("Local asset file was not found.");

  return {
    body: Readable.toWeb(createReadStream(localPath)),
    mimeType: asset.mimeType || "application/octet-stream"
  };
}

export function makeAssetResponseUri(asset: { id: string; uri: string; metadata: Record<string, unknown> }) {
  if (asset.metadata.storageProvider === "local" || asset.uri.startsWith("s3://")) {
    return `/api/assets/${asset.id}/content`;
  }

  return asset.uri;
}

export async function deleteStoredAssetObject(asset: StorageAssetRef): Promise<StoredAssetDeleteResult> {
  const metadata = asset.metadata ?? {};
  const provider = metadata.storageProvider;
  const key = typeof metadata.storageKey === "string" ? metadata.storageKey : undefined;

  if (!key) {
    return {
      deleted: false,
      skipped: true,
      provider: isHttpUrl(asset.uri) ? "external" : "unknown",
      reason: "missing_storage_key"
    };
  }

  if (provider === "s3") {
    const storage = getStorageConfig();
    if (storage.driver !== "s3") {
      return {
        deleted: false,
        skipped: true,
        provider: "s3",
        key,
        reason: "storage_driver_not_s3"
      };
    }

    const s3 = createS3Client(storage);
    await s3.send(
      new DeleteObjectCommand({
        Bucket: storage.bucket,
        Key: key
      })
    );

    return {
      deleted: true,
      skipped: false,
      provider: "s3",
      key
    };
  }

  const localPath = resolveLocalAssetPath(key);
  if (!existsSync(localPath)) {
    return {
      deleted: false,
      skipped: true,
      provider: "local",
      key,
      reason: "object_not_found"
    };
  }

  rmSync(localPath, { force: true });
  return {
    deleted: true,
    skipped: false,
    provider: "local",
    key
  };
}

export class StorageError extends Error {
  statusCode = 502;
  code = "storage_error";
}

async function putObject(input: {
  projectId: string;
  generationJobId: string;
  promptArtifactId: string;
  body: Buffer;
  mimeType: string;
  extension: string;
  metadata?: Record<string, unknown>;
}): Promise<PersistedObject> {
  const storage = getStorageConfig();
  const checksum = createHash("sha256").update(input.body).digest("hex");
  const key = [
    "projects",
    input.projectId,
    "generations",
    input.generationJobId,
    `${Date.now()}-${checksum.slice(0, 16)}.${input.extension}`
  ].join("/");

  if (storage.driver === "s3") {
    const s3 = createS3Client(storage);
    await ensureBucket(s3, storage);
    await s3.send(
      new PutObjectCommand({
        Bucket: storage.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.mimeType,
        Metadata: {
          projectId: input.projectId,
          generationJobId: input.generationJobId,
          promptArtifactId: input.promptArtifactId,
          checksum
        }
      })
    );

    const publicUrl = storage.publicBaseUrl ? `${storage.publicBaseUrl.replace(/\/+$/, "")}/${key}` : undefined;
    return {
      storageProvider: "s3",
      bucket: storage.bucket,
      key,
      uri: publicUrl ?? `s3://${storage.bucket}/${key}`,
      publicUrl,
      mimeType: input.mimeType,
      fileSizeBytes: input.body.byteLength,
      checksum,
      metadata: buildObjectMetadata("s3", key, input.metadata, {
        bucket: storage.bucket,
        publicUrl
      })
    };
  }

  const localPath = resolveLocalAssetPath(key);
  mkdirSync(dirname(localPath), { recursive: true });
  writeFileSync(localPath, input.body);

  return {
    storageProvider: "local",
    key,
    uri: `local://${key}`,
    mimeType: input.mimeType,
    fileSizeBytes: input.body.byteLength,
    checksum,
    metadata: buildObjectMetadata("local", key, input.metadata, {
      localPath
    })
  };
}

function getStorageConfig() {
  const driver = (process.env.ASSET_STORAGE_DRIVER || inferStorageDriver()).toLowerCase();
  const bucket = process.env.S3_BUCKET || process.env.R2_BUCKET || "rdgcs-assets";

  if (driver === "s3" || driver === "r2") {
    const endpoint =
      process.env.S3_ENDPOINT ||
      process.env.R2_ENDPOINT ||
      (process.env.R2_ACCOUNT_ID
        ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
        : undefined);
    const accessKeyId = process.env.S3_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY;

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new StorageError("S3/R2 storage is selected but endpoint or credentials are missing.");
    }

    return {
      driver: "s3" as const,
      endpoint,
      region: process.env.S3_REGION || process.env.R2_REGION || "auto",
      bucket,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL || process.env.R2_PUBLIC_BASE_URL
    };
  }

  return {
    driver: "local" as const,
    bucket,
    rootDir: process.env.ASSET_LOCAL_DIR || resolve(repoRoot, "storage/assets")
  };
}

function createS3Client(storage: ReturnType<typeof getStorageConfig> & { driver: "s3" }) {
  return new S3Client({
    region: storage.region,
    endpoint: storage.endpoint,
    forcePathStyle: storage.forcePathStyle,
    credentials: {
      accessKeyId: storage.accessKeyId,
      secretAccessKey: storage.secretAccessKey
    }
  });
}

async function ensureBucket(s3: S3Client, storage: ReturnType<typeof getStorageConfig> & { driver: "s3" }) {
  if (process.env.S3_AUTO_CREATE_BUCKET !== "true") return;

  try {
    await s3.send(new HeadBucketCommand({ Bucket: storage.bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: storage.bucket }));
  }
}

function inferStorageDriver() {
  if (process.env.S3_ENDPOINT || process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) return "s3";
  return "local";
}

function parseDataUri(uri: string) {
  const match = uri.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!match) throw new StorageError("Generated asset data URI is invalid.");
  const mimeType = match[1] || "application/octet-stream";
  const isBase64 = Boolean(match[2]);
  const raw = match[3] ?? "";

  return {
    mimeType,
    body: isBase64 ? Buffer.from(raw, "base64") : Buffer.from(decodeURIComponent(raw), "utf8")
  };
}

function resolveLocalAssetPath(key: string) {
  const storage = getStorageConfig();
  const rootDir = storage.driver === "local" ? storage.rootDir : process.env.ASSET_LOCAL_DIR || resolve(repoRoot, "storage/assets");
  const localPath = resolve(rootDir, key);
  if (!localPath.startsWith(resolve(rootDir))) {
    throw new StorageError("Asset key resolves outside the storage directory.");
  }
  return localPath;
}

function buildObjectMetadata(
  storageProvider: "local" | "s3",
  key: string,
  metadata: Record<string, unknown> | undefined,
  extra: Record<string, unknown>
) {
  return {
    ...metadata,
    ...extra,
    storageProvider,
    storageKey: key,
    storedAt: new Date().toISOString()
  };
}

function extensionFromMimeType(mimeType: string) {
  const normalized = mimeType.split(";")[0]?.toLowerCase();
  if (normalized === "image/jpeg") return "jpg";
  if (normalized === "image/webp") return "webp";
  if (normalized === "image/png") return "png";
  if (normalized === "video/mp4") return "mp4";
  if (normalized === "application/json") return "json";
  return "bin";
}

function isHttpUrl(value: string) {
  return value.startsWith("http://") || value.startsWith("https://");
}
