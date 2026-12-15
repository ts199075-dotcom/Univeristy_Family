import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  variant = 'header',
}: {
  variant?: 'header' | 'subtle';
}) {
  const { canInstallNatively, isIOSInstallable, isInstalled, promptInstall } =
    usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canInstallNatively) {
      await promptInstall();
    } else {
      setShowInstructions(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="تثبيت التطبيق على جهازك"
        className={
          variant === 'header'
            ? 'btn-ghost-lift group inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer'
            : 'btn-ghost-lift group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-y-0.5" />
        <span className="hidden sm:inline">تثبيت التطبيق</span>
        <span className="sm:hidden">تثبيت</span>
      </button>

      {showInstructions && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="تثبيت تطبيق أسرة الجامعة"
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-3xl bg-[#FFFDF9] dark:bg-[#14101A] border border-amber-500/30 p-6 text-right shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#6D1D3A] text-amber-300 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h3 className="font-display-ar text-base font-bold text-[#1A1419] dark:text-white">
                  تثبيت تطبيق أسرة الجامعة
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/60 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOSInstallable ? (
              <div className="space-y-2.5 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                <p>لتثبيت التطبيق على iPhone أو iPad:</p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs">
                  <li className="flex items-center gap-1.5">
                    <span>١. اضغط على زر المشاركة</span>
                    <Share className="w-3.5 h-3.5 text-amber-600 inline" />
                    <span>في شريط Safari.</span>
                  </li>
                  <li>٢. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
                  <li>٣. اضغط «إضافة» ليظهر التطبيق بأيقونة أسرة الجامعة.</li>
                </ol>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                يمكنك تثبيت التطبيق مباشرة من قائمة المتصفح (أيقونة التثبيت في شريط العنوان أعلى المتصفح أو «إضافة إلى الشاشة الرئيسية») للعمل كتطبيق مستقل وسريع.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="w-full py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              تم، شكراً
            </button>
          </div>
        </div>
      )}
    </>
  );
}
