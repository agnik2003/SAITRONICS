import { apiRequest } from '@/lib/api';
import type { UploadFolder } from '@/store/productStore';

export type MediaFolderFilter = 'all' | UploadFolder | 'root';

export interface UploadedMediaItem {
  filename: string;
  folder: string;
  publicId: string;
  url: string;
  bytes: number;
  updatedAt: string;
  inUse?: boolean;
  usedBy?: string[];
}

export async function listMediaFiles(
  folder?: MediaFolderFilter
): Promise<UploadedMediaItem[]> {
  const qs = folder && folder !== 'all' ? `?folder=${encodeURIComponent(folder)}` : '';
  const { data } = await apiRequest<{ files: UploadedMediaItem[] }>(`/admin/uploads${qs}`);
  return data.files || [];
}

export async function deleteMediaFile(
  publicId: string,
  force = false
): Promise<{ publicId: string; url: string; clearedActiveBanner: boolean }> {
  const { data } = await apiRequest<{
    publicId: string;
    url: string;
    clearedActiveBanner: boolean;
  }>('/admin/uploads', {
    method: 'DELETE',
    body: JSON.stringify({ publicId, force }),
  });
  return data;
}

export async function moveMediaFile(
  publicId: string,
  targetFolder: UploadFolder
): Promise<{
  oldUrl: string;
  newUrl: string;
  publicId: string;
  folder: UploadFolder;
  updatedReferences: boolean;
}> {
  const { data } = await apiRequest<{
    oldUrl: string;
    newUrl: string;
    publicId: string;
    folder: UploadFolder;
    updatedReferences: boolean;
  }>('/admin/uploads/move', {
    method: 'PATCH',
    body: JSON.stringify({ publicId, targetFolder }),
  });
  return data;
}

export async function cleanupMediaFolder(
  folder: UploadFolder | 'root' = 'banners'
): Promise<{ deletedCount: number; deletedPublicIds: string[]; freedBytes: number }> {
  const { data } = await apiRequest<{
    deletedCount: number;
    deletedPublicIds: string[];
    freedBytes: number;
  }>('/admin/uploads/cleanup', {
    method: 'POST',
    body: JSON.stringify({ folder }),
  });
  return data;
}

export function formatMediaBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
