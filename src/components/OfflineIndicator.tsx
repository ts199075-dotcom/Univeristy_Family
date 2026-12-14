import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      role="status"
      className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-sm z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#1A0D14] border border-amber-400/40 text-amber-100 shadow-2xl"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <p className="text-xs font-medium leading-relaxed">
        أنت تتصفح الآن بدون اتصال بالإنترنت — ستتم مزامنة التغييرات فور عودة الاتصال.
      </p>
    </div>
  );
}
