import React, { useEffect, useRef, useState } from 'react';
import { Globe, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { PublicGalleryItem } from '../../types/domain';
import { GALLERY_ALBUMS, INITIAL_PUBLIC_GALLERY } from '../../data/publicGallerySeed';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchPublicGallery,
  logActivity,
  makeId,
  publishToPublicGallery,
  removePublicGalleryItem,
  uploadPublicGalleryImage,
} from '../../services/firestoreService';

export function PublicGalleryAdminView() {
  const { profile, isSecretary } = useAuth();
  const [items, setItems] = useState<PublicGalleryItem[]>([]);
  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState<string>('اللقاءات الأسبوعية');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    try {
      const cloud = await fetchPublicGallery();
      setItems(cloud);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل صور المعرض.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isSecretary) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
        إدارة المعرض العام متاحة لأمين الخدمة فقط لضمان خصوصية صور الاجتماعات.
      </div>
    );
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP, GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('حجم الصورة يتجاوز الحد الأقصى المسموح (20 ميجابايت).');
      e.target.value = '';
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!profile || !title.trim()) return;
    if (!selectedFile) {
      setError('يرجى اختيار صورة من الجهاز أو الهاتف أولاً.');
      return;
    }

    setBusy(true);
    setUploadPct(5);
    try {
      const id = makeId('pub');
      const { url } = await uploadPublicGalleryImage(id, selectedFile, (pct) => {
        setUploadPct(pct);
      });

      await publishToPublicGallery({
        id,
        title: title.trim(),
        album,
        url,
        published: true,
        publishedBy: profile.uid,
        createdAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `رفع ونشر صورة في المعرض العام (${title.trim()})`,
        targetCollection: 'publicGallery',
        targetId: id,
      });
      setTitle('');
      clearSelectedFile();
      setFeedback('تم رفع ونشر الصورة في المعرض العام بنجاح.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الصورة. يرجى المحاولة مرة أخرى.');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
          إدارة معرض «صور الاجتماع» العام
        </h1>
        <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
          ارفع الصور مباشرة من جهازك أو هاتفك لتظهر في معرض صور الاجتماع العام.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form
        onSubmit={handlePublish}
        className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
              عنوان الصورة *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: لقاء الجمعة"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
              الألبوم *
            </label>
            <select
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
            >
              {GALLERY_ALBUMS.filter((a) => a !== 'الكل').map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">
              رفع الصورة من الجهاز أو الهاتف *
            </label>
            <label className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-xl border border-dashed border-[#6D1D3A]/60 dark:border-amber-400/50 bg-[#FAF8F5] dark:bg-[#1B1422] hover:border-[#6D1D3A] dark:hover:border-amber-400 text-xs font-semibold text-[#6D1D3A] dark:text-amber-300 cursor-pointer transition-colors">
              <ImagePlus className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {selectedFile ? selectedFile.name : 'اختر صورة من الجهاز أو الهاتف'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {previewUrl && selectedFile && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033]">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={previewUrl}
                alt={selectedFile.name}
                className="w-16 h-16 rounded-xl object-cover border border-[#DFD5CA] dark:border-[#382843] shrink-0"
              />
              <div className="min-w-0 text-xs">
                <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">
                  {selectedFile.name}
                </div>
                <div className="text-[11px] font-mono-num text-[#5C5057] dark:text-[#B5A7B0] mt-0.5">
                  {Math.max(1, Math.round(selectedFile.size / 1024))} ك.ب
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelectedFile}
              className="p-2 rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              title="إزالة الصورة المحددة"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          {uploadPct !== null ? (
            <div className="text-xs font-mono-num text-[#6D1D3A] dark:text-amber-300">
              جاري رفع الصورة: {uploadPct}%
            </div>
          ) : (
            <span className="text-[11px] text-[#5C5057] dark:text-[#B5A7B0]">
              الصيغ المدعومة: JPG, PNG, WEBP, GIF
            </span>
          )}
          <button
            type="submit"
            disabled={busy || !selectedFile}
            className="btn-luxury group inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] disabled:opacity-60 dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 transition-transform duration-200 group-hover:rotate-90" />
            <span>{busy ? 'جاري الرفع والنشر...' : 'رفع ونشر في المعرض'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...items, ...INITIAL_PUBLIC_GALLERY].map((photo) => {
          const isCloud = items.some((x) => x.id === photo.id);
          return (
            <div
              key={photo.id}
              className="card-elevated group rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033] bg-white dark:bg-[#140F1A] overflow-hidden"
            >
              <div className="overflow-hidden">
                <img
                  src={photo.url}
                  alt={photo.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-40 object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#1A1419] dark:text-[#F8F5F2] truncate">{photo.title}</div>
                  <div className="text-[11px] text-[#B45309] dark:text-[#FBBF24] flex items-center gap-1 mt-0.5">
                    <Globe className="w-3 h-3" />
                    <span>{photo.album}</span>
                  </div>
                </div>
                {isCloud && (
                  <button
                    type="button"
                    onClick={async () => {
                      setError('');
                      try {
                        await removePublicGalleryItem(photo.id);
                        setFeedback('تم إزالة الصورة من المعرض العام.');
                        await load();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'تعذر إزالة الصورة.');
                      }
                    }}
                    className="btn-ghost-lift p-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                    title="إزالة من المعرض العام"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
