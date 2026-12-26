import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-lg dark:border-amber-800 dark:bg-navy dark:text-amber-200"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
      <span>Offline mode — cached OCR languages remain ready</span>
    </div>
  );
}
