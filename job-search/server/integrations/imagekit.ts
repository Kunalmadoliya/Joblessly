import "server-only";
import ImageKit, { NotFoundError } from "@imagekit/nodejs";
import { env, features } from "@/lib/env";

// Thin wrapper around the ImageKit SDK. No business rules here.

const g = globalThis as unknown as { __imagekit?: ImageKit };
function client() {
  g.__imagekit ??= new ImageKit({ privateKey: env().IMAGEKIT_PRIVATE_KEY });
  return g.__imagekit;
}

export const imagekitEnabled = () => features.imagekit();

export const IMAGEKIT_UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

/** One-time signature the browser uses to upload a file straight to ImageKit. Valid for 10 minutes. */
export function uploadSignature() {
  const expire = Math.floor(Date.now() / 1000) + 10 * 60;
  const { token, signature } = client().helper.getAuthenticationParameters(undefined, expire);
  return { publicKey: env().IMAGEKIT_PUBLIC_KEY, token, expire, signature };
}

export type StoredFile = { fileId: string; filePath: string; size: number; mime: string; isPrivate: boolean };

/** File details from ImageKit, or null if no such file. */
export async function getFile(fileId: string): Promise<StoredFile | null> {
  try {
    const f = await client().files.get(fileId);
    return { fileId, filePath: f.filePath ?? "", size: f.size ?? 0, mime: f.mime ?? "", isPrivate: f.isPrivateFile === true };
  } catch (err) {
    if (err instanceof NotFoundError) return null;
    throw err;
  }
}

/** Delete a file. Deleting a file that's already gone is not an error. */
export async function deleteFile(fileId: string) {
  try {
    await client().files.delete(fileId);
  } catch (err) {
    if (err instanceof NotFoundError) return;
    throw err;
  }
}

/** Download a private file through a signed URL that expires in 5 minutes. */
export async function downloadFile(filePath: string): Promise<Uint8Array> {
  const url = client().helper.buildSrc({ urlEndpoint: env().IMAGEKIT_URL_ENDPOINT, src: filePath, expiresIn: 300 });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ImageKit download failed with status ${res.status}.`);
  return new Uint8Array(await res.arrayBuffer());
}

export type ListedFile = { fileId: string; createdAt: Date };

/** Every file in a folder, oldest first, read in pages of 1000. */
export async function listFolder(folderPath: string): Promise<ListedFile[]> {
  const out: ListedFile[] = [];
  for (let skip = 0; ; skip += 1000) {
    const page = await client().assets.list({ path: folderPath, fileType: "all", limit: 1000, skip, sort: "ASC_CREATED" });
    for (const item of page) {
      if ("fileId" in item && item.fileId) out.push({ fileId: item.fileId, createdAt: new Date(item.createdAt ?? 0) });
    }
    if (page.length < 1000) return out;
  }
}

/** Delete a folder and everything in it. Deleting a folder that's already gone is not an error. */
export async function deleteFolder(folderPath: string) {
  try {
    await client().folders.delete({ folderPath });
  } catch (err) {
    if (err instanceof NotFoundError) return;
    throw err;
  }
}
