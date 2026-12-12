import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { CompareView } from './components/CompareView';
import { DashboardView } from './components/DashboardView';
import { PhotoDetailModal } from './components/PhotoDetailModal';
import { PhotoUploadModal } from './components/PhotoUploadModal';
import { SettingsView } from './components/SettingsView';
import { TimelineView } from './components/TimelineView';
import { usePwaStatus } from './hooks/usePwaStatus';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { LocalVaultRepository } from './services/localVaultRepository';
import { sortPhotosChronologically, type PhysiqueRepository } from './services/repository';
import { SupabaseRepository } from './services/supabaseRepository';
import { parseRouteFromPathname, pathnameForTab } from './utils/routing';
import type {
  AccountInfo,
  CreatePhotoInput,
  NavTab,
  ProgressPhoto,
  UpdatePhotoInput,
  UserSettings,
} from './types/physique';

export function App() {
  const pwaStatus = usePwaStatus();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);

  const repository: PhysiqueRepository = useMemo(() => {
    if (isSupabaseConfigured && supabase) {
      return new SupabaseRepository(supabase);
    }
    return new LocalVaultRepository();
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    typeof window !== 'undefined'
      ? parseRouteFromPathname(window.location.pathname)
      : 'dashboard'
  );
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [settings, setSettings] = useState<UserSettings>({ defaultCategory: 'Front' });
  const [accountInfo, setAccountInfo] = useState<AccountInfo>({
    mode: repository.mode,
    email: null,
    userId: '',
  });
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [compareBeforeId, setCompareBeforeId] = useState<string | null>(null);
  const [compareAfterId, setCompareAfterId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2400);
  }, []);

  const navigateToTab = useCallback((tab: NavTab) => {
    setToast(null);
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const targetPath = pathnameForTab(tab);
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setToast(null);
      setActiveTab(parseRouteFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Listen to Supabase auth changes if configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const loadAppData = useCallback(async () => {
    if (isSupabaseConfigured && !session) {
      setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);
    setLoadError(null);
    try {
      const [loadedPhotos, loadedSettings, loadedAccount] = await Promise.all([
        repository.listPhotos(),
        repository.getSettings(),
        repository.getAccountInfo(),
      ]);
      setPhotos(loadedPhotos);
      setSettings(loadedSettings);
      setAccountInfo(loadedAccount);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Failed to load your progress data.'
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [repository, session]);

  useEffect(() => {
    if (authReady) {
      void loadAppData();
    }
  }, [authReady, loadAppData]);

  const handleUploadSingle = useCallback(
    async (item: CreatePhotoInput) => {
      const saved = await repository.uploadPhoto(item);
      setPhotos((prev) => sortPhotosChronologically([...prev, saved]));
      showToast('Progress photo saved in original quality.');
    },
    [repository, showToast]
  );

  const handleUploadBatch = useCallback(
    async (
      items: CreatePhotoInput[],
      onItemProgress?: (completed: number, total: number) => void
    ) => {
      const uploaded: ProgressPhoto[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const saved = await repository.uploadPhoto(items[i]);
        uploaded.push(saved);
        onItemProgress?.(i + 1, items.length);
      }

      setPhotos((prev) => sortPhotosChronologically([...prev, ...uploaded]));
      showToast(
        uploaded.length === 1
          ? 'Progress photo saved in original quality.'
          : `${uploaded.length} progress photos saved.`
      );
    },
    [repository, showToast]
  );

  const handleSaveEdit = useCallback(
    async (input: UpdatePhotoInput) => {
      const updated = await repository.updatePhoto(input);
      setPhotos((prev) =>
        sortPhotosChronologically(
          prev.map((item) => (item.id === updated.id ? updated : item))
        )
      );
      showToast('Photo details updated.');
    },
    [repository, showToast]
  );

  const handleDeletePhoto = useCallback(
    async (id: string) => {
      await repository.deletePhoto(id);
      setPhotos((prev) => prev.filter((item) => item.id !== id));
      setSelectedPhotoId((prev) => (prev === id ? null : prev));
      setCompareBeforeId((prev) => (prev === id ? null : prev));
      setCompareAfterId((prev) => (prev === id ? null : prev));
      showToast('Photo deleted.');
    },
    [repository, showToast]
  );

  const handleDeleteAllData = useCallback(async () => {
    await repository.deleteAllData();
    setPhotos([]);
    setSettings({ defaultCategory: 'Front' });
    setSelectedPhotoId(null);
    setCompareBeforeId(null);
    setCompareAfterId(null);
    showToast('All progress data deleted.');
  }, [repository, showToast]);

  const handleUpdateSettings = useCallback(
    async (next: UserSettings) => {
      const saved = await repository.updateSettings(next);
      setSettings(saved);
    },
    [repository]
  );

  const handleSignOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    if (repository instanceof SupabaseRepository) {
      repository.clearCache();
    }
    setPhotos([]);
    setSettings({ defaultCategory: 'Front' });
    setSelectedPhotoId(null);
    setCompareBeforeId(null);
    setCompareAfterId(null);
    navigateToTab('dashboard');
  }, [repository, navigateToTab]);

  const handleCompareWithPhoto = useCallback(
    (target: ProgressPhoto) => {
      if (photos.length < 2) {
        navigateToTab('compare');
        return;
      }
      const earliest = photos[0];
      const latest = photos[photos.length - 1];

      if (target.id === earliest.id) {
        setCompareBeforeId(earliest.id);
        setCompareAfterId(latest.id);
      } else {
        setCompareBeforeId(earliest.id);
        setCompareAfterId(target.id);
      }
      navigateToTab('compare');
    },
    [photos, navigateToTab]
  );

  const handleQuickCompareLatest = useCallback(() => {
    if (photos.length >= 2) {
      setCompareBeforeId(photos[0].id);
      setCompareAfterId(photos[photos.length - 1].id);
    }
    navigateToTab('compare');
  }, [photos, navigateToTab]);

  const selectedPhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? null,
    [photos, selectedPhotoId]
  );

  const firstPhotoDate = photos.length > 0 ? photos[0].takenDate : null;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B]">
        <Loader2 className="h-6 w-6 animate-spin text-[#22E58A]" />
      </div>
    );
  }

  if (isSupabaseConfigured && !session) {
    return <AuthScreen />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      photoCount={photos.length}
      storageMode={accountInfo.mode}
      isOnline={pwaStatus.isOnline}
      onNavigate={navigateToTab}
      onOpenUpload={() => {
        setToast(null);
        setIsUploadOpen(true);
      }}
    >
      {isLoadingData ? (
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-[#22E58A]" />
          <p className="text-sm">Loading your progress vault...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Could not load progress photos
              </h2>
              <p className="mt-1 text-xs text-red-200">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadAppData()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#09090B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/[0.06]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <DashboardView
              photos={photos}
              storageMode={accountInfo.mode}
              isInstallable={pwaStatus.isInstallable}
              onPromptInstall={() => void pwaStatus.promptInstall()}
              onOpenUpload={() => setIsUploadOpen(true)}
              onNavigate={navigateToTab}
              onSelectPhoto={(photo) => setSelectedPhotoId(photo.id)}
              onQuickCompareLatest={handleQuickCompareLatest}
            />
          )}

          {activeTab === 'timeline' && (
            <TimelineView
              photos={photos}
              onOpenUpload={() => setIsUploadOpen(true)}
              onSelectPhoto={(photo) => setSelectedPhotoId(photo.id)}
              onDeletePhoto={handleDeletePhoto}
              onComparePhoto={handleCompareWithPhoto}
            />
          )}

          {activeTab === 'compare' && (
            <CompareView
              photos={photos}
              initialBeforeId={compareBeforeId}
              initialAfterId={compareAfterId}
              onOpenUpload={() => setIsUploadOpen(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              photos={photos}
              settings={settings}
              accountInfo={accountInfo}
              repository={repository}
              isStandalone={pwaStatus.isStandalone}
              isInstallable={pwaStatus.isInstallable}
              onPromptInstall={() => void pwaStatus.promptInstall()}
              onUpdateSettings={handleUpdateSettings}
              onDeletePhoto={handleDeletePhoto}
              onDeleteAllData={handleDeleteAllData}
              onSignOut={isSupabaseConfigured ? handleSignOut : undefined}
            />
          )}
        </>
      )}

      <PhotoUploadModal
        open={isUploadOpen}
        defaultCategory={settings.defaultCategory}
        existingPhotos={photos}
        onClose={() => setIsUploadOpen(false)}
        onUploadSingle={handleUploadSingle}
        onUploadBatch={handleUploadBatch}
      />

      <PhotoDetailModal
        photo={selectedPhoto}
        allPhotos={photos}
        firstPhotoDate={firstPhotoDate}
        onClose={() => setSelectedPhotoId(null)}
        onSelectPhoto={(photo) => setSelectedPhotoId(photo.id)}
        onSaveEdit={handleSaveEdit}
        onDelete={handleDeletePhoto}
        onComparePhoto={handleCompareWithPhoto}
      />

      {toast && (
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#22E58A]/35 bg-[#111114]/95 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur lg:bottom-auto lg:left-auto lg:right-6 lg:top-5 lg:translate-x-0 lg:rounded-xl lg:py-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22E58A]" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </AppShell>
  );
}

export default App;
