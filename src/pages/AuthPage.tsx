import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { AcademicAndCareerFields } from '../components/common/AcademicAndCareerFields';
import {
  OTHER_OPTION,
  resolveCustomSelectValue,
  STUDY_YEAR_OPTIONS,
} from '../data/egyptianUniversities';
import { calculateAgeFromBirthday } from '../utils/birthdayLogic';

export type AuthMode = 'login' | 'register_member' | 'register_servant' | 'reset';

interface AuthPageProps {
  initialMode?: AuthMode;
  onBackHome: () => void;
  onSuccessApproved: () => void;
}

export function AuthPage({
  initialMode = 'login',
  onBackHome,
  onSuccessApproved,
}: AuthPageProps) {
  const {
    loginWithEmail,
    loginWithGoogle,
    registerMember,
    registerServant,
    requestPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmationMsg, setConfirmationMsg] = useState('');

  // Login / Reset fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<'student' | 'graduate'>('student');
  const [birthday, setBirthday] = useState('');
  const [universitySelect, setUniversitySelect] = useState('');
  const [universityCustom, setUniversityCustom] = useState('');
  const [collegeSelect, setCollegeSelect] = useState('');
  const [collegeCustom, setCollegeCustom] = useState('');
  const [studyYear, setStudyYear] = useState<string>(STUDY_YEAR_OPTIONS[0]);
  const [graduationYear, setGraduationYear] = useState('خريج 2025');
  const [jobTitle, setJobTitle] = useState('');
  const [confessionFather, setConfessionFather] = useState('');
  const [servantNotes, setServantNotes] = useState('');

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      if (email.trim().toLowerCase() === 'ts199075@gmail.com') {
        return 'البريد الإلكتروني ts199075@gmail.com مسجل مسبقاً. إذا كان مربوطاً بحساب Google ولم تُربط له كلمة مرور بعد، اضغط «المتابعة بحساب Google» أو «نسيت كلمة المرور؟» لتعيينها، ويمكنك تعديلها مباشرة من إعدادات كلمة المرور داخل البوابة.';
      }
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول أو استعادة كلمة المرور.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'كلمة المرور يجب أن تكون ٦ أحرف على الأقل.';
    }
    if (msg.includes('auth/operation-not-allowed')) {
      return 'تسجيل الدخول بالبريد الإلكتروني غير متاح حالياً، يمكنك المتابعة بحساب Google.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'تم إغلاق نافذة تسجيل الدخول عبر Google.';
    }
    return msg;
  };

  const resolveMemberAcademicFields = () => {
    const university = resolveCustomSelectValue(universitySelect, universityCustom);
    const college = resolveCustomSelectValue(collegeSelect, collegeCustom);
    const age = calculateAgeFromBirthday(birthday);
    return { university, college, age };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmationMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        onSuccessApproved();
      } else if (mode === 'reset') {
        await requestPasswordReset(email);
        setConfirmationMsg('تم إرسال رابط إعادة تعيين / تعيين كلمة المرور إلى بريدك الإلكتروني.');
      } else if (mode === 'register_member') {
        const { university, college, age } = resolveMemberAcademicFields();
        if (!fullName.trim() || !phone.trim() || !birthday || age === undefined) {
          throw new Error('يرجى استكمال الاسم ورقم الهاتف وتاريخ الميلاد بشكل صحيح.');
        }
        if (!university) {
          throw new Error('يرجى اختيار الجامعة أو كتابتها في خانة «أخرى».');
        }
        if (!college) {
          throw new Error('يرجى اختيار الكلية أو كتابتها في خانة «أخرى».');
        }
        if (category === 'student' && !studyYear) {
          throw new Error('يرجى اختيار الفرقة الدراسية.');
        }
        if (category === 'graduate') {
          if (!graduationYear.trim()) {
            throw new Error('يرجى كتابة سنة التخرج.');
          }
          if (!jobTitle.trim() || jobTitle.trim() === OTHER_OPTION) {
            throw new Error('يرجى اختيار الوظيفة الحالية أو كتابتها في خانة «أخرى».');
          }
        }

        await registerMember({
          fullName,
          email,
          phone,
          password,
          academicYear: category === 'student' ? studyYear : graduationYear,
          university,
          college,
          studyYear: category === 'student' ? studyYear : undefined,
          jobTitle: category === 'graduate' ? jobTitle : undefined,
          birthday,
          confessionFather,
          category,
        });
        setConfirmationMsg(
          'شكراً ليك يا جميل ❤️\nطلب انضمامك وصلنا، انتظر قبولك من أمين خدمتك.'
        );
      } else if (mode === 'register_servant') {
        const age = calculateAgeFromBirthday(birthday);
        if (!fullName.trim() || !phone.trim() || !birthday || age === undefined) {
          throw new Error('يرجى استكمال الاسم ورقم الهاتف وتاريخ الميلاد بشكل صحيح.');
        }
        const cleanServantJob = jobTitle.trim() === OTHER_OPTION ? '' : jobTitle.trim();
        await registerServant({
          fullName,
          email,
          phone,
          password,
          birthday,
          jobTitle: cleanServantJob,
          notes: servantNotes,
        });
        setConfirmationMsg(
          `شكراً لحضرتك يا أستاذ ${fullName.trim()}.\nتم استلام طلبك بنجاح، انتظر قبولك من أمين الخدمة.`
        );
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setConfirmationMsg('');
    setLoading(true);
    try {
      const targetRole =
        mode === 'register_servant'
          ? 'servant'
          : mode === 'register_member'
          ? category
          : 'student';
      const isServantTarget = targetRole === 'servant';
      const { university, college } = resolveMemberAcademicFields();
      await loginWithGoogle(targetRole, {
        phone,
        academicYear: targetRole === 'student' ? studyYear : targetRole === 'graduate' ? graduationYear : undefined,
        university: isServantTarget ? undefined : university,
        college: isServantTarget ? undefined : college,
        studyYear: targetRole === 'student' ? studyYear : undefined,
        jobTitle:
          (targetRole === 'graduate' || isServantTarget) && jobTitle.trim() !== OTHER_OPTION
            ? jobTitle
            : undefined,
        birthday,
        confessionFather,
        notes: servantNotes,
      });
      onSuccessApproved();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] text-[#1A1419] dark:text-[#F8F5F2] flex flex-col justify-between p-4 sm:p-8 transition-colors duration-200">
      <div className="max-w-5xl w-full mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={onBackHome}
            className="btn-ghost-lift group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm font-semibold text-[#6D1D3A] dark:text-amber-300 hover:bg-[#F2ECE6] dark:hover:bg-[#1C1424] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            <span>العودة إلى الصفحة الرئيسية</span>
          </button>
          <ThemeToggle />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Editorial Sidebar Context */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#58142E] via-[#3A0E21] to-[#140810] text-white rounded-3xl p-8 border border-amber-400/20 shadow-xl">
            <p className="text-xs font-bold text-amber-300 mb-2">
              أسرة الجامعة والخريجين
            </p>
            <h1 className="font-display-ar text-3xl font-extrabold leading-snug mb-4">
              كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي
            </h1>
            <p className="text-sm text-rose-100/85 leading-relaxed mb-6">
              الدخول للمحتوى الخاص بالاجتماعات والامتحانات والحضور متاح فقط للأعضاء والخدام المعتمدين من أمين الخدمة حفاظاً على خصوصية الأسرة.
            </p>
            <div className="space-y-3 text-xs text-rose-100/90 pt-5 border-t border-amber-300/20">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-amber-300 shrink-0" />
                <span>تُراجع جميع طلبات العضوية والخدام من أمين الخدمة.</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>البيانات الشخصية وملفات الاجتماعات محمية بصلاحيات دقيقة، ويتطلب كل دخول جديد تسجيل دخول آمن.</span>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] rounded-3xl p-6 sm:p-8 shadow-sm"
          >
            {/* Mode Switch Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F2ECE6] dark:bg-[#1C1424] rounded-2xl border border-[#E5DDD5] dark:border-[#2C2033] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setConfirmationMsg('');
                }}
                className={`btn-ghost-lift flex-1 py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  mode === 'login' ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white shadow-sm' : 'text-[#5C5057] dark:text-stone-400 hover:text-[#1A1419] dark:hover:text-white'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register_member');
                  setError('');
                  setConfirmationMsg('');
                }}
                className={`btn-ghost-lift flex-1 py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  mode === 'register_member'
                    ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white shadow-sm'
                    : 'text-[#5C5057] dark:text-stone-400 hover:text-[#1A1419] dark:hover:text-white'
                }`}
              >
                عضو جديد (طالب / خريج)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register_servant');
                  setError('');
                  setConfirmationMsg('');
                }}
                className={`btn-ghost-lift flex-1 py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  mode === 'register_servant'
                    ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white shadow-sm'
                    : 'text-[#5C5057] dark:text-stone-400 hover:text-[#1A1419] dark:hover:text-white'
                }`}
              >
                تسجيل خادم
              </button>
            </div>

            {confirmationMsg ? (
              <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 text-center space-y-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
                <p className="text-base font-bold whitespace-pre-line leading-relaxed">
                  {confirmationMsg}
                </p>
                <button
                  type="button"
                  onClick={onSuccessApproved}
                  className="px-5 py-2.5 rounded-xl bg-[#6D1D3A] dark:bg-[#9F1239] text-white text-sm font-semibold hover:bg-[#56152D] dark:hover:bg-[#BE123C] transition-colors cursor-pointer"
                >
                  متابعة حالة الطلب
                </button>
              </div>
            ) : (
              <>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {(mode === 'register_member' || mode === 'register_servant') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                          الاسم الثلاثي بالكامل *
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="مثال: مينا عادل جرجس"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                          رقم الموبايل *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="01xxxxxxxxx"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm font-mono-num text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className={mode === 'reset' ? 'sm:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                        البريد الإلكتروني *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        dir="ltr"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-left text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                      />
                    </div>

                    {mode !== 'reset' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                          كلمة المرور *
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••"
                            dir="ltr"
                            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-left text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-[#6D1D3A] dark:hover:text-amber-300 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {mode === 'register_member' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                            الصفة *
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setCategory('student')}
                              className={`btn-ghost-lift flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                category === 'student'
                                  ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-amber-400/40'
                                  : 'bg-[#FAF8F5] dark:bg-[#1B1422] text-[#3D3138] dark:text-stone-300 border-[#DFD5CA] dark:border-[#32243A]'
                              }`}
                            >
                              شاب جامعة
                            </button>
                            <button
                              type="button"
                              onClick={() => setCategory('graduate')}
                              className={`btn-ghost-lift flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                category === 'graduate'
                                  ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-amber-400/40'
                                  : 'bg-[#FAF8F5] dark:bg-[#1B1422] text-[#3D3138] dark:text-stone-300 border-[#DFD5CA] dark:border-[#32243A]'
                              }`}
                            >
                              خريج
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                            أب الاعتراف
                          </label>
                          <input
                            type="text"
                            value={confessionFather}
                            onChange={(e) => setConfessionFather(e.target.value)}
                            placeholder="اسم أب الاعتراف"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                          />
                        </div>
                      </div>

                      <AcademicAndCareerFields
                        role={category}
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
                        requireAcademicFields
                      />
                    </>
                  )}

                  {mode === 'register_servant' && (
                    <div className="space-y-4">
                      <AcademicAndCareerFields
                        role="servant"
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
                        requireAcademicFields={false}
                      />
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5">
                          معلومات إضافية عن الخدمة
                        </label>
                        <input
                          type="text"
                          value={servantNotes}
                          onChange={(e) => setServantNotes(e.target.value)}
                          placeholder="القطاع أو الخبرة السابقة في الخدمة"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400"
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 leading-relaxed"
                    >
                      {error}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-luxury inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-sm font-bold disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {mode === 'login' && <LogIn className="w-4 h-4" />}
                      {mode === 'reset' && <KeyRound className="w-4 h-4" />}
                      {(mode === 'register_member' || mode === 'register_servant') && (
                        <UserPlus className="w-4 h-4" />
                      )}
                      <span>
                        {loading
                          ? 'جاري المعالجة...'
                          : mode === 'login'
                          ? 'دخول'
                          : mode === 'reset'
                          ? 'إرسال رابط الاستعادة'
                          : 'إرسال الطلب'}
                      </span>
                    </button>

                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setError('');
                        }}
                        className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        نسيت كلمة المرور؟
                      </button>
                    )}
                    {mode === 'reset' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setError('');
                        }}
                        className="text-xs font-semibold text-[#6D1D3A] dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        العودة لتسجيل الدخول
                      </button>
                    )}
                  </div>
                </form>

                {mode !== 'reset' && (
                  <div className="mt-6 pt-6 border-t border-[#EAE2D8] dark:border-[#2C2033]">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGoogleSignIn}
                      className="btn-ghost-lift w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] hover:bg-[#F2ECE6] dark:hover:bg-[#251B2E] text-sm font-semibold text-[#1A1419] dark:text-[#F8F5F2] cursor-pointer"
                    >
                      <Mail className="w-4 h-4 text-[#6D1D3A] dark:text-amber-300" />
                      <span>المتابعة بحساب Google</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
