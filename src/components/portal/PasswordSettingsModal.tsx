import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export function PasswordSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { firebaseUser, hasPasswordProvider, hasGoogleProvider, setOrChangePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [useGoogleReauth, setUseGoogleReauth] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (newPassword.length < 6) {
      setError('يجب أن تكون كلمة المرور ٦ أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setSaving(true);
    try {
      await setOrChangePassword(
        newPassword,
        hasPasswordProvider && !useGoogleReauth ? currentPassword : undefined,
        useGoogleReauth
      );
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setUseGoogleReauth(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/wrong-password') || msg.includes('auth/invalid-credential')) {
        setError('كلمة المرور الحالية غير صحيحة.');
      } else if (msg.includes('auth/requires-recent-login')) {
        setError(
          hasGoogleProvider
            ? 'يرجى تفعيل خيار «التحقق عبر حساب Google» أدناه أو إعادة الدخول لتحديث كلمة المرور.'
            : 'يرجى تسجيل الخروج وإعادة الدخول أولاً لتحديث كلمة المرور.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إعدادات كلمة المرور"
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#6D1D3A] text-amber-300 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display-ar text-base font-bold text-[#1A1419] dark:text-white">
                {hasPasswordProvider ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور للحساب'}
              </h3>
              <p className="text-[11px] text-[#5C5057] dark:text-stone-400 font-mono-num" dir="ltr">
                {firebaseUser?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-700 dark:text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
              تم حفظ كلمة المرور بنجاح — يمكنك استخدامها الآن في تسجيل الدخول بالبريد الإلكتروني.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[#6D1D3A] text-white text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {hasPasswordProvider && hasGoogleProvider && (
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#32243A] text-xs text-[#1A1419] dark:text-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useGoogleReauth}
                  onChange={(e) => setUseGoogleReauth(e.target.checked)}
                  className="rounded accent-[#6D1D3A]"
                />
                <Mail className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400 shrink-0" />
                <span>التحقق عبر حساب Google بدلاً من كلمة المرور الحالية</span>
              </label>
            )}

            {hasPasswordProvider && !useGoogleReauth && (
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                  كلمة المرور الحالية *
                </label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-left text-[#1A1419] dark:text-white focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                كلمة المرور الجديدة *
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  dir="ltr"
                  placeholder="••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-left text-[#1A1419] dark:text-white focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-[#6D1D3A] dark:hover:text-amber-300 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                تأكيد كلمة المرور الجديدة *
              </label>
              <input
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                dir="ltr"
                placeholder="••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-left text-[#1A1419] dark:text-white focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ كلمة المرور'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
