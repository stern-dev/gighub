import { Check, Download, Share, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallCard() {
  const { canInstall, isInstalled, isIos, promptInstall } = usePWAInstall();

  if (isInstalled) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#00A859]/25 bg-[#00A859]/[0.06] px-3 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-[#6EE7B7]">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span className="font-medium">Installed as an app on this device</span>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-inset rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#F8FAFC]">Install GigHub App</p>
          <p className="text-[11px] text-[#94A3B8]">
            Runs standalone offline with instant launch from your dock or home screen.
          </p>
        </div>
        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#00A859] px-3 py-1.5 text-xs font-semibold text-[#04110B] hover:bg-[#10B981]"
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </button>
        )}
      </div>
      {!canInstall && isIos && (
        <p className="flex items-center gap-1.5 text-[11px] text-[#CBD5E1]">
          <Share className="h-3 w-3 shrink-0 text-[#34D399]" />
          On Safari, tap Share then <span className="font-medium text-[#F8FAFC]">Add to Home Screen</span>.
        </p>
      )}
      {!canInstall && !isIos && (
        <p className="text-[11px] text-[#64748B]">
          Open your browser menu or address bar install icon when available to save GigHub locally.
        </p>
      )}
    </div>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-[#C81E32]/25 bg-[#C81E32]/12 px-4 py-1.5 text-xs text-[#FCA5A5]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — changes save locally and sync automatically when you reconnect.</span>
    </div>
  );
}
