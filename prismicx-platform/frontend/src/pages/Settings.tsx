import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Settings as SettingsIcon, User, Bell, Shield, Palette, Globe, CreditCard, Users, Mail, Sparkles, Trash2, Database } from "lucide-react";
import { db } from "@/lib/firebase";
import { collection, getDocs, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { useTranslation } from "react-i18next";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { tenantsService, type Tenant } from "@/services/tenants";

const PREFS_KEY = "prismicx_settings_prefs";

const TIMEZONE_OPTIONS = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const INDUSTRY_OPTIONS = [
  "SaaS",
  "E-commerce",
  "Healthcare",
  "Finance",
  "Education",
  "Real Estate",
  "Travel",
  "Logistics",
  "Professional Services",
  "Retail",
  "Other",
];

const loadPrefs = () => {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
};

const savePrefs = (prefs: Record<string, unknown>) => {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
};

const Settings = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { toast } = useToast();
  const { user, updateUserProfile, changePassword } = useAuth();

  // Expanded inline section
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  // Persisted preferences
  const [prefs, setPrefs] = useState(() => ({
    emailNotifications: true,
    desktopNotifications: true,
    aiSuggestions: true,
    ...loadPrefs(),
  }));

  // Profile form state
  const [profileName, setProfileName] = useState(user?.name || "");
  const [profileEmail, setProfileEmail] = useState(user?.email || "");

  const [tenantProfile, setTenantProfile] = useState<Tenant | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string>("");
  const [timezone, setTimezone] = useState<string>("");
  const [industry, setIndustry] = useState<string>("");
  const [integrations, setIntegrations] = useState<string>("");
  const [aiAgents, setAiAgents] = useState<string>("");
  const [isSavingTenant, setIsSavingTenant] = useState(false);

  useEffect(() => {
    const loadTenant = async () => {
      if (!user) return;
      try {
        const t = await tenantsService.getMe();
        setTenantProfile(t);
        setWorkspaceName((t.workspaceName ?? "") as string);
        setTimezone((t.timezone ?? "") as string);
        setIndustry((t.industry ?? "") as string);
        setIntegrations(Array.isArray(t.integrations) ? t.integrations.join(",") : "");
        setAiAgents(Array.isArray(t.aiAgents) ? t.aiAgents.join(",") : "");
      } catch {
        // ignore; tenant profile is optional
      }
    };
    loadTenant();
  }, [user?.id]);

  // Security form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const updatePref = useCallback((key: string, value: boolean) => {
    setPrefs((prev: Record<string, unknown>) => {
      const next = { ...prev, [key]: value };
      savePrefs(next);
      toast({ title: "Preference saved", description: `${key.replace(/([A-Z])/g, ' $1').trim()} ${value ? 'enabled' : 'disabled'}` });
      return next;
    });
  }, [toast]);

  const handleSaveProfile = async () => {
    const success = await updateUserProfile({ name: profileName, email: profileEmail });
    if (success) {
      toast({ title: "Profile updated", description: "Your profile information has been saved." });
    } else {
      toast({ variant: "destructive", title: "Update failed", description: "Could not update your profile. You may need to re-login for email changes." });
    }
  };

  const handleSaveTenantProfile = async () => {
    setIsSavingTenant(true);
    try {
      const t = await tenantsService.patchMe({
        workspaceName: workspaceName || null,
        timezone: timezone || null,
        industry: industry || null,
        integrations: integrations
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        aiAgents: aiAgents
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setTenantProfile(t);
      toast({ title: "Workspace updated", description: "Your onboarding details have been saved." });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update workspace details.",
      });
    } finally {
      setIsSavingTenant(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      toast({ variant: "destructive", title: "Missing fields", description: "Please fill in both password fields." });
      return;
    }
    if (newPassword.length < 6) {
      toast({ variant: "destructive", title: "Weak password", description: "Password must be at least 6 characters." });
      return;
    }
    const success = await changePassword(currentPassword, newPassword);
    if (success) {
      toast({ title: "Password updated", description: "Your password has been changed successfully." });
      setCurrentPassword("");
      setNewPassword("");
    } else {
      toast({ variant: "destructive", title: "Password change failed", description: "Current password may be incorrect." });
    }
  };

  const [isClearingData, setIsClearingData] = useState(false);

  const handleClearDemoData = async () => {
    if (!db) {
      toast({ variant: "destructive", title: "Not connected", description: "Firebase is not configured." });
      return;
    }
    if (!confirm("Are you sure? This will permanently delete all demo leads, campaigns, transactions, and metrics. This cannot be undone.")) {
      return;
    }

    setIsClearingData(true);
    try {
      const collections = [
        "leads", "campaigns", "content_assets", "team_members", 
        "onboarding_checklists", "revenue_history", "customer_history", "transactions"
      ];

      for (const collName of collections) {
        const snap = await getDocs(collection(db, collName));
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      // Special case for sales_metrics/current doc
      await deleteDoc(doc(db, "sales_metrics", "current"));

      toast({ title: "Database Cleared", description: "All demo data has been successfully deleted." });
      setExpandedSection(null);
    } catch (err) {
      console.error(err);
      toast({ variant: "destructive", title: "Cleanup failed", description: "An error occurred while deleting data." });
    } finally {
      setIsClearingData(false);
    }
  };

  const settingsSections = [
    {
      icon: User,
      title: t("settings.profile"),
      description: "Personal information and preferences",
      href: null,
      key: "profile",
    },
    {
      icon: Users,
      title: t("settings.teamManagement"),
      description: "Manage your team members and roles",
      href: "/settings/team",
      key: "team",
    },
    {
      icon: Bell,
      title: t("settings.notifications"),
      description: "Configure alerts and updates",
      href: null,
      key: "notifications",
    },
    {
      icon: Shield,
      title: t("settings.security"),
      description: "Password and 2FA settings",
      href: null,
      key: "security",
    },
    {
      icon: Palette,
      title: t("settings.appearance"),
      description: "Theme and display options",
      href: null,
      key: "appearance",
    },
    {
      icon: Globe,
      title: t("settings.integrations"),
      description: "Connect and manage your messaging channels",
      href: "/settings/channels",
      key: "integrations",
    },
    {
      icon: CreditCard,
      title: t("settings.billing"),
      description: "Plans and payment methods",
      href: "/settings/billing",
      key: "billing",
    },
    {
      icon: Sparkles,
      title: t("settings.whiteLabel"),
      description: "Custom branding, colors, and domain",
      href: "/settings/white-label",
      key: "whiteLabel",
    },
    {
      icon: Database,
      title: "Maintenance & Data",
      description: "Manage database state and cleanup",
      href: null,
      key: "maintenance",
    },
  ];

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6"
        >
          <h1 className="text-3xl font-bold text-foreground">{t("settings.title")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("settings.subtitle")}
          </p>
        </motion.div>

        {/* Settings Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {settingsSections.map((section, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card
                className="hover:bg-muted/50 transition-colors cursor-pointer border-border/50"
                onClick={() => {
                  if (section.href) {
                    navigate(section.href);
                  } else {
                    setExpandedSection(expandedSection === section.key ? null : section.key);
                  }
                }}
              >
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <section.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-medium">{section.title}</h3>
                      <p className="text-sm text-muted-foreground">
                        {section.description}
                      </p>
                    </div>
                  </div>
                  <div className="text-muted-foreground">
                    {section.href ? "→" : expandedSection === section.key ? "▾" : "›"}
                  </div>
                </CardContent>
              </Card>

              {/* Inline expanded panel */}
              {expandedSection === section.key && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Card className="border-primary/20">
                    <CardContent className="p-5 space-y-4">
                      {section.key === "profile" && (
                        <>
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Name</Label>
                                <Input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Your name" />
                              </div>
                              <div className="space-y-2">
                                <Label>Email</Label>
                                <Input value={profileEmail} onChange={(e) => setProfileEmail(e.target.value)} placeholder="your@email.com" />
                              </div>
                            </div>
                            <Button onClick={handleSaveProfile} className="prismicx-button-gradient">Save Profile</Button>
                          </div>

                          <div className="pt-6 border-t border-border/60" />

                          <div className="space-y-4">
                            <h3 className="text-lg font-medium">Workspace & Onboarding Details</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <Label>Workspace Name</Label>
                                <Input value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} placeholder="Workspace name" />
                              </div>
                              <div className="space-y-2">
                                <Label>Timezone</Label>
                                <Select value={timezone || ""} onValueChange={(v) => setTimezone(v)}>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select timezone" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                      <SelectItem key={tz} value={tz}>
                                        {tz}
                                      </SelectItem>
                                    ))}
                                    {timezone && !TIMEZONE_OPTIONS.includes(timezone) ? (
                                      <SelectItem value={timezone}>{timezone}</SelectItem>
                                    ) : null}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-2">
                                <Label>Industry</Label>
                                <Select value={industry || ""} onValueChange={(v) => setIndustry(v)}>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select industry" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {INDUSTRY_OPTIONS.map((opt) => (
                                      <SelectItem key={opt} value={opt}>
                                        {opt}
                                      </SelectItem>
                                    ))}
                                    {industry && !INDUSTRY_OPTIONS.includes(industry) ? (
                                      <SelectItem value={industry}>{industry}</SelectItem>
                                    ) : null}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-2">
                                <Label>Integrations (comma-separated)</Label>
                                <Input value={integrations} onChange={(e) => setIntegrations(e.target.value)} placeholder="hubspot,google,slack" />
                              </div>
                              <div className="space-y-2 md:col-span-2">
                                <Label>AI Agents (comma-separated)</Label>
                                <Input value={aiAgents} onChange={(e) => setAiAgents(e.target.value)} placeholder="email,phone,chat" />
                              </div>
                            </div>
                            <Button onClick={handleSaveTenantProfile} disabled={isSavingTenant} className="prismicx-button-gradient">
                              {isSavingTenant ? "Saving..." : "Save Workspace Details"}
                            </Button>
                          </div>
                        </>
                      )}
                      {section.key === "notifications" && (
                        <>
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="font-medium">Email Notifications</Label>
                              <p className="text-sm text-muted-foreground">Receive important updates via email</p>
                            </div>
                            <Switch checked={prefs.emailNotifications} onCheckedChange={(v) => updatePref("emailNotifications", v)} />
                          </div>
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="font-medium">Desktop Notifications</Label>
                              <p className="text-sm text-muted-foreground">Get push notifications in your browser</p>
                            </div>
                            <Switch checked={prefs.desktopNotifications} onCheckedChange={(v) => updatePref("desktopNotifications", v)} />
                          </div>
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="font-medium">AI Suggestions</Label>
                              <p className="text-sm text-muted-foreground">Get smart suggestions from Prismicx AI</p>
                            </div>
                            <Switch checked={prefs.aiSuggestions} onCheckedChange={(v) => updatePref("aiSuggestions", v)} />
                          </div>
                        </>
                      )}
                      {section.key === "security" && (
                        <>
                          <div className="space-y-4 pt-4 border-t border-border/60">
                            <h3 className="text-lg font-medium">Verification Status</h3>
                            <div className="space-y-4">
                              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50">
                                <div className="flex items-center gap-3">
                                  <Mail className="w-5 h-5 text-primary" />
                                  <div>
                                    <p className="font-medium">Email Verification</p>
                                    <p className="text-xs text-muted-foreground">{user?.emailVerified ? "Verified" : "Not verified"}</p>
                                  </div>
                                </div>
                                {!user?.emailVerified && (
                                  <Button size="sm" variant="outline" className="h-8">Verify Email</Button>
                                )}
                              </div>

                              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50">
                                <div className="flex items-center gap-3">
                                  <Globe className="w-5 h-5 text-primary" />
                                  <div>
                                    <p className="font-medium">Phone Verification</p>
                                    <p className="text-xs text-muted-foreground">{user?.phoneNumber ? user.phoneNumber : "No phone number linked"}</p>
                                  </div>
                                </div>
                                <Button size="sm" variant="outline" className="h-8">
                                  {user?.phoneNumber ? "Change" : "Add Phone"}
                                </Button>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label>Current Password</Label>
                            <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="••••••••" />
                          </div>
                          <div className="space-y-2">
                            <Label>New Password</Label>
                            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" />
                          </div>
                          <Button onClick={handleChangePassword} className="prismicx-button-gradient">Change Password</Button>
                          <p className="text-xs text-muted-foreground">Two-factor authentication can be configured once your account is verified.</p>
                        </>
                      )}
                      {section.key === "appearance" && (
                        <>
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="font-medium">Theme</Label>
                              <p className="text-sm text-muted-foreground">Toggle between light and dark mode</p>
                            </div>
                            <ThemeToggle />
                          </div>
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="font-medium">Language</Label>
                              <p className="text-sm text-muted-foreground">Choose your preferred language</p>
                            </div>
                            <LanguageSwitcher collapsed={false} variant="sidebar" />
                          </div>
                        </>
                      )}
                      {section.key === "maintenance" && (
                        <div className="space-y-4">
                          <div className="p-4 rounded-lg bg-destructive/5 border border-destructive/10">
                            <h4 className="text-sm font-semibold text-destructive flex items-center gap-2">
                              <Trash2 className="w-4 h-4" />
                              Destructive Actions
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              These actions are permanent and cannot be reversed. Use with caution.
                            </p>
                            
                            <div className="mt-4 p-3 rounded bg-background border border-border/50 flex items-center justify-between">
                              <div>
                                <p className="text-sm font-medium">Clear All Demo Data</p>
                                <p className="text-[11px] text-muted-foreground">Deletes leads, campaigns, transactions, and metrics.</p>
                              </div>
                              <Button 
                                variant="destructive" 
                                size="sm" 
                                onClick={handleClearDemoData}
                                disabled={isClearingData}
                              >
                                {isClearingData ? "Clearing..." : "Clear Now"}
                              </Button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 rounded-lg border border-border/50">
                            <div>
                              <p className="text-sm font-medium">Auto-Seeding</p>
                              <p className="text-[11px] text-muted-foreground">Status: <span className="text-destructive font-bold uppercase">Disabled</span></p>
                            </div>
                            <div className="text-[10px] bg-muted px-2 py-1 rounded text-muted-foreground">
                              MANUAL MODE
                            </div>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              )}
            </motion.div>
          ))}
        </div>

        {/* Quick Settings */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-8"
        >
          <h2 className="text-xl font-semibold mb-4">{t("settings.quickSettings")}</h2>
          <Card className="border">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-medium">{t("settings.emailNotifications")}</Label>
                  <p className="text-sm text-muted-foreground">{t("settings.emailNotificationsDesc")}</p>
                </div>
                <Switch checked={prefs.emailNotifications} onCheckedChange={(v) => updatePref("emailNotifications", v)} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-medium">{t("settings.desktopNotifications")}</Label>
                  <p className="text-sm text-muted-foreground">{t("settings.desktopNotificationsDesc")}</p>
                </div>
                <Switch checked={prefs.desktopNotifications} onCheckedChange={(v) => updatePref("desktopNotifications", v)} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-medium">{t("settings.aiSuggestions")}</Label>
                  <p className="text-sm text-muted-foreground">{t("settings.aiSuggestionsDesc")}</p>
                </div>
                <Switch checked={prefs.aiSuggestions} onCheckedChange={(v) => updatePref("aiSuggestions", v)} />
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </AppLayout>
  );
};

export default Settings;
