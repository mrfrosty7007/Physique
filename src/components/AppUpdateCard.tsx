import { useAppUpdate } from '../hooks/useAppUpdate';

export function AppUpdateCard() {
  const update = useAppUpdate();
  if (update.status === 'unsupported') return null;

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#111114] p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-base font-semibold text-white">App Updates</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Installed version: {update.currentVersion}
            {update.latestVersion ? ` · Latest: ${update.latestVersion}` : ''}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-zinc-300">
            {update.message ?? 'Check GitHub for the latest signed APK. Your photos stay on this device.'}
          </p>
          {update.status === 'available' && update.releaseNotes && (
            <p className="mt-3 whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-400">
              {update.releaseNotes}
            </p>
          )}
          {update.status === 'available' && (
            <p className="mt-2 text-[11px] leading-relaxed text-amber-200">
              Android opens its system installer. Confirm the install there to finish updating.
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => void update.checkForUpdates()}
            disabled={update.status === 'checking' || update.status === 'downloading'}
            className="min-h-[40px] rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.05] disabled:opacity-50"
          >
            {update.status === 'checking' ? 'Checking…' : 'Check for Updates'}
          </button>
          {update.status === 'available' && (
            <button
              type="button"
              onClick={() => void update.downloadAndInstall()}
              className="min-h-[40px] rounded-xl bg-[#22E58A] px-3.5 py-2 text-xs font-semibold text-[#04130B] transition hover:bg-[#1cd47d]"
            >
              Download Update
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
