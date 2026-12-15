import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

export function ThemeToggle({
  variant = 'surface',
  showLabel = false,
}: {
  variant?: 'surface' | 'header';
  showLabel?: boolean;
}) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'الوضع النهاري' : 'الوضع الليلي';

  const baseClass =
    variant === 'header'
      ? 'btn-ghost-lift group inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] bg-white/85 dark:bg-[#17111F]/85 text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#F5EFEA] dark:hover:bg-[#23192D] cursor-pointer shrink-0 whitespace-nowrap'
      : 'btn-ghost-lift group inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[#E5DDD5] dark:border-[#2C2033] bg-white dark:bg-[#15101C] text-[#1A1419] dark:text-[#F8F5F2] hover:bg-[#F5EFEA] dark:hover:bg-[#23192D] cursor-pointer shrink-0 whitespace-nowrap';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={baseClass}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 transition-transform duration-200 group-hover:rotate-45 group-hover:scale-110" />
      ) : (
        <Moon className="w-4 h-4 text-[#6D1D3A] transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
      )}
      {showLabel && <span className="text-xs font-semibold">{label}</span>}
    </button>
  );
}
