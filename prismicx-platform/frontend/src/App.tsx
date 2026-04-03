import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BrandingProvider } from "@/contexts/BrandingContext";
import { PlanProvider } from "@/contexts/PlanContext";
import { UsageProvider } from "@/contexts/UsageContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { useEffect, useState } from "react";

// Pages
import Index from "./pages/Index";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Onboarding from "./pages/Onboarding";
import Dashboard from "./pages/Dashboard";
import Inbox from "./pages/Inbox";
import Dialer from "./pages/Dialer";
import Automations from "./pages/Automations";
import AIAgents from "./pages/AIAgents";
import DashboardModule from "./pages/DashboardModule";
import Settings from "./pages/Settings";
import TeamManagement from "./pages/TeamManagement";
import Billing from "./pages/Billing";
import WhiteLabel from "./pages/WhiteLabel";
import ChannelSettings from "./pages/ChannelSettings";
import LandingAdmin from "./pages/admin/LandingAdmin";
import AdminLogin from "./pages/admin/AdminLogin";
import ExecutionViewer from "./pages/ExecutionViewer";
import NotFound from "./pages/NotFound";
import { ChannelsPage } from "./components/channels";
import { ChurchPage, CoachingPage, EventsPage, InboxPage, TelephonyPage } from "./pages/product";

// Public Content Pages (Legal / Support / Company)
import PublicContentPageWithProvider, { RoutedPublicContentPage } from "./pages/PublicContentPage";
import { LandingContentProvider } from "./contexts/LandingContentContext";
import PluginRegistry from "./pages/PluginRegistry";
import WhatsAppCRM from "./pages/WhatsAppCRM";
import EsimLanding from "./pages/EsimLanding";
import DataSources from "./pages/DataSources";
import ApprovalInbox from "./pages/ApprovalInbox";
import { API_BASE_URL } from "@/lib/api";

const queryClient = new QueryClient();

// Protected Route wrapper
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isAuthInitializing } = useAuth();
  const location = useLocation();
  if (isAuthInitializing) {
    return null;
  }
  if (!isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace state={{ from: location }} />;
  }

  return <>{children}</>;
};

const OwnerRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, user, isAuthInitializing } = useAuth();
  const location = useLocation();

  if (isAuthInitializing) {
    return null;
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/admin/login?next=${next}`} replace state={{ from: location }} />;
  }

  if (user?.role !== "owner") {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

const AppRoutes = () => {
  useSmoothScroll();
  const hostname = window.location.hostname.toLowerCase();
  const isEsimSubdomain = hostname.startsWith('esim.') || hostname.includes('esim-');

  const { user, isAuthenticated } = useAuth();

  // If user hits app-only routes on the marketing domain, redirect to app subdomain.
  // This avoids Cloudflare Pages redirect loops when the same build is served on app.prismicx.com.
  const location = useLocation();
  useEffect(() => {
    const host = window.location.hostname.toLowerCase();
    const isAppHost = host === 'app.prismicx.com' || host.startsWith('app.');
    const isMarketingHost = host === 'prismicx.com' || host === 'www.prismicx.com';

    if (!isMarketingHost || isAppHost) return;

    const p = location.pathname;
    const isAppRoute =
      p === '/login' ||
      p === '/signup' ||
      p === '/onboarding' ||
      p.startsWith('/dashboard') ||
      p.startsWith('/settings') ||
      p.startsWith('/inbox') ||
      p.startsWith('/dialer') ||
      p.startsWith('/automations') ||
      p.startsWith('/ai-agents') ||
      p.startsWith('/plugins') ||
      p.startsWith('/data-sources') ||
      p.startsWith('/approvals') ||
      p.startsWith('/execution-viewer') ||
      p.startsWith('/admin');

    if (isAppRoute) {
      const target = `https://app.prismicx.com${p}${location.search}${location.hash}`;
      window.location.replace(target);
    }
  }, [location.hash, location.pathname, location.search]);

  const [channelsTenantId, setChannelsTenantId] = useState<string>('');
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setChannelsTenantId('');
      return;
    }

    let cancelled = false;

    const resolve = async () => {
      const tid = window.localStorage.getItem('tenantId');
      if (tid) {
        if (!cancelled) setChannelsTenantId(tid);
        return;
      }

      try {
        const resp = await fetch(`${API_BASE_URL}/tenants`);
        if (!resp.ok) {
          if (!cancelled) setChannelsTenantId('');
          return;
        }
        const list = await resp.json();
        const firstId = Array.isArray(list) && list.length > 0 ? String(list[0]?.id || '') : '';
        if (firstId) {
          window.localStorage.setItem('tenantId', firstId);
          if (!cancelled) setChannelsTenantId(firstId);
        } else {
          if (!cancelled) setChannelsTenantId('');
        }
      } catch {
        if (!cancelled) setChannelsTenantId('');
      }
    };

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  return (
    <LandingContentProvider>
      <Routes>
        <Route path="/" element={isEsimSubdomain ? <EsimLanding /> : <Index />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/esim" element={<EsimLanding />} />
        <Route path="/onboarding" element={<Onboarding />} />

      {/* Owner Admin (Global) */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<OwnerRoute><Navigate to="/admin/landing" replace /></OwnerRoute>} />
      <Route path="/admin/landing" element={<OwnerRoute><LandingAdmin /></OwnerRoute>} />

      {/* Public Content Pages */}
      <Route path="/legal/:slug" element={<RoutedPublicContentPage baseKey="legal" />} />
      <Route path="/support/:slug" element={<RoutedPublicContentPage baseKey="support" />} />

        <Route path="/product/:slug" element={<RoutedPublicContentPage baseKey="product" />} />
        <Route path="/features/:slug" element={<RoutedPublicContentPage baseKey="features" />} />
        <Route path="/product" element={<PublicContentPageWithProvider pageKey="product" />} />
        <Route path="/about" element={<PublicContentPageWithProvider pageKey="about" />} />
        <Route path="/company" element={<PublicContentPageWithProvider pageKey="company" />} />
        <Route path="/contact" element={<PublicContentPageWithProvider pageKey="contact" />} />
        <Route path="/blog" element={<PublicContentPageWithProvider pageKey="blog" />} />
        <Route path="/jobs" element={<PublicContentPageWithProvider pageKey="jobs" />} />
        <Route path="/brand" element={<PublicContentPageWithProvider pageKey="brand" />} />
        <Route path="/customers" element={<PublicContentPageWithProvider pageKey="customers" />} />
        <Route path="/events" element={<PublicContentPageWithProvider pageKey="events" />} />

        {/* Protected Routes */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/dashboard/:module" element={<ProtectedRoute><DashboardModule /></ProtectedRoute>} />
        <Route path="/inbox" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
        <Route path="/approvals" element={<ProtectedRoute><ApprovalInbox /></ProtectedRoute>} />
        <Route path="/dialer" element={<ProtectedRoute><Dialer /></ProtectedRoute>} />
        <Route path="/automations" element={<ProtectedRoute><Automations /></ProtectedRoute>} />
        <Route path="/ai-agents" element={<ProtectedRoute><AIAgents /></ProtectedRoute>} />
        <Route path="/plugins" element={<ProtectedRoute><PluginRegistry /></ProtectedRoute>} />
        <Route path="/plugins/whatsapp-crm" element={<ProtectedRoute><WhatsAppCRM /></ProtectedRoute>} />
        <Route path="/data-sources" element={<ProtectedRoute><DataSources /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/settings/team" element={<ProtectedRoute><TeamManagement /></ProtectedRoute>} />
        <Route path="/settings/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
        <Route path="/settings/white-label" element={<ProtectedRoute><WhiteLabel /></ProtectedRoute>} />
        <Route path="/settings/channels" element={<ProtectedRoute><ChannelsPage tenantId={channelsTenantId} /></ProtectedRoute>} />
        <Route path="/execution-viewer" element={<ExecutionViewer />} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </LandingContentProvider>
  );
};

const App = () => (
  <ThemeProvider defaultTheme="light" attribute="class">
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PlanProvider>
          <UsageProvider>
            <NotificationProvider>
              <BrandingProvider>
                <TooltipProvider delayDuration={300}>
                  <Toaster />
                  <Sonner />
                  <BrowserRouter
                    future={{
                      v7_startTransition: true,
                      v7_relativeSplatPath: true,
                    }}
                  >
                    <AppRoutes />
                  </BrowserRouter>
                </TooltipProvider>
              </BrandingProvider>
            </NotificationProvider>
          </UsageProvider>
        </PlanProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
