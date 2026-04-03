import { useState, useEffect, useMemo } from "react";
import { NavLink as RouterNavLink, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Inbox,
  LayoutDashboard,
  Users,
  Briefcase,
  ShoppingBag,
  Package,
  Star,
  BarChart2,
  Layers,
  Megaphone,
  Bot,
  GitBranch,
  Settings,
  ChevronLeft,
  LogOut,
  Lock,
  AlertCircle,
  Zap,
  ChevronDown,
  Search,
  X,
  Database,
  Palette,
  CreditCard,
  UserPlus,
  Shield,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useBranding } from "@/contexts/BrandingContext";
import { usePlan, FeatureKey } from "@/contexts/PlanContext";
import { useUsage, UsageMetricKey, USAGE_THRESHOLDS } from "@/contexts/UsageContext";
import PrismicxLogo from "@/components/PrismicxLogo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Sidebar animation specs from docs
const SIDEBAR_ANIMATION = {
  expanded: 264,
  collapsed: 72,
  duration: 0.18,
  ease: [0.4, 0, 0.2, 1] as const, // cubic-bezier(0.4, 0, 0.2, 1)
};

interface NavItem {
  icon: React.ComponentType<{ className?: string }>;
  labelKey: string;
  path: string;
  badge?: number;
  featureKey?: FeatureKey;
  usageMetric?: UsageMetricKey;
  searchTerms?: string[]; // extra keywords for search
}

interface NavGroup {
  labelKey?: string;
  items: NavItem[];
  defaultOpen?: boolean;
}

// Navigation structure — Etsy Seller Platform
const navGroups: NavGroup[] = [
  {
    labelKey: "sidebar.communication",
    items: [
      { icon: Inbox, labelKey: "sidebar.inbox", path: "/inbox", badge: 12, usageMetric: "messages.sent", searchTerms: ["messages", "chat", "conversations"] },
      { icon: Shield, labelKey: "sidebar.approvals", path: "/approvals", badge: 4, searchTerms: ["approve", "reject", "review", "pending", "workflow approval"] },
    ],
    defaultOpen: true,
  },
  {
    labelKey: "sidebar.store",
    items: [
      { icon: LayoutDashboard, labelKey: "sidebar.dashboard", path: "/dashboard", searchTerms: ["home", "overview", "main"] },
      { icon: ShoppingBag, labelKey: "sidebar.orders", path: "/dashboard/orders", searchTerms: ["purchases", "sales", "transactions", "fulfillment"] },
      { icon: Package, labelKey: "sidebar.listings", path: "/dashboard/listings", searchTerms: ["products", "items", "shop", "catalog"] },
      { icon: Star, labelKey: "sidebar.reviews", path: "/dashboard/reviews", searchTerms: ["ratings", "feedback", "reputation"] },
      { icon: BarChart2, labelKey: "sidebar.shopAnalytics", path: "/dashboard/analytics", searchTerms: ["revenue", "traffic", "views", "conversion"] },
      { icon: Layers, labelKey: "sidebar.inventory", path: "/dashboard/inventory", searchTerms: ["stock", "quantity", "warehouse", "supply"] },
      { icon: Megaphone, labelKey: "sidebar.marketing", path: "/dashboard/marketing", searchTerms: ["ads", "promotions", "campaigns", "etsy ads"] },
      { icon: Users, labelKey: "sidebar.buyers", path: "/dashboard/crm", featureKey: "crm.contacts", searchTerms: ["customers", "repeat buyers", "contacts"] },
      { icon: Briefcase, labelKey: "sidebar.freelancers", path: "/dashboard/freelancers", searchTerms: ["projects", "invoicing", "freelance"] },
    ],
    defaultOpen: true,
  },
  {
    labelKey: "sidebar.intelligence",
    items: [
      { icon: Bot, labelKey: "sidebar.aiAgents", path: "/ai-agents", featureKey: "ai.agent.builder", usageMetric: "ai.tokens", searchTerms: ["artificial intelligence", "smart", "assistant", "chatbot"] },
      { icon: GitBranch, labelKey: "sidebar.automations", path: "/automations", featureKey: "automation.builder", searchTerms: ["workflow", "automate", "rules"] },
    ],
    defaultOpen: true,
  },
];

// Flattened list for search
const allNavItems: (NavItem & { groupLabel?: string })[] = navGroups.flatMap(g =>
  g.items.map(item => ({ ...item, groupLabel: g.labelKey }))
);

