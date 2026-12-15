import React from 'react';
import { Briefcase, Calendar, GraduationCap, University } from 'lucide-react';
import {
  EGYPTIAN_FACULTIES,
  EGYPTIAN_JOBS,
  EGYPTIAN_UNIVERSITIES,
  OTHER_OPTION,
  splitSelectAndCustomValue,
  STUDY_YEAR_OPTIONS,
} from '../../data/egyptianUniversities';
import { calculateAgeFromBirthday } from '../../utils/birthdayLogic';

interface AcademicAndCareerFieldsProps {
  role: 'student' | 'graduate' | 'servant' | 'secretary';
  birthday: string;
  onBirthdayChange: (value: string) => void;
  birthdayRequired?: boolean;

  universitySelect: string;
  onUniversitySelectChange: (value: string) => void;
  universityCustom: string;
  onUniversityCustomChange: (value: string) => void;

  collegeSelect: string;
  onCollegeSelectChange: (value: string) => void;
  collegeCustom: string;
  onCollegeCustomChange: (value: string) => void;

  studyYear: string;
  onStudyYearChange: (value: string) => void;

  graduationYear: string;
  onGraduationYearChange: (value: string) => void;

  jobTitle: string;
  onJobTitleChange: (value: string) => void;

  requireAcademicFields?: boolean;
  compact?: boolean;
}

