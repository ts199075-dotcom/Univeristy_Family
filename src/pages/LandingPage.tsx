import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Heart,
  LogIn,
  MapPin,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { SanctuaryCrossScene } from '../components/three/SanctuaryCrossScene';
import { PublicGallerySection } from '../components/landing/PublicGallerySection';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { HERO_BACKGROUND_IMAGE } from '../data/publicGallerySeed';

interface LandingPageProps {
  onNavigateAuth: (mode: 'login' | 'register_member' | 'register_servant') => void;
  onEnterPortal?: () => void;
  isAuthenticated?: boolean;
}

const SERVICE_PILLARS = [
  {
    num: '٠١',
    title: 'صلاة',
    desc: 'شركة حية مع الله في القداسات وصلوات الأجبية والتضرع الجماعي.',
  },
  {
    num: '٠٢',
    title: 'تسبيح',
    desc: 'ألحان وتسبحة كنسية ترفع القلب بالفرح والشكر وسط الأسرة.',
  },
  {
    num: '٠٣',
    title: 'لقاءات روحية',
    desc: 'دراسة كلمة الله والتأملات الأسبوعية المتجددة كل يوم جمعة.',
  },
  {
    num: '٠٤',
    title: 'مواضيع علم نفس',
    desc: 'توعية ونضج نفسي وبناء الشخصية المتوازنة في الجامعة والعمل.',
  },
  {
    num: '٠٥',
    title: 'مشاركة الحياة والخبرات',
    desc: 'دعم متبادل بين الخريجين والطلبة في الدراسة والمسار المهني والحياة.',
  },
  {
    num: '٠٦',
    title: 'المحبة والترابط كأسرة واحدة مع المسيح',
    desc: 'روح الأخوة الحقيقية والافتقاد الدائم والوجود المستمر في كل مناسبة.',
  },
];