// Additional searchable items (settings sub-pages, etc.)
const additionalSearchItems: (NavItem & { groupLabel?: string })[] = [
  { icon: Settings, labelKey: "Settings", path: "/settings", searchTerms: ["preferences", "config", "account"], groupLabel: "Other" },
  { icon: UserPlus, labelKey: "Team Management", path: "/settings/team", searchTerms: ["members", "invite", "roles", "permissions"], groupLabel: "Settings" },
  { icon: CreditCard, labelKey: "Billing", path: "/settings/billing", searchTerms: ["payment", "plan", "subscription", "invoice"], groupLabel: "Settings" },
  { icon: Palette, labelKey: "White Label", path: "/settings/white-label", searchTerms: ["branding", "customize", "theme", "colors"], groupLabel: "Settings" },
  { icon: Database, labelKey: "Data Sources", path: "/data-sources", searchTerms: ["data", "import", "connect", "integration"], groupLabel: "Other" },
  { icon: Layers, labelKey: "Plugins", path: "/plugins", searchTerms: ["extensions", "apps", "marketplace", "add-ons"], groupLabel: "Other" },
];

const searchableItems = [...allNavItems, ...additionalSearchItems];

interface AppSidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

const AppSidebar = ({ isCollapsed, onToggle }: AppSidebarProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const { branding } = useBranding();
  const { isEntitled, isSandboxMode, getRequiredPlanForFeature, currentPlan } = usePlan();
  const { getUsagePercentage, getThresholdStatus } = useUsage();
  const { t } = useTranslation();
  const [expandedGroups, setExpandedGroups] = useState<string[]>(
    navGroups.filter(g => g.defaultOpen).map(g => g.labelKey || "")
  );
  const [lastSyncedAgo, setLastSyncedAgo] = useState("just now");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Update sync timestamp periodically
  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      const seconds = Math.floor((Date.now() - start) / 1000);
      if (seconds < 60) setLastSyncedAgo(`${seconds}s`);
      else setLastSyncedAgo(`${Math.floor(seconds / 60)}m`);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const toggleGroup = (labelKey: string) => {
    setExpandedGroups(prev =>
      prev.includes(labelKey)
        ? prev.filter(l => l !== labelKey)
        : [...prev, labelKey]
    );
  };

  // Search results
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return searchableItems.filter(item => {
      const label = t(item.labelKey).toLowerCase();
      const terms = item.searchTerms || [];
      return (
        label.includes(q) ||
        terms.some(term => term.includes(q)) ||
        item.path.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, t]);

  // Get badge info for nav item
  const getBadgeInfo = (item: NavItem) => {
    // Check if feature is locked
    if (item.featureKey && !isEntitled(item.featureKey)) {
      return { type: "locked" as const, icon: Lock };
    }

    // Check usage threshold
    if (item.usageMetric) {
      const threshold = getThresholdStatus(item.usageMetric);
      if (threshold === "LIMIT" || threshold === "CRITICAL") {
        return { type: "warning" as const, icon: AlertCircle, threshold };
      }
    }

    // Regular badge
    if (item.badge) {
      return { type: "count" as const, count: item.badge };
    }

    return null;
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width: isCollapsed ? SIDEBAR_ANIMATION.collapsed : SIDEBAR_ANIMATION.expanded }}
      transition={{ duration: SIDEBAR_ANIMATION.duration, ease: SIDEBAR_ANIMATION.ease }}
      className="h-screen bg-sidebar flex flex-col border-r border-sidebar-border fixed left-0 top-0 z-50"
    >
      {/* Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-sidebar-border">
        <AnimatePresence mode="wait">
          {!isCollapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.08 } }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2"
            >
              {branding.logoUrl ? (
                <img src={branding.logoUrl} alt={branding.appName} className="h-8 object-contain" />
              ) : (
                <PrismicxLogo size="md" showText={true} customText={branding.logoText} variant="white" />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {isCollapsed && (
          branding.logoUrl ? (
            <img src={branding.logoUrl} alt={branding.appName} className="h-6 object-contain" />
          ) : (
            <PrismicxLogo size="sm" showText={false} variant="white" />
          )
        )}

        <button
          onClick={onToggle}
          className={cn(
            "p-2 rounded-lg hover:bg-sidebar-accent transition-all duration-90 text-sidebar-foreground",
            "hover:scale-105"
          )}
        >
          <motion.div
            animate={{ rotate: isCollapsed ? 180 : 0 }}
            transition={{ duration: 0.14 }}
          >
            <ChevronLeft className="h-5 w-5" />
          </motion.div>
        </button>
      </div>

      {/* Search Box */}
      {!isCollapsed && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { delay: 0.08 } }}
          exit={{ opacity: 0 }}
          className="px-3 pt-3 pb-2"
        >
          <div className={cn(
            "relative flex items-center rounded-lg border transition-all duration-200",
            isSearchFocused
              ? "border-primary/50 bg-sidebar-accent/80 shadow-sm shadow-primary/5"
              : "border-sidebar-border/50 bg-sidebar-accent/40"
          )}>
            <Search className="h-3.5 w-3.5 text-sidebar-foreground/40 ml-2.5 flex-shrink-0" />
            <input
              type="text"
              placeholder="Search features..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
              className="w-full bg-transparent text-sm text-sidebar-foreground placeholder:text-sidebar-foreground/35 px-2 py-2 outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="p-1 mr-1 rounded-md hover:bg-sidebar-accent transition-colors"
              >
                <X className="h-3 w-3 text-sidebar-foreground/50" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          <AnimatePresence>
            {searchQuery.trim() && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                className="mt-1 rounded-lg border border-sidebar-border/50 bg-sidebar-accent/60 overflow-hidden"
              >
                {searchResults.length > 0 ? (
                  <div className="py-1">
                    {searchResults.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.path;
                      return (
                        <button
                          key={item.path}
                          onClick={() => {
                            navigate(item.path);
                            setSearchQuery("");
                          }}
                          className={cn(
                            "w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors",
                            isActive
                              ? "bg-primary/10 text-primary"
                              : "text-sidebar-foreground hover:bg-sidebar-accent"
                          )}
                        >
                          <Icon className="h-4 w-4 flex-shrink-0" />
                          <span className="truncate font-medium">{t(item.labelKey)}</span>
                          {item.groupLabel && (
                            <span className="ml-auto text-[10px] text-sidebar-foreground/40 uppercase tracking-wider">
                              {t(item.groupLabel)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-3 py-3 text-xs text-sidebar-foreground/40 text-center">
                    No features found for "{searchQuery}"
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Search icon in collapsed mode */}
      {isCollapsed && (
        <div className="px-2 pt-3 pb-1">
          <Tooltip delayDuration={300}>
            <TooltipTrigger asChild>
              <button
                onClick={onToggle}
                className="w-full flex items-center justify-center p-2.5 rounded-lg hover:bg-sidebar-accent transition-colors text-sidebar-foreground/50 hover:text-sidebar-foreground"
              >
                <Search className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <span>Search Features</span>
            </TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2 px-2">
        {navGroups.map((group) => {
          const isExpanded = expandedGroups.includes(group.labelKey || "");
          const hasActiveItem = group.items.some(i => location.pathname === i.path);

          return (
            <div key={group.labelKey} className="mb-2">
              {/* Group header */}
              {group.labelKey && !isCollapsed && (
                <button
                  onClick={() => toggleGroup(group.labelKey!)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-sidebar-foreground/60 uppercase tracking-wider hover:text-sidebar-foreground transition-colors"
                >
                  <span>{t(group.labelKey)}</span>
                  <motion.div
                    animate={{ rotate: isExpanded ? 90 : 0 }}
                    transition={{ duration: 0.14 }}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </motion.div>
                </button>
              )}

              {/* Group items */}
              <AnimatePresence initial={false}>
                {(isCollapsed || isExpanded || hasActiveItem) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0.8 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0.8 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-0.5 overflow-hidden"
                  >
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.path;
                      const badgeInfo = getBadgeInfo(item);
                      const isLocked = badgeInfo?.type === "locked";

                      const NavContent = (
                        <div
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-120 group relative",
                            isActive && !isLocked
                              ? "bg-gradient-to-r from-primary/8 to-primary/4 border-l-[3px] border-primary"
                              : "hover:bg-sidebar-accent",
                            isLocked && "opacity-60"
                          )}
                        >
                          <div className={cn(
                            "relative transition-transform duration-90",
                            !isCollapsed && "group-hover:scale-105"
                          )}>
                            <Icon className={cn(
                              "h-5 w-5 flex-shrink-0 text-sidebar-foreground",
                              isActive && !isLocked && "text-primary"
                            )} />

                            {/* Lock overlay on icon */}
                            {isLocked && isCollapsed && (
                              <div className="absolute -top-1 -right-1 p-0.5 bg-sidebar rounded-full">
                                <Lock className="h-2.5 w-2.5 text-muted-foreground" />
                              </div>
                            )}
                          </div>

                          <AnimatePresence mode="wait">
                            {!isCollapsed && (
                              <motion.span
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0, transition: { delay: 0.08 } }}
                                exit={{ opacity: 0, x: -10 }}
                                className={cn(
                                  "font-medium whitespace-nowrap overflow-hidden flex-1 text-sidebar-foreground",
                                  isActive && !isLocked && "text-primary font-semibold"
                                )}
                              >
                                {t(item.labelKey)}
                              </motion.span>
                            )}
                          </AnimatePresence>

                          {/* Badges */}
                          {badgeInfo && (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className={cn(
                                "flex items-center justify-center text-xs font-bold rounded-full",
                                isCollapsed ? "absolute -top-1 -right-1 w-5 h-5" : "ml-auto",
                                badgeInfo.type === "locked" && "bg-muted text-muted-foreground",
                                badgeInfo.type === "warning" && badgeInfo.threshold === "LIMIT" && "bg-destructive text-destructive-foreground",
                                badgeInfo.type === "warning" && badgeInfo.threshold === "CRITICAL" && "bg-amber-500 text-white",
                                badgeInfo.type === "count" && "bg-accent text-accent-foreground px-1.5 min-w-[20px]"
                              )}
                            >
                              {badgeInfo.type === "locked" && <Lock className="h-3 w-3" />}
                              {badgeInfo.type === "warning" && <AlertCircle className="h-3 w-3" />}
                              {badgeInfo.type === "count" && badgeInfo.count}
                            </motion.div>
                          )}
                        </div>
                      );

                      // Wrap with tooltip in collapsed mode
                      if (isCollapsed) {
                        return (
                          <Tooltip key={item.path} delayDuration={300}>
                            <TooltipTrigger asChild>
                              <RouterNavLink to={item.path} className="block">
                                {NavContent}
                              </RouterNavLink>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="flex flex-col gap-1">
                              <span className="font-medium">{t(item.labelKey)}</span>
                              {isLocked && (
                                <span className="text-xs text-muted-foreground">
                                  {t("sidebar.availableOn", { plan: getRequiredPlanForFeature(item.featureKey!) })}
                                </span>
                              )}
                              {item.usageMetric && !isLocked && (
                                <span className="text-xs text-muted-foreground">
                                  {t("sidebar.used", { percent: getUsagePercentage(item.usageMetric) })}
                                </span>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        );
                      }

                      return (
                        <RouterNavLink key={item.path} to={item.path} className="block">
                          {NavContent}
                        </RouterNavLink>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-2 border-t border-sidebar-border space-y-0.5">
        {/* Plan indicator */}
        {!isCollapsed && (
          <div className="px-3 py-2 mb-2 rounded-lg bg-sidebar-accent/50">
            <div className="flex items-center justify-between">
              <span className="text-xs text-sidebar-foreground/60">{t("sidebar.currentPlan")}</span>
              <span className="text-xs font-semibold text-primary">{currentPlan}</span>
            </div>
            {isSandboxMode() && (
              <p className="text-xs text-sidebar-foreground/40 mt-1">
                {t("sidebar.exploreModeActive")}
              </p>
            )}
          </div>
        )}

        {/* Language Switcher */}
        <LanguageSwitcher collapsed={isCollapsed} variant="sidebar" />

        <RouterNavLink
          to="/settings"
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
            location.pathname === "/settings"
              ? "bg-gradient-to-r from-primary/8 to-primary/4 border-l-[3px] border-primary"
              : "text-sidebar-foreground hover:bg-sidebar-accent"
          )}
        >
          <Settings className="h-5 w-5" />
          {!isCollapsed && <span className="font-medium">{t("sidebar.settings")}</span>}
        </RouterNavLink>

        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sidebar-foreground hover:bg-destructive/20 hover:text-destructive transition-colors"
        >
          <LogOut className="h-5 w-5" />
          {!isCollapsed && <span className="font-medium">{t("sidebar.logout")}</span>}
        </button>

        {/* Sync status (enterprise feature) */}
        {!isCollapsed && (
          <div className="px-3 py-2 flex items-center gap-2 text-xs text-sidebar-foreground/40">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{t("sidebar.lastSynced", { time: lastSyncedAgo })}</span>
          </div>
        )}
      </div>
    </motion.aside>
  );
};

export default AppSidebar;
