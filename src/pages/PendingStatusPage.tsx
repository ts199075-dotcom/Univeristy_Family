import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, LogOut, MailCheck, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { AcademicAndCareerFields } from '../components/common/AcademicAndCareerFields';
import {
  EGYPTIAN_FACULTIES,
  EGYPTIAN_UNIVERSITIES,
  OTHER_OPTION,
  resolveCustomSelectValue,
  splitSelectAndCustomValue,
  STUDY_YEAR_OPTIONS,
} from '../data/egyptianUniversities';
import { calculateAgeFromBirthday } from '../utils/birthdayLogic';

export function PendingStatusPage({ onBackHome }: { onBackHome: () => void }) {
  const {
    firebaseUser,
    profile,
    privateInfo,
    logout,
    refreshProfile,
    updatePendingProfile,
    resendVerificationEmail,
  } = useAuth();

  const isServant = profile?.role === 'servant';
  const status = profile?.status || 'pending';
  const isUnverifiedBootstrap = Boolean(
    firebaseUser &&
      firebaseUser.email?.toLowerCase() === 'ts199075@gmail.com' &&
      !firebaseUser.emailVerified
  );

  const needsProfileCompletion = Boolean(
    firebaseUser &&
      !isUnverifiedBootstrap &&
      (!profile ||
        (status === 'pending' &&
          (!privateInfo?.birthday ||
            !privateInfo?.phone ||
            (!isServant && (!profile.university || !profile.college)))))
  );

  const [editingDetails, setEditingDetails] = useState(false);
  const [phone, setPhone] = useState('');
  const [roleChoice, setRoleChoice] = useState<'student' | 'graduate' | 'servant'>('student');
  const [birthday, setBirthday] = useState('');
  const [universitySelect, setUniversitySelect] = useState('');
  const [universityCustom, setUniversityCustom] = useState('');
  const [collegeSelect, setCollegeSelect] = useState('');
  const [collegeCustom, setCollegeCustom] = useState('');
  const [studyYear, setStudyYear] = useState<string>(STUDY_YEAR_OPTIONS[0]);
  const [graduationYear, setGraduationYear] = useState('خريج 2025');
  const [jobTitle, setJobTitle] = useState('');
  const [confessionFather, setConfessionFather] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!profile) return;
    setPhone(privateInfo?.phone || '');
    setRoleChoice(
      profile.role === 'servant' || profile.role === 'graduate' ? profile.role : 'student'
    );
    setBirthday(privateInfo?.birthday || '');
    const uni = splitSelectAndCustomValue(profile.university, EGYPTIAN_UNIVERSITIES);
    setUniversitySelect(uni.selected);
    setUniversityCustom(uni.custom);
    const col = splitSelectAndCustomValue(profile.college, EGYPTIAN_FACULTIES);
    setCollegeSelect(col.selected);
    setCollegeCustom(col.custom);
    setStudyYear(profile.studyYear || STUDY_YEAR_OPTIONS[0]);
    setGraduationYear(profile.academicYear || 'خريج 2025');
    setJobTitle(privateInfo?.jobTitle || '');
    setConfessionFather(privateInfo?.confessionFather || '');
  }, [profile, privateInfo]);

  const handleSaveCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setMsg('');
    const university = resolveCustomSelectValue(universitySelect, universityCustom);
    const college = resolveCustomSelectValue(collegeSelect, collegeCustom);
    const age = calculateAgeFromBirthday(birthday);
    if (!phone.trim() || !birthday || age === undefined) {
      setErrMsg('يرجى إدخال رقم الهاتف وتاريخ الميلاد بشكل صحيح.');
      return;
    }
    if (roleChoice !== 'servant' && (!university || !college)) {
      setErrMsg('يرجى اختيار الجامعة والكلية (أو كتابتهما عند اختيار أخرى).');
      return;
    }
    if (roleChoice === 'graduate' && (!graduationYear.trim() || !jobTitle.trim() || jobTitle.trim() === OTHER_OPTION)) {
      setErrMsg('يرجى كتابة سنة التخرج واختيار الوظيفة الحالية (أو كتابتها عند اختيار أخرى).');
      return;
    }
    setSaving(true);
    try {
      const cleanJob = jobTitle.trim() === OTHER_OPTION ? '' : jobTitle.trim();
      await updatePendingProfile({
        fullName: firebaseUser?.displayName || undefined,
        phone,
        category: roleChoice,
        academicYear: roleChoice === 'student' ? studyYear : graduationYear,
        university: roleChoice === 'servant' ? undefined : university,
        college: roleChoice === 'servant' ? undefined : college,
        studyYear: roleChoice === 'student' ? studyYear : undefined,
        jobTitle: roleChoice === 'graduate' || roleChoice === 'servant' ? cleanJob : undefined,
        birthday,
        confessionFather,
      });
      setEditingDetails(false);
      setMsg('تم حفظ بياناتك وحساب عمرك وإرسالها لمراجعة أمين الخدمة.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر حفظ البيانات.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] flex flex-col items-center justify-center p-6 transition-colors duration-200">
      <div className="max-w-2xl w-full flex justify-end mb-3">
        <ThemeToggle />
      </div>
      <div className="max-w-2xl w-full bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="text-center">
          {isUnverifiedBootstrap ? (
            <>
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                <MailCheck className="w-6 h-6" />
              </div>
              <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-2">
                تأكيد البريد الإلكتروني لأمين الخدمة
              </h1>
              <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed mb-4">
                للحماية والأمان، يتطلب تفعيل حساب أمين الخدمة تأكيد البريد الإلكتروني ts199075@gmail.com أو تسجيل الدخول عبر Google مرة واحدة لتفعيله تلقائياً.
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail();
                    setMsg('تم إرسال رابط التفعيل إلى بريدك الإلكتروني. بعد التأكيد اضغط «تحديث حالة الحساب».');
                  } catch (err) {
                    setErrMsg(err instanceof Error ? err.message : 'تعذر إرسال رابط التفعيل.');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#09070C] text-xs font-bold cursor-pointer"
              >
                إرسال رابط تأكيد البريد
              </button>
            </>
          ) : status === 'rejected' ? (
            <>
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
                <XCircle className="w-6 h-6" />
              </div>
              <h1 className="font-display-ar text-2xl font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-2">
                لم يتم اعتماد الطلب حالياً
              </h1>
              <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed">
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
              <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed">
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
                <p className="text-base text-[#3D3138] dark:text-stone-200 leading-relaxed whitespace-pre-line">
                  {`شكراً لحضرتك يا أستاذ ${profile?.fullName || ''}.\nتم استلام طلبك بنجاح، انتظر قبولك من أمين الخدمة.`}
                </p>
              ) : (
                <p className="text-base text-[#3D3138] dark:text-stone-200 leading-relaxed whitespace-pre-line">
                  {'شكراً ليك يا جميل ❤️\nطلب انضمامك وصلنا، انتظر قبولك من أمين خدمتك.'}
                </p>
              )}
            </>
          )}
        </div>

        {msg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}
        {errMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
            {errMsg}
          </div>
        )}

        {/* Profile Completion Form (especially helpful after Google Sign-In) */}
        {!isUnverifiedBootstrap && status === 'pending' && (needsProfileCompletion || editingDetails) && (
          <form
            onSubmit={handleSaveCompletion}
            className="p-5 rounded-2xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#DFD5CA] dark:border-[#32243A] space-y-4 text-right"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#6D1D3A] dark:text-amber-300">
                استكمال بيانات العضوية والجامعة والعمر
              </h2>
              {!needsProfileCompletion && (
                <button
                  type="button"
                  onClick={() => setEditingDetails(false)}
                  className="text-xs text-[#5C5057] dark:text-stone-400 hover:underline cursor-pointer"
                >
                  إغلاق
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1">
                  الصفة *
                </label>
                <select
                  value={roleChoice}
                  onChange={(e) => setRoleChoice(e.target.value as 'student' | 'graduate' | 'servant')}
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-white dark:bg-[#140F1A] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                >
                  <option value="student">شاب جامعة</option>
                  <option value="graduate">خريج</option>
                  <option value="servant">خادم</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1">
                  رقم الموبايل *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-white dark:bg-[#140F1A] text-xs font-mono-num text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1">
                  أب الاعتراف
                </label>
                <input
                  type="text"
                  value={confessionFather}
                  onChange={(e) => setConfessionFather(e.target.value)}
                  placeholder="اسم أب الاعتراف"
                  className="w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-white dark:bg-[#140F1A] text-xs text-[#1A1419] dark:text-[#F8F5F2]"
                />
              </div>
            </div>

            <AcademicAndCareerFields
              role={roleChoice}
              birthday={birthday}
              onBirthdayChange={setBirthday}
              birthdayRequired
              universitySelect={universitySelect}
              onUniversitySelectChange={setUniversitySelect}
              universityCustom={universityCustom}
              onUniversityCustomChange={setUniversityCustom}
              collegeSelect={collegeSelect}
              onCollegeSelectChange={setCollegeSelect}
              collegeCustom={collegeCustom}
              onCollegeCustomChange={setCollegeCustom}
              studyYear={studyYear}
              onStudyYearChange={setStudyYear}
              graduationYear={graduationYear}
              onGraduationYearChange={setGraduationYear}
              jobTitle={jobTitle}
              onJobTitleChange={setJobTitle}
              requireAcademicFields={roleChoice !== 'servant'}
              compact
            />

            <button
              type="submit"
              disabled={saving}
              className="btn-luxury w-full py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold cursor-pointer"
            >
              {saving ? 'جاري حفظ البيانات...' : 'حفظ البيانات وتأكيد الطلب'}
            </button>
          </form>
        )}

        {/* Saved Summary */}
        {!isUnverifiedBootstrap && status === 'pending' && !needsProfileCompletion && !editingDetails && profile && (
          <div className="p-4 rounded-2xl bg-[#FAF8F5] dark:bg-[#1B1422] border border-[#E5DDD5] dark:border-[#2C2033] text-xs space-y-1.5 text-right">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#1A1419] dark:text-[#F8F5F2]">البيانات المسجلة:</span>
              <button
                type="button"
                onClick={() => setEditingDetails(true)}
                className="text-[#6D1D3A] dark:text-amber-300 font-semibold hover:underline cursor-pointer"
              >
                تعديل البيانات
              </button>
            </div>
            <div className="flex flex-wrap gap-3 text-[#5C5057] dark:text-stone-300">
              {profile.university && <span>الجامعة: {profile.university}</span>}
              {profile.college && <span>الكلية: {profile.college}</span>}
              {profile.studyYear && <span>السنة: {profile.studyYear}</span>}
              {privateInfo?.age !== undefined && (
                <span className="font-mono-num">العمر: {privateInfo.age} سنة</span>
              )}
              {privateInfo?.jobTitle && <span>الوظيفة: {privateInfo.jobTitle}</span>}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => refreshProfile()}
            className="btn-luxury group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 transition-transform duration-300 group-hover:rotate-180" />
            <span>تحديث حالة الحساب</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="btn-ghost-lift px-4 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] text-xs font-semibold text-[#5C5057] dark:text-stone-200 hover:bg-[#F2ECE6] dark:hover:bg-[#1F1729] cursor-pointer"
          >
            الصفحة الرئيسية
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="btn-ghost-lift inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}
