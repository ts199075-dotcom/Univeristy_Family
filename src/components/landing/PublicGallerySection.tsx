import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Expand, Image as ImageIcon, X } from 'lucide-react';
import { PublicGalleryItem } from '../../types/domain';
import { GALLERY_ALBUMS, INITIAL_PUBLIC_GALLERY } from '../../data/publicGallerySeed';
import { fetchPublicGallery } from '../../services/firestoreService';

export function PublicGallerySection() {
  const [selectedAlbum, setSelectedAlbum] = useState<string>('الكل');
  const [firestorePhotos, setFirestorePhotos] = useState<PublicGalleryItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetchPublicGallery().then((items) => {
      if (active && items.length > 0) {
        setFirestorePhotos(items);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const allPhotos = useMemo(() => {
    const existingIds = new Set(INITIAL_PUBLIC_GALLERY.map((p) => p.id));
    const extras = firestorePhotos.filter((p) => p.published && !existingIds.has(p.id));
    return [...extras, ...INITIAL_PUBLIC_GALLERY];
  }, [firestorePhotos]);

  const filteredPhotos = useMemo(() => {
    if (selectedAlbum === 'الكل') return allPhotos;
    return allPhotos.filter((item) => item.album === selectedAlbum);
  }, [allPhotos, selectedAlbum]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredPhotos.length
        );
      }
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + filteredPhotos.length) % filteredPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, filteredPhotos.length]);

  const currentPhoto =
    lightboxIndex !== null && filteredPhotos[lightboxIndex]
      ? filteredPhotos[lightboxIndex]
      : null;

  return (
    <section id="gallery" className="py-20 sm:py-28 bg-[#FAF8F5] dark:bg-[#09070C] border-t border-[#EAE2D8] dark:border-[#251A2B] transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-2">
              لحظات الشركة والمحبة
            </p>
            <h2 className="font-display-ar text-3xl sm:text-4xl font-extrabold text-[#1A1419] dark:text-white text-balance">
              صور الاجتماع
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#5C5057] dark:text-stone-400 max-w-xl">
              ذكريات حية من لقاءاتنا الأسبوعية، القداسات، الرحلات النيلية، وحفلات تخرج شباب أسرة الجامعة.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="تصنيف ألبومات صور الاجتماع"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F2ECE6] dark:bg-[#140F1A] rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033]"
          >
            {GALLERY_ALBUMS.map((album) => {
              const active = selectedAlbum === album;
              return (
                <button
                  key={album}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedAlbum(album);
                    setLightboxIndex(null);
                  }}
                  className={`btn-ghost-lift px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white shadow-sm'
                      : 'text-[#5C5057] dark:text-stone-400 hover:text-[#1A1419] dark:hover:text-white hover:bg-white dark:hover:bg-[#1F1729]'
                  }`}
                >
                  {album}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-[235px]">
          {filteredPhotos.map((photo, idx) => {
            const isFeatured = selectedAlbum === 'الكل' && (idx === 0 || idx === 5);
            const isFailed = failedUrls.has(photo.url);
            return (
              <motion.button
                key={photo.id}
                type="button"
                layout
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.25 }}
                onClick={() => setLightboxIndex(idx)}
                className={`card-elevated group relative overflow-hidden rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/45 dark:hover:border-amber-400/45 bg-[#F2ECE6] dark:bg-[#140F1A] text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-[#6D1D3A] ${
                  isFeatured ? 'sm:col-span-2 sm:row-span-2' : 'col-span-1 row-span-1'
                }`}
              >
                {isFailed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#F2ECE6] to-[#E6DDD4] dark:from-[#140F1A] dark:to-[#21172A] text-[#5C5057] dark:text-stone-400">
                    <ImageIcon className="w-8 h-8 mb-2 opacity-60" />
                    <span className="text-xs font-medium text-center">{photo.title}</span>
                  </div>
                ) : (
                  <img
                    src={photo.url}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedUrls((prev) => new Set(prev).add(photo.url))
                    }
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-[#12080E]/88 via-[#12080E]/22 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

                <div className="absolute top-3 left-3 w-8 h-8 rounded-lg bg-black/55 border border-white/20 text-white flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                  <Expand className="w-4 h-4" />
                </div>

                <div className="absolute bottom-0 inset-x-0 p-4 text-white">
                  <div className="text-[11px] text-amber-300 mb-1">
                    <span>{photo.album}</span>
                    {photo.dateLabel && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{photo.dateLabel}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-bold leading-snug line-clamp-1">
                    {photo.title}
                  </h3>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {currentPhoto && lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#09060C]/95 flex flex-col justify-between p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={currentPhoto.title}
          >
            <div className="flex items-center justify-between text-white">
              <div className="text-sm font-medium">
                <span className="font-mono-num tabular-nums text-amber-400">
                  {lightboxIndex + 1} / {filteredPhotos.length}
                </span>
                <span className="mx-2 text-white/40" aria-hidden="true">·</span>
                <span className="text-white/85">{currentPhoto.album}</span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="إغلاق العرض"
                className="btn-ghost-lift w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 flex items-center justify-center my-4 overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length
                  )
                }
                aria-label="الصورة السابقة"
                className="btn-ghost-lift absolute right-2 sm:right-6 z-10 w-11 h-11 rounded-xl bg-black/60 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              <motion.img
                key={currentPhoto.id}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                src={currentPhoto.url}
                alt={currentPhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] max-w-full object-contain rounded-xl"
              />

              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % filteredPhotos.length)
                }
                aria-label="الصورة التالية"
                className="btn-ghost-lift absolute left-2 sm:left-6 z-10 w-11 h-11 rounded-xl bg-black/60 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            </div>

            <div className="text-center text-white">
              <h3 className="text-base sm:text-lg font-bold">{currentPhoto.title}</h3>
              {currentPhoto.dateLabel && (
                <p className="text-xs text-white/70 mt-1">{currentPhoto.dateLabel}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