export function LandingPage({
  onNavigateAuth,
  onEnterPortal,
  isAuthenticated,
}: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [previewImgFailed, setPreviewImgFailed] = useState(false);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] text-[#1A1419] dark:text-[#F8F5F2] transition-colors duration-200"
    >
      {/* Clean Adaptive Header */}
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/90 dark:bg-[#09070C]/90 backdrop-blur-xl border-b border-[#E5DDD5] dark:border-[#261B2C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#home"
            className="group flex items-center gap-2.5 font-display-ar text-lg font-extrabold tracking-tight text-[#6D1D3A] dark:text-amber-300 whitespace-nowrap shrink-0"
          >
            <img
              src="/icon.svg"
              alt="شعار أسرة الجامعة"
              className="w-8 h-8 rounded-lg shadow-sm transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
            />
            <span>أسرة الجامعة</span>
          </a>

          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5057] dark:text-stone-300"
          >
            <a
              href="#home"
              className="nav-link-underline hover:text-[#6D1D3A] dark:hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              الرئيسية
            </a>
            <a
              href="#about"
              className="nav-link-underline hover:text-[#6D1D3A] dark:hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              عن الخدمة
            </a>
            <a
              href="#meetings-preview"
              className="nav-link-underline hover:text-[#6D1D3A] dark:hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              لقاءاتنا
            </a>
            <a
              href="#gallery"
              className="nav-link-underline hover:text-[#6D1D3A] dark:hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              صور الاجتماع
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <ThemeToggle variant="header" />
            {isAuthenticated && onEnterPortal ? (
              <button
                type="button"
                onClick={onEnterPortal}
                className="btn-luxury px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                لوحة الأسرة
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateAuth('login')}
                className="btn-luxury px-4 py-2 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                دخول الأسرة
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-Bleed Vivid Background Hero + Open Center Window + Floating 3D Sanctuary Cross */}
      <section
        id="home"
        className="relative min-h-[620px] lg:min-h-[700px] flex items-center overflow-hidden border-b border-[#E5DDD5] dark:border-[#261B2C] bg-[#1D0B14]"
      >
        {/* Full-bleed crisp photo background clearly visible */}
        {!heroImgFailed && (
          <img
            src={HERO_BACKGROUND_IMAGE}
            alt="أعضاء أسرة الجامعة في كنيسة رئيس الملائكة ميخائيل والأمير تادرس الشطبي"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center brightness-105 contrast-[1.03]"
          />
        )}

        {/* Focused directional scrim on right text column while leaving the middle photo bright and unobstructed */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-l from-[#12060D]/92 via-[#12060D]/35 via-45% to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#09070C]/70 to-transparent"
        />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Editorial Column (Right Side) — leaving the group photo completely open */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 text-white"
          >
            <p className="text-xs sm:text-sm font-bold text-amber-300 mb-3 drop-shadow">
              كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي
            </p>

            <h1
              dir="ltr"
              className="font-display-en text-4xl sm:text-5xl xl:text-[54px] font-black tracking-tight text-white leading-[1.12] text-right mb-4 drop-shadow-lg"
            >
              Welcome to University Family
            </h1>

            <p className="font-display-ar text-lg sm:text-xl font-bold text-amber-100 leading-relaxed mb-3 drop-shadow">
              احنا خدمة جامعة وخريجين كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي — هدفنا هو المسيح.
            </p>

            <p className="text-sm text-white/90 leading-relaxed mb-7 drop-shadow max-w-xl">
              مكان يجمع شباب الجامعة والخريجين في شركة روحية حية، لقاءات أسبوعية كل جمعة، محبة وافتقاد، وخدمة بقلب واحد.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              {isAuthenticated && onEnterPortal ? (
                <button
                  type="button"
                  onClick={onEnterPortal}
                  className="btn-luxury group inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A0A12] text-sm font-extrabold cursor-pointer whitespace-nowrap shadow-lg"
                >
                  <span>دخول بيت الأسرة</span>
                  <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('login')}
                    className="btn-luxury group inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#9F1239] hover:bg-[#BE123C] border border-rose-400/30 text-white text-sm font-bold cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    <LogIn className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                    <span>تسجيل الدخول</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register_member')}
                    className="btn-luxury group inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A0A12] text-sm font-extrabold cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    <UserPlus className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
                    <span>انضم إلينا</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register_servant')}
                    className="btn-ghost-lift inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-black/50 hover:bg-black/70 border border-white/25 hover:border-amber-300/50 text-amber-200 text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <span>تقديم كخادم</span>
                  </button>
                </>
              )}
            </div>

            {/* Warm Spiritual Footer Strip (No technical jargon) */}
            <div className="mt-8 pt-5 border-t border-white/20 grid grid-cols-2 gap-4 text-xs max-w-md">
              <div>
                <div className="font-bold text-amber-300">كل جمعة الساعة ٦ مساءً</div>
                <div className="text-white/85 mt-0.5">اللقاء الأسبوعي بالكنيسة</div>
              </div>
              <div className="border-r border-white/20 pr-4">
                <div className="font-bold text-amber-300">شباب وخريجون</div>
                <div className="text-white/85 mt-0.5">أسرة واحدة مع المسيح</div>
              </div>
            </div>
          </motion.div>

          {/* Open spacer keeping the full group photo unobstructed */}
          <div className="hidden lg:block lg:col-span-6" aria-hidden="true" />
        </div>
      </section>

      {/* Sanctuary 3D Cross & Weekly Friday Meeting Time Banner (Placed right below Hero photo, before About) */}
      <section className="py-14 sm:py-18 bg-gradient-to-b from-[#170912] via-[#260B19] to-[#130810] text-white border-b border-amber-400/20">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5 flex justify-center"
          >
            <div className="relative w-full max-w-[340px] h-[360px] sm:h-[400px] rounded-t-[170px] rounded-b-3xl bg-gradient-to-b from-[#3A0C20]/95 via-[#1C0712]/95 to-[#0D050A]/98 border border-amber-400/35 shadow-[0_24px_70px_rgba(0,0,0,0.55)] overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-7 top-6 bottom-10 rounded-t-[140px] border border-amber-300/15"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 w-52 h-52 rounded-full bg-amber-400/15 blur-2xl"
              />
              <div className="relative z-10 w-full h-full">
                <SanctuaryCrossScene />
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-7 space-y-6"
          >
            <div>
              <p className="text-xs font-bold text-amber-300 mb-2">
                تحت ظل الصليب نجتمع معاً
              </p>
              <h2 className="font-display-ar text-3xl sm:text-4xl font-extrabold text-white leading-snug">
                ميعاد الاجتماع الأسبوعي: كل جمعة الساعة ٦ مساءً
              </h2>
              <p className="mt-3 text-sm sm:text-base text-rose-100/85 leading-relaxed max-w-2xl">
                بانتظاركم كل أسبوع في رحاب كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي، لنصلي ونسبّح وننمو معاً في محبة المسيح.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="card-elevated group p-4 rounded-2xl bg-white/6 hover:bg-white/10 border border-amber-300/20 hover:border-amber-300/45">
                <Calendar className="w-5 h-5 text-amber-300 mb-2 transition-transform duration-200 group-hover:scale-110" />
                <div className="text-xs text-rose-100/75">يوم الاجتماع</div>
                <div className="text-sm font-bold text-white mt-0.5">كل يوم جمعة</div>
              </div>
              <div className="card-elevated group p-4 rounded-2xl bg-white/6 hover:bg-white/10 border border-amber-300/20 hover:border-amber-300/45">
                <Clock className="w-5 h-5 text-amber-300 mb-2 transition-transform duration-200 group-hover:scale-110" />
                <div className="text-xs text-rose-100/75">الميعاد</div>
                <div className="text-sm font-bold text-white mt-0.5">الساعة ٦:٠٠ مساءً</div>
              </div>
              <div className="card-elevated group p-4 rounded-2xl bg-white/6 hover:bg-white/10 border border-amber-300/20 hover:border-amber-300/45">
                <MapPin className="w-5 h-5 text-amber-300 mb-2 transition-transform duration-200 group-hover:scale-110" />
                <div className="text-xs text-rose-100/75">المكان</div>
                <div className="text-sm font-bold text-white mt-0.5">كنيسة الأمير</div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* About & Sacred Service Pillars */}
      <section
        id="about"
        className="py-20 sm:py-28 bg-[#FAF8F5] dark:bg-[#09070C] transition-colors duration-200"
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-3">
                  هويتنا ورسالتنا
                </p>
                <h2 className="font-display-ar text-3xl sm:text-4xl font-extrabold text-[#1A1419] dark:text-white leading-snug text-balance">
                  احنا خدمة جامعة وخريجين كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي.
                </h2>
              </div>

              <div className="rounded-3xl bg-gradient-to-br from-[#58142E] via-[#3A0E21] to-[#160912] text-white p-7 sm:p-8 border border-amber-400/20 shadow-xl space-y-6">
                <div className="space-y-2">
                  <p className="font-display-ar text-2xl font-bold text-amber-300">
                    هدفنا هو المسيح.
                  </p>
                  <p className="text-base font-medium text-rose-50/90">
                    محبتنا في إننا أسرة واحدة مع المسيح — كن واحد معانا.
                  </p>
                </div>

                <div className="h-px bg-amber-300/20" />

                <blockquote>
                  <p className="font-serif-ar text-2xl leading-relaxed text-white">
                    «لأننا أعضاء جسمه، من لحمه ومن عظامه.»
                  </p>
                  <footer className="mt-2.5 text-xs text-amber-200 font-medium">
                    رسالة معلمنا بولس الرسول إلى أهل أفسس ٥: ٣٠
                  </footer>
                </blockquote>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="mb-6">
                <h3 className="font-display-ar text-xl font-bold text-[#1A1419] dark:text-white">
                  أركان خدمتنا الأسبوعية
                </h3>
                <p className="text-sm text-[#5C5057] dark:text-stone-400 mt-1">
                  خدمة متكاملة تهتم بالروح والعقل والحياة اليومية لكل شاب وخريج.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 rounded-3xl overflow-hidden border border-[#E5DDD5] dark:border-[#2C2033] bg-white dark:bg-[#140F1A] divide-y sm:divide-y-0">
                {SERVICE_PILLARS.map((pillar, idx) => (
                  <motion.div
                    key={pillar.num}
                    initial={{ opacity: 0, y: 8 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.22, delay: idx * 0.04 }}
                    className={`group p-6 sm:p-7 border-[#EAE2D8] dark:border-[#251A2B] hover:bg-[#FAF4EE] dark:hover:bg-[#1D1526] transition-colors duration-200 ${
                      idx % 2 === 0 ? 'sm:border-l' : ''
                    } ${idx < 4 ? 'sm:border-b' : ''}`}
                  >
                    <div className="font-mono-num text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-2 transition-transform duration-200 group-hover:-translate-x-0.5">
                      {pillar.num}
                    </div>
                    <h4 className="font-display-ar text-base font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-1.5 group-hover:text-[#6D1D3A] dark:group-hover:text-amber-300 transition-colors">
                      {pillar.title}
                    </h4>
                    <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed">
                      {pillar.desc}
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Weekly Meetings Preview */}
      <section
        id="meetings-preview"
        className="py-20 bg-[#F3EDE6]/70 dark:bg-[#100B14] border-t border-[#EAE2D8] dark:border-[#251A2B] transition-colors duration-200"
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-bold text-[#6D1D3A] dark:text-amber-400 mb-2">
                اللقاء الأسبوعي العام
              </p>
              <h2 className="font-display-ar text-3xl font-extrabold text-[#1A1419] dark:text-white">
                لقاءات أسرة الجامعة
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="btn-luxury group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1D3A] hover:bg-[#56152D] dark:bg-[#9F1239] dark:hover:bg-[#BE123C] text-white text-sm font-semibold cursor-pointer whitespace-nowrap self-start"
            >
              <span>تسجيل الدخول لأرشيف اللقاءات</span>
              <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="card-elevated group lg:col-span-7 rounded-3xl overflow-hidden bg-gradient-to-br from-[#58142E] via-[#3A0E21] to-[#160912] text-white border border-amber-400/20 grid grid-cols-1 sm:grid-cols-12">
              <div className="sm:col-span-7 p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <Calendar className="w-6 h-6 text-amber-300 mb-4 transition-transform duration-200 group-hover:scale-110" />
                  <h3 className="font-display-ar text-2xl font-bold mb-3">
                    موعد الاجتماع الأسبوعي كل جمعة الساعة ٦ مساءً
                  </h3>
                  <p className="text-sm text-rose-100/85 leading-relaxed">
                    نجتمع معاً كل يوم جمعة الساعة السادسة مساءً في رحاب كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي للصلاة والتسبيح والدراسة الروحية.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-amber-300/20 text-xs text-amber-300 font-semibold">
                  مفتوح لشباب الجامعة والخريجين · كل جمعة الساعة ٦ مساءً
                </div>
              </div>
              <div className="sm:col-span-5 min-h-[220px] relative overflow-hidden bg-[#2A0B18]">
                {previewImgFailed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#4D1027] to-[#1A0710] text-amber-200">
                    <Calendar className="w-9 h-9 mb-2 opacity-80" />
                    <span className="text-xs font-bold">لقاءات أسرة الجامعة</span>
                  </div>
                ) : (
                  <img
                    src="/assets/aistudio/image_959af38a.png"
                    alt="لقاء أسرة الجامعة الأسبوعي بالكنيسة"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgFailed(true)}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                )}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-5">
              <div className="card-elevated group flex-1 p-7 rounded-3xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/40 dark:hover:border-amber-400/35 flex flex-col justify-between">
                <div>
                  <BookOpen className="w-5 h-5 text-[#6D1D3A] dark:text-amber-400 mb-3 transition-transform duration-200 group-hover:scale-110" />
                  <h3 className="font-display-ar text-lg font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-1.5">
                    دراسات وموضوعات متخصصة
                  </h3>
                  <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed">
                    دروس روحية، موضوعات نفسية واجتماعية، وملخصات وصور وفيديوهات مرتبة لكل أسبوع لأبناء الأسرة.
                  </p>
                </div>
              </div>

              <div className="card-elevated group flex-1 p-7 rounded-3xl bg-white dark:bg-[#140F1A] border border-[#E5DDD5] dark:border-[#2C2033] hover:border-[#6D1D3A]/40 dark:hover:border-amber-400/35 flex flex-col justify-between">
                <div>
                  <Users className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-3 transition-transform duration-200 group-hover:scale-110" />
                  <h3 className="font-display-ar text-lg font-bold text-[#1A1419] dark:text-[#F8F5F2] mb-1.5">
                    رعاية ومتابعة الأسرة
                  </h3>
                  <p className="text-sm text-[#5C5057] dark:text-stone-400 leading-relaxed">
                    افتقاد مستمر، تهنئة بأعياد الميلاد، ومسابقات روحية شيقة تجمع شباب وخريجي الأسرة.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Public Photo Gallery Section */}
      <PublicGallerySection />

      {/* Join CTA Band */}
      <section className="py-16 sm:py-20 bg-gradient-to-br from-[#4D1027] via-[#2D0A18] to-[#0D070F] text-white border-t border-amber-400/20">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <Heart className="w-7 h-7 text-amber-300 mx-auto mb-4" />
          <h2 className="font-display-ar text-3xl sm:text-4xl font-extrabold mb-3">
            محبتنا في إننا أسرة واحدة مع المسيح
          </h2>
          <p className="text-sm sm:text-base text-rose-100/85 max-w-xl mx-auto mb-8">
            سواء كنت طالباً جامعياً أو خريجاً، مكانك محفوظ وسط إخوتك. قدّم طلب انضمامك الآن ليراجعه أمين الخدمة.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateAuth('register_member')}
              className="btn-luxury px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A0A12] text-sm font-extrabold cursor-pointer whitespace-nowrap"
            >
              تسجيل كطالب جامعة أو خريج
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('register_servant')}
              className="btn-ghost-lift px-6 py-3 rounded-xl bg-white/10 border border-amber-300/35 hover:border-amber-300/60 text-amber-100 text-sm font-semibold hover:bg-white/20 cursor-pointer whitespace-nowrap"
            >
              تقديم طلب كخادم
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 bg-[#09060B] text-stone-400 border-t border-[#241829]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>أسرة الجامعة — كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#home" className="nav-link-underline hover:text-amber-300">
              الرئيسية
            </a>
            <a href="#about" className="nav-link-underline hover:text-amber-300">
              عن الخدمة
            </a>
            <a href="#gallery" className="nav-link-underline hover:text-amber-300">
              صور الاجتماع
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
