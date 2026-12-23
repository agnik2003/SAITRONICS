import { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Image as ImageIcon, Loader2, Search, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

export interface UploadedMediaItem {
  filename: string;
  folder: string;
  publicId: string;
  url: string;
  bytes: number;
  updatedAt: string;
}

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string, publicId: string) => void;
  defaultFolder?: 'all' | 'products' | 'hero' | 'collections' | 'categories' | 'brands' | 'general';
}

const FOLDERS: Array<{ id: MediaPickerModalProps['defaultFolder']; label: string }> = [
  { id: 'all', label: 'All Uploads' },
  { id: 'products', label: 'Products' },
  { id: 'hero', label: 'Hero' },
  { id: 'collections', label: 'Collections' },
  { id: 'categories', label: 'Categories' },
  { id: 'brands', label: 'Brands' },
  { id: 'general', label: 'General' },
];

export default function MediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  defaultFolder = 'all',
}: MediaPickerModalProps) {
  const [files, setFiles] = useState<UploadedMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeFolder, setActiveFolder] = useState<MediaPickerModalProps['defaultFolder']>(defaultFolder);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveFolder(defaultFolder);
    let active = true;
    setLoading(true);
    apiRequest<{ files: UploadedMediaItem[] }>('/admin/uploads')
      .then(({ data }) => {
        if (active) setFiles(data.files || []);
      })
      .catch(() => {
        if (active) setFiles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, defaultFolder]);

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
                Click any stored photo from <code className="font-mono">/uploads</code> to use it immediately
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
              placeholder="Search image filename or model (e.g. iphone, marshall, cat-laptops)..."
              className="w-full pl-9 pr-4 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FOLDERS.map((tab) => (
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
                {tab.label}
              </button>
            ))}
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
              {filtered.map((file) => (
                <button
                  key={file.publicId}
                  type="button"
                  onClick={() => {
                    onSelect(file.url, file.publicId);
                    onClose();
                  }}
                  className="group rounded-[10px] border border-[#E5E5E5] bg-white p-2 text-left hover:border-[#B5122A] hover:shadow-md transition-all cursor-pointer flex flex-col"
                >
                  <div className="aspect-square rounded-[7px] bg-[#F7F7F7] flex items-center justify-center overflow-hidden p-1.5 mb-2">
                    <img
                      src={file.url}
                      alt={file.filename}
                      className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <p className="text-[11px] font-bold text-[#252525] truncate">{file.filename}</p>
                  <p className="text-[10px] text-[#858585] truncate">{file.publicId}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