export function AcademicAndCareerFields({
  role,
  birthday,
  onBirthdayChange,
  birthdayRequired = false,
  universitySelect,
  onUniversitySelectChange,
  universityCustom,
  onUniversityCustomChange,
  collegeSelect,
  onCollegeSelectChange,
  collegeCustom,
  onCollegeCustomChange,
  studyYear,
  onStudyYearChange,
  graduationYear,
  onGraduationYearChange,
  jobTitle,
  onJobTitleChange,
  requireAcademicFields = true,
  compact = false,
}: AcademicAndCareerFieldsProps) {
  const calculatedAge = calculateAgeFromBirthday(birthday);
  const isStudent = role === 'student';
  const isGraduate = role === 'graduate';
  // University & College fields belong ONLY to members (student / graduate), never to servants
  const showEdu = isStudent || isGraduate;
  const eduRequired = requireAcademicFields && showEdu;

  const { selected: jobSelect, custom: jobCustom } = splitSelectAndCustomValue(
    jobTitle,
    EGYPTIAN_JOBS
  );

  const inputCls = compact
    ? 'w-full px-3 py-2 rounded-xl border border-[#DFD5CA] dark:border-[#382843] bg-[#FAF8F5] dark:bg-[#1B1422] text-xs text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400'
    : 'w-full px-3.5 py-2.5 rounded-xl border border-[#DFD5CA] dark:border-[#32243A] bg-[#FAF8F5] dark:bg-[#1B1422] text-sm text-[#1A1419] dark:text-[#F8F5F2] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#6D1D3A] dark:focus:border-amber-400';

  const labelCls = compact
    ? 'block text-xs font-semibold text-[#1A1419] dark:text-[#E5DDD5] mb-1'
    : 'block text-xs font-semibold text-[#1A1419] dark:text-stone-200 mb-1.5';

  return (
    <div className="space-y-4">
      {/* Birthday + Clean Age Readout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div>
          <label className={labelCls}>
            تاريخ الميلاد {birthdayRequired ? '*' : ''}
          </label>
          <input
            type="date"
            required={birthdayRequired}
            max={new Date().toISOString().slice(0, 10)}
            value={birthday}
            onChange={(e) => onBirthdayChange(e.target.value)}
            className={`${inputCls} font-mono-num`}
          />
        </div>
        <div className="px-3.5 py-2.5 rounded-xl border border-[#E5DDD5] dark:border-[#32243A] bg-[#F7F2EC] dark:bg-[#191220] flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-[#5C5057] dark:text-stone-300 font-semibold">
            <Calendar className="w-4 h-4 text-[#6D1D3A] dark:text-amber-400" />
            <span>العمر:</span>
          </span>
          <span className="font-mono-num font-bold text-[#6D1D3A] dark:text-amber-300">
            {calculatedAge !== undefined ? `${calculatedAge} سنة` : '—'}
          </span>
        </div>
      </div>

      {/* University & College Dropdowns (+ Custom "أخرى" Input) for Members Only */}
      {showEdu && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className={labelCls}>
              <span className="inline-flex items-center gap-1">
                <University className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400" />
                <span>
                  {isGraduate ? 'الجامعة التي تخرجت منها' : 'الجامعة'}
                  {eduRequired ? ' *' : ''}
                </span>
              </span>
            </label>
            <select
              required={eduRequired}
              value={universitySelect}
              onChange={(e) => onUniversitySelectChange(e.target.value)}
              className={inputCls}
            >
              <option value="">اختر الجامعة...</option>
              {EGYPTIAN_UNIVERSITIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            {universitySelect === OTHER_OPTION && (
              <input
                type="text"
                required={eduRequired}
                value={universityCustom}
                onChange={(e) => onUniversityCustomChange(e.target.value)}
                placeholder="اكتب اسم الجامعة أو المعهد هنا..."
                className={inputCls}
              />
            )}
          </div>

          <div className="space-y-2">
            <label className={labelCls}>
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400" />
                <span>
                  {isGraduate ? 'الكلية التي تخرجت منها' : 'الكلية'}
                  {eduRequired ? ' *' : ''}
                </span>
              </span>
            </label>
            <select
              required={eduRequired}
              value={collegeSelect}
              onChange={(e) => onCollegeSelectChange(e.target.value)}
              className={inputCls}
            >
              <option value="">اختر الكلية...</option>
              {EGYPTIAN_FACULTIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            {collegeSelect === OTHER_OPTION && (
              <input
                type="text"
                required={eduRequired}
                value={collegeCustom}
                onChange={(e) => onCollegeCustomChange(e.target.value)}
                placeholder="اكتب اسم الكلية أو التخصص هنا..."
                className={inputCls}
              />
            )}
          </div>
        </div>
      )}

      {/* Study Year Selector Buttons for Students */}
      {isStudent && (
        <div>
          <label className={labelCls}>
            أنت في سنة كام؟ {eduRequired ? '*' : ''}
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="اختر الفرقة الدراسية">
            {STUDY_YEAR_OPTIONS.map((yr) => {
              const active = studyYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onStudyYearChange(yr)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#6D1D3A] dark:bg-[#9F1239] text-white border-[#6D1D3A] dark:border-amber-400/50 shadow-sm'
                      : 'bg-[#FAF8F5] dark:bg-[#1B1422] text-[#3D3138] dark:text-stone-300 border-[#DFD5CA] dark:border-[#382843] hover:border-[#6D1D3A]/60 dark:hover:border-amber-400/60'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Graduate / Servant Career Fields (Dropdown + "أخرى" Custom Entry) */}
      {(isGraduate || role === 'servant') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {isGraduate && (
            <div>
              <label className={labelCls}>
                سنة التخرج {eduRequired ? '*' : ''}
              </label>
              <input
                type="text"
                required={eduRequired}
                value={graduationYear}
                onChange={(e) => onGraduationYearChange(e.target.value)}
                placeholder="مثال: خريج 2024"
                className={inputCls}
              />
            </div>
          )}
          <div className={isGraduate ? 'space-y-2' : 'sm:col-span-2 space-y-2'}>
            <label className={labelCls}>
              <span className="inline-flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-[#6D1D3A] dark:text-amber-400" />
                <span>
                  {isGraduate ? 'الوظيفة الحالية (شغال إيه؟)' : 'مجال العمل / الوظيفة (اختياري)'}
                  {isGraduate && eduRequired ? ' *' : ''}
                </span>
              </span>
            </label>
            <select
              required={isGraduate && eduRequired}
              value={jobSelect}
              onChange={(e) => {
                const chosen = e.target.value;
                if (chosen === OTHER_OPTION) {
                  onJobTitleChange(OTHER_OPTION);
                } else {
                  onJobTitleChange(chosen);
                }
              }}
              className={inputCls}
            >
              <option value="">اختر الوظيفة...</option>
              {EGYPTIAN_JOBS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
            {jobSelect === OTHER_OPTION && (
              <input
                type="text"
                required={isGraduate && eduRequired}
                value={jobCustom}
                onChange={(e) => {
                  const v = e.target.value;
                  onJobTitleChange(v.trim().length > 0 ? v : OTHER_OPTION);
                }}
                placeholder="اكتب اسم الوظيفة أو مجال العمل هنا..."
                className={inputCls}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
