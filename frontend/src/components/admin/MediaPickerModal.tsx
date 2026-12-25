import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FolderInput,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  deleteMediaFile,
  formatMediaBytes,
  listMediaFiles,
  MediaFolderFilter,
  moveMediaFile,
  UploadedMediaItem,
} from '@/lib/mediaApi';

export type { UploadedMediaItem };

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string, publicId: string) => void;
  defaultFolder?: MediaFolderFilter;
}

const FOLDERS: Array<{ id: MediaFolderFilter; label: string }> = [
  { id: 'all', label: 'All Uploads' },
  { id: 'banners', label: 'Banners' },
  { id: 'products', label: 'Products' },
  { id: 'hero', label: 'Hero Slides' },
  { id: 'collections', label: 'Collections' },
  { id: 'categories', label: 'Categories' },
  { id: 'brands', label: 'Brands' },
  { id: 'general', label: 'General' },
  { id: 'root', label: 'Unsorted Root' },
];

export default function MediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  defaultFolder = 'all',
}: MediaPickerModalProps) {
  const [files, setFiles] = useState<UploadedMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeFolder, setActiveFolder] = useState<MediaFolderFilter>(defaultFolder);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await listMediaFiles();
      setFiles(loaded);
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveFolder(defaultFolder);
    void loadFiles();
  }, [isOpen, defaultFolder, loadFiles]);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const file of files) {
      map.set(file.folder, (map.get(file.folder) || 0) + 1);
    }
    return map;
  }, [files]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((file) => {
      if (activeFolder && activeFolder !== 'all' && file.folder !== activeFolder) {
        return false;
      }
      if (!q) return true;
      return (
        file.filename.toLowerCase().includes(q) ||
        file.publicId.toLowerCase().includes(q)
      );
    });
  }, [files, activeFolder, search]);

  const handleDelete = async (e: React.MouseEvent, file: UploadedMediaItem) => {
    e.stopPropagation();
    if (file.inUse) {
      toast.error(
        `Used by ${(file.usedBy || []).join(', ') || 'active item'} — detach or disable before deleting.`
      );
      return;
    }
    setBusyId(file.publicId);
    try {
      await deleteMediaFile(file.publicId, false);
      setFiles((prev) => prev.filter((item) => item.publicId !== file.publicId));
      toast.success(`Deleted ${file.filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete file');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveToBanners = async (e: React.MouseEvent, file: UploadedMediaItem) => {
    e.stopPropagation();
    setBusyId(file.publicId);
    try {
      const moved = await moveMediaFile(file.publicId, 'banners');
      toast.success(`Moved "${file.filename}" to uploads/${moved.folder}/`);
      await loadFiles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to move file');
    } finally {
      setBusyId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div onClick={onClose} className="fixed inset-0 bg-[#252525]/50 backdrop-blur-xs" />
      <div className="relative w-full max-w-4xl max-h-[85vh] bg-white border border-[#E9E9E9] rounded-[14px] shadow-2xl z-10 flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E9E9E9] bg-[#FAFAFA] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-[#B5122A]" />
            <div>
              <h3 className="text-sm font-extrabold text-[#252525]">
                Browse Showroom Uploads Folder
              </h3>
              <p className="text-[11px] text-[#666666]">
                Click any photo from <code className="font-mono">/uploads</code> to select it, or manage unused &amp; unsorted files
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[8px] text-[#666666] hover:bg-[#EEEEEE] hover:text-[#252525] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[#E9E9E9] space-y-3 bg-white">
          <div className="relative">
            <Search className="w-4 h-4 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename or path (e.g. iphone, banner, marshall, cat-laptops)..."
              className="w-full pl-9 pr-4 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FOLDERS.map((tab) => {
              const count =
                tab.id === 'all' ? files.length : folderCounts.get(tab.id || '') || 0;
              if (tab.id === 'root' && count === 0 && activeFolder !== 'root') {
                return null;
              }
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFolder(tab.id)}
                  className={`px-3 py-1.5 rounded-[7px] text-xs font-bold transition-colors cursor-pointer ${
                    activeFolder === tab.id
                      ? 'bg-[#B5122A] text-white'
                      : 'bg-[#F5F5F5] text-[#555555] hover:bg-[#EAEAEA]'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-[#F9F9F9]">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-xs text-[#666666] gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#B5122A]" />
              Loading uploads folder...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-xs text-[#666666] gap-2">
              <ImageIcon className="w-8 h-8 text-[#BBBBBB]" />
              No images matched in this folder.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {filtered.map((file) => {
                const isBusy = busyId === file.publicId;
                const canMoveToBanners =
                  file.folder === 'root' ||
                  (defaultFolder === 'banners' && file.folder === 'hero');
                return (
                  <div
                    key={file.publicId}
                    className="group relative rounded-[10px] border border-[#E5E5E5] bg-white p-2 text-left hover:border-[#B5122A] hover:shadow-md transition-all flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(file.url, file.publicId);
                        onClose();
                      }}
                      className="text-left cursor-pointer flex-1 flex flex-col"
                    >
                      <div className="relative aspect-square w-full rounded-[7px] bg-[#F7F7F7] flex items-center justify-center overflow-hidden p-1.5 mb-2">
                        <img
                          src={file.url}
                          alt={file.filename}
                          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                        />
                        {file.inUse && (
                          <span
                            title={`Used by: ${(file.usedBy || []).join(', ')}`}
                            className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E8F5EC] text-[#198754] border border-[#198754]/25 text-[9px] font-extrabold uppercase"
                          >
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            In Use
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-[#252525] truncate w-full">
                        {file.filename}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-[#858585] mt-0.5 w-full">
                        <span className="truncate font-mono">{file.folder}</span>
                        <span className="shrink-0">{formatMediaBytes(file.bytes)}</span>
                      </div>
                    </button>

                    <div className="mt-2 pt-1.5 border-t border-[#F1F1F1] flex items-center justify-between gap-1">
                      {canMoveToBanners ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => void handleMoveToBanners(e, file)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FFF1F2] text-[#B5122A] hover:bg-[#B5122A] hover:text-white text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                          title="Move into uploads/banners/"
                        >
                          <FolderInput className="w-3 h-3" />
                          Move to Banners
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#999999] truncate">
                          {file.inUse ? 'Active asset' : 'Unused'}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isBusy || Boolean(file.inUse)}
                        onClick={(e) => void handleDelete(e, file)}
                        title={
                          file.inUse
                            ? `Active in ${(file.usedBy || []).join(', ')}`
                            : 'Delete unused image from server'
                        }
                        className="p-1 rounded text-[#858585] hover:text-[#C62828] hover:bg-[#FDECEC] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
