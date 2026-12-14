import { Clock, LogOut, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';

export function PendingStatusPage({ onBackHome }: { onBackHome: () => void }) {
  const { profile, logout, refreshProfile } = useAuth();

  const isServant = profile?.role === 'servant';
  const status = profile?.status || 'pending';

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] flex flex-col items-center justify-center p-6 transition-colors duration-200">
      <div className="max-w-lg w-full flex justify-end mb-3">
        <ThemeToggle />
      </div>
      <div className="max-w-lg w-full bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-3xl p-8 text-center">
        {status === 'rejected' ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-6 h-6" />
            </div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-2">
              لم يتم اعتماد الطلب حالياً
            </h1>
            <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed mb-6">
              يرجى التواصل مباشرة مع أمين الخدمة في الكنيسة لمراجعة بياناتك.
            </p>
          </>
        ) : status === 'suspended' ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-2">
              تم إيقاف الحساب مؤقتاً
            </h1>
            <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed mb-6">
              يرجى مراجعة أمين الخدمة لإعادة تفعيل الحساب.
            </p>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#6D1D3A] dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-6 h-6" />
            </div>
            <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-3">
              طلبك قيد المراجعة
            </h1>
            {isServant ? (
              <p className="text-base text-[#3D3138] dark:text-stone-200 leading-relaxed whitespace-pre-line mb-6">
                {`شكراً لحضرتك يا أستاذ ${profile?.fullName || ''}.\nتم استلام طلبك بنجاح، انتظر قبولك من أمين الخدمة.`}
              </p>
            ) : (
              <p className="text-base text-[#3D3138] dark:text-stone-200 leading-relaxed whitespace-pre-line mb-6">
                {'شكراً ليك يا جميل ❤️\nطلب انضمامك وصلنا، انتظر قبولك من أمين خدمتك.'}
              </p>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => refreshProfile()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>تحديث حالة الحساب</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] text-xs font-semibold text-[#5C5057] dark:text-stone-200 hover:bg-[#F2ECE6] dark:hover:bg-[#1F1729] transition-colors cursor-pointer"
          >
            الصفحة الرئيسية
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}
