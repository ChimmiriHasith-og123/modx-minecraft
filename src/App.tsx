import React, { Suspense, lazy } from 'react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.tsx';
import { AppShell } from './components/AppShell.tsx';
import { ModDetailModal } from './components/ModDetailModal.tsx';
import { CreatePackModal } from './components/CreatePackModal.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { AddToPackDrawer } from './components/AddToPackDrawer.tsx';
import { StartupIntro } from './components/StartupIntro.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { FeedbackModal } from './components/FeedbackModal.tsx';
import { SupportReminder } from './components/SupportReminder.tsx';
import { PlayExportModal } from './components/PlayExportModal.tsx';
import { SkeletonCard } from './components/UI.tsx';

const OverviewPage = lazy(() => import('./pages/OverviewPage.tsx').then((m) => ({ default: m.OverviewPage })));
const ExplorePage = lazy(() => import('./pages/ExplorePage.tsx').then((m) => ({ default: m.ExplorePage })));
const AIBuilderPage = lazy(() => import('./pages/AIBuilderPage.tsx').then((m) => ({ default: m.AIBuilderPage })));
const StudioPage = lazy(() => import('./pages/StudioPage.tsx').then((m) => ({ default: m.StudioPage })));
const GuidePage = lazy(() => import('./pages/GuidePage.tsx').then((m) => ({ default: m.GuidePage })));
const MyModsPage = lazy(() => import('./pages/MyModsPage.tsx').then((m) => ({ default: m.MyModsPage })));
const DoctorPage = lazy(() => import('./pages/DoctorPage.tsx').then((m) => ({ default: m.DoctorPage })));
const BoostPage = lazy(() => import('./pages/BoostPage.tsx').then((m) => ({ default: m.BoostPage })));
const SyncPage = lazy(() => import('./pages/SyncPage.tsx').then((m) => ({ default: m.SyncPage })));
const ComparePage = lazy(() => import('./pages/ComparePage.tsx').then((m) => ({ default: m.ComparePage })));
const DownloadsPage = lazy(() => import('./pages/DownloadsPage.tsx').then((m) => ({ default: m.DownloadsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage })));
const DeveloperPage = lazy(() => import('./pages/DeveloperPage.tsx').then((m) => ({ default: m.DeveloperPage })));
const AboutPage = lazy(() => import('./pages/AboutPage.tsx').then((m) => ({ default: m.AboutPage })));
const CreatorPage = lazy(() => import('./pages/CreatorPage.tsx').then((m) => ({ default: m.CreatorPage })));
const AuthPage = lazy(() => import('./pages/AuthPage.tsx').then((m) => ({ default: m.AuthPage })));

const RouteLoading: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-4">
    <SkeletonCard />
    <SkeletonCard />
    <SkeletonCard />
  </div>
);

const ActiveRouteView: React.FC = () => {
  const { route } = useWorkspace();
  switch (route) {
    case 'explore':
      return <ExplorePage />;
    case 'ai-builder':
      return <AIBuilderPage />;
    case 'modpacks':
      return <StudioPage />;
    case 'guide':
      return <GuidePage />;
    case 'my-mods':
      return <MyModsPage />;
    case 'doctor':
      return <DoctorPage />;
    case 'boost':
      return <BoostPage />;
    case 'sync':
      return <SyncPage />;
    case 'compare':
      return <ComparePage />;
    case 'downloads':
      return <DownloadsPage />;
    case 'settings':
      return <SettingsPage />;
    case 'developer':
      return <DeveloperPage />;
    case 'about':
      return <AboutPage />;
    case 'creator':
      return <CreatorPage />;
    case 'auth':
      return <AuthPage />;
    case 'overview':
    default:
      return <OverviewPage />;
  }
};

const GlobalOverlays: React.FC = () => {
  const {
    onboardingOpen,
    setOnboardingOpen,
    feedbackOpen,
    setFeedbackOpen,
    supportReminderReason,
    dismissSupportReminder,
  } = useWorkspace();
  return (
    <>
      <ModDetailModal />
      <AddToPackDrawer />
      <CreatePackModal />
      <PlayExportModal />
      <CommandPalette />
      <StartupIntro />
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <SupportReminder
        open={Boolean(supportReminderReason)}
        reason={supportReminderReason ?? undefined}
        onDismiss={() => dismissSupportReminder(false)}
        onPermanentDismiss={() => dismissSupportReminder(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
      />
    </>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <AppShell>
        <Suspense fallback={<RouteLoading />}>
          <ActiveRouteView />
        </Suspense>
      </AppShell>
      <GlobalOverlays />
    </WorkspaceProvider>
  );
}
