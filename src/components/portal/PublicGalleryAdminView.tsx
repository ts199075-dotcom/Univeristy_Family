import React, { useEffect, useState } from 'react';
import { Globe, Plus, Trash2 } from 'lucide-react';
import { PublicGalleryItem } from '../../types/domain';
import { GALLERY_ALBUMS, INITIAL_PUBLIC_GALLERY } from '../../data/publicGallerySeed';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchPublicGallery,
  logActivity,
  makeId,
  publishToPublicGallery,
  removePublicGalleryItem,
} from '../../services/firestoreService';

export function PublicGalleryAdminView() {
  const { profile, isSecretary } = useAuth();
  const [items, setItems] = useState<PublicGalleryItem[]>([]);
  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState<string>('اللقاءات الأسبوعية');
  const [dateLabel, setDateLabel] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const load = async () => {
    const cloud = await fetchPublicGallery();
    setItems(cloud);
  };

  useEffect(() => {
    load();
  }, []);

  if (!isSecretary) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] text-center text-sm text-[#5C5057] dark:text-[#B5A7B0]">
        إدارة المعرض العام متاحة لأمين الخدمة فقط لضمان خصوصية صور الاجتماعات.
      </div>
    );
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !title.trim() || !url.trim()) return;
    setBusy(true);
    try {
      const id = makeId('pub');
      await publishToPublicGallery({
        id,
        title: title.trim(),
        album,
        ...(dateLabel.trim() ? { dateLabel: dateLabel.trim() } : {}),
        url: url.trim(),
        published: true,
        publishedBy: profile.uid,
        createdAt: new Date().toISOString(),
      });
      await logActivity({
        actorId: profile.uid,
        actorName: profile.fullName,
        action: `إضافة صورة إلى المعرض العام (${title.trim()})`,
        targetCollection: 'publicGallery',
        targetId: id,
      });
      setTitle('');
      setDateLabel('');
      setUrl('');
      setFeedback('تم نشر الصورة في المعرض العام.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2]">
          إدارة معرض «صور الاجتماع» العام
        </h1>
        <p className="text-xs text-[#5C5057] dark:text-[#B5A7B0] mt-1">
          تظهر هنا الصور المصرح بنشرها للزوار فقط، وتبقى ملفات الاجتماعات الخاصة محجوبة عن الجمهور.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handlePublish}
        className="bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">عنوان الصورة *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: لقاء الجمعة"
            className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">الألبوم *</label>
          <select
            value={album}
            onChange={(e) => setAlbum(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
          >
            {GALLERY_ALBUMS.filter((a) => a !== 'الكل').map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1">رابط الصورة *</label>
          <input
            type="text"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="/assets/..."
            dir="ltr"
            className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-left text-[#1A1419] dark:text-[#F8F5F2] focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#6D1D3A] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>نشر في المعرض</span>
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...items, ...INITIAL_PUBLIC_GALLERY].map((photo) => {
          const isCloud = items.some((x) => x.id === photo.id);
          return (
            <div
              key={photo.id}
              className="rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033] bg-white dark:bg-[#140F1A] overflow-hidden"
            >
              <img
                src={photo.url}
                alt={photo.title}
                referrerPolicy="no-referrer"
                className="w-full h-40 object-cover"
              />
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
                      await removePublicGalleryItem(photo.id);
                      await load();
                    }}
                    className="p-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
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
