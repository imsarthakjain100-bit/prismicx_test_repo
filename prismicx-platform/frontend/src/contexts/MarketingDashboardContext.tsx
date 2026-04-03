import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect, useRef } from "react";
import { collection, addDoc, updateDoc, doc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, getDocs, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

// ==========================================
// FIREBASE-CONNECTED MARKETING DASHBOARD
// All CRUD operations persist to Firestore.
// When a collection is empty, seed data is written once.
// ==========================================

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  source: "whatsapp" | "email" | "webchat" | "forms" | "api" | "referral";
  status: "new" | "contacted" | "qualified" | "trial" | "activated" | "paid" | "lost";
  assignedTo?: string;
  score: number;
  createdAt: string;
  lastActivity: string;
  notes?: string;
}

export interface Campaign {
  id: string;
  name: string;
  type: "whatsapp" | "email" | "sms" | "social";
  status: "draft" | "scheduled" | "active" | "paused" | "completed";
  templateId?: string;
  targetCount: number;
  sentCount: number;
  openRate: number;
  responseRate: number;
  createdAt: string;
  scheduledAt?: string;
}

export interface OnboardingChecklist {
  productId: string;
  productName: string;
  steps: {
    id: string;
    label: string;
    completed: boolean;
  }[];
  activationRate: number;
}

export interface ContentAsset {
  id: string;
  name: string;
  type: "pitch-deck" | "one-pager" | "video" | "faq" | "pricing" | "case-study";
  url: string;
  version: string;
  downloads: number;
  lastUpdated: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: "admin" | "marketer" | "sales" | "partner";
  avatar?: string;
  metrics: {
    leadsContacted: number;
    trialsActivated: number;
    paidConversions: number;
    revenueInfluenced: number;
  };
}

export interface FunnelMetrics {
  leads: number;
  trials: number;
  activated: number;
  paid: number;
  conversionRate: number;
}

interface MarketingDashboardContextType {
  // Leads
  leads: Lead[];
  addLead: (lead: Omit<Lead, "id" | "createdAt" | "lastActivity">) => void;
  updateLead: (id: string, updates: Partial<Lead>) => void;
  deleteLead: (id: string) => void;

  // Campaigns
  campaigns: Campaign[];
  addCampaign: (campaign: Omit<Campaign, "id" | "createdAt">) => void;
  updateCampaign: (id: string, updates: Partial<Campaign>) => void;

  // Onboarding
  onboardingChecklists: OnboardingChecklist[];
  updateOnboardingStep: (productId: string, stepId: string, completed: boolean) => void;

  // Content
  contentAssets: ContentAsset[];
  addContentAsset: (asset: Omit<ContentAsset, "id" | "downloads" | "lastUpdated">) => void;

  // Team
  teamMembers: TeamMember[];

  // Funnel
  funnelMetrics: FunnelMetrics;

  // AI Recommendations
  aiRecommendations: Array<{
    id: string;
    type: "lead-score" | "outreach-time" | "follow-up" | "upgrade";
    message: string;
    leadId?: string;
    priority: "high" | "medium" | "low";
  }>;

  // State
  isLoading: boolean;
  refreshData: () => Promise<void>;
}

const MarketingDashboardContext = createContext<MarketingDashboardContextType | undefined>(undefined);

// ==========================================
// Seed data generators (used to populate Firestore once)
// ==========================================
function generateSeedLeads(): Omit<Lead, "id">[] {
  const sources: Lead["source"][] = ["whatsapp", "email", "webchat", "forms", "api", "referral"];
  const statuses: Lead["status"][] = ["new", "contacted", "qualified", "trial", "activated", "paid", "lost"];
  const names = [
    "John Smith", "Maria Garcia", "David Chen", "Sarah Johnson", "Michael Brown",
    "Emily Davis", "James Wilson", "Lisa Anderson", "Robert Taylor", "Jennifer Martinez"
  ];

  return names.map((name, i) => ({
    name,
    email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
    phone: `+1555${String(1000000 + i).slice(1)}`,
    company: ["Acme Corp", "TechStart", "GlobalInc", "LocalBiz", "StartupXYZ"][i % 5],
    source: sources[i % sources.length],
    status: statuses[i % statuses.length],
    assignedTo: ["tm-1", "tm-2", "tm-3"][i % 3],
    score: Math.floor(Math.random() * 50) + 50,
    createdAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    lastActivity: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
  }));
}

function generateSeedCampaigns(): Omit<Campaign, "id">[] {
  return [
    {
      name: "WhatsApp Welcome Series",
      type: "whatsapp",
      status: "active",
      targetCount: 500,
      sentCount: 423,
      openRate: 89,
      responseRate: 34,
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      name: "Trial Activation Email",
      type: "email",
      status: "active",
      targetCount: 200,
      sentCount: 200,
      openRate: 45,
      responseRate: 12,
      createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      name: "Enterprise Demo Outreach",
      type: "email",
      status: "scheduled",
      targetCount: 50,
      sentCount: 0,
      openRate: 0,
      responseRate: 0,
      createdAt: new Date().toISOString(),
      scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
}

function generateSeedContent(): Omit<ContentAsset, "id">[] {
  return [
    { name: "PRISMICX AI Sales Deck", type: "pitch-deck", url: "/assets/deck.pdf", version: "2.4", downloads: 234, lastUpdated: "2026-01-15" },
    { name: "WhatsApp CRM One-Pager", type: "one-pager", url: "/assets/whatsapp.pdf", version: "1.2", downloads: 156, lastUpdated: "2026-01-20" },
    { name: "Platform Demo Video", type: "video", url: "/assets/demo.mp4", version: "3.0", downloads: 89, lastUpdated: "2026-01-10" },
    { name: "Pricing FAQ", type: "faq", url: "/assets/faq.pdf", version: "1.5", downloads: 312, lastUpdated: "2026-01-25" },
    { name: "Enterprise Case Study", type: "case-study", url: "/assets/case.pdf", version: "1.0", downloads: 67, lastUpdated: "2026-01-18" },
  ];
}

function generateSeedTeam(): TeamMember[] {
  return [
    {
      id: "tm-1",
      name: "Alice Johnson",
      role: "marketer",
      metrics: { leadsContacted: 145, trialsActivated: 34, paidConversions: 12, revenueInfluenced: 24500 },
    },
    {
      id: "tm-2",
      name: "Bob Williams",
      role: "sales",
      metrics: { leadsContacted: 89, trialsActivated: 28, paidConversions: 18, revenueInfluenced: 42000 },
    },
    {
      id: "tm-3",
      name: "Carol Davis",
      role: "marketer",
      metrics: { leadsContacted: 167, trialsActivated: 41, paidConversions: 15, revenueInfluenced: 31200 },
    },
  ];
}

function generateSeedOnboarding(): OnboardingChecklist[] {
  return [
    {
      productId: "whatsapp-crm",
      productName: "WhatsApp CRM",
      steps: [
        { id: "1", label: "Connect WhatsApp Business", completed: true },
        { id: "2", label: "Import contacts", completed: true },
        { id: "3", label: "Send first message", completed: false },
        { id: "4", label: "Set up automation", completed: false },
      ],
      activationRate: 68,
    },
    {
      productId: "events",
      productName: "Events & Ticketing",
      steps: [
        { id: "1", label: "Create first event", completed: true },
        { id: "2", label: "Configure ticketing", completed: true },
        { id: "3", label: "Share event link", completed: true },
        { id: "4", label: "First ticket sale", completed: false },
      ],
      activationRate: 82,
    },
    {
      productId: "church",
      productName: "Church Management",
      steps: [
        { id: "1", label: "Add church profile", completed: true },
        { id: "2", label: "Import members", completed: false },
        { id: "3", label: "Set up giving", completed: false },
        { id: "4", label: "First donation", completed: false },
      ],
      activationRate: 45,
    },
  ];
}

// ==========================================
// Helper: seed a Firestore collection if empty
// ==========================================
async function seedCollectionIfEmpty<T extends Record<string, unknown>>(
  collectionName: string,
  seedData: T[],
): Promise<void> {
  if (!db) return;
  try {
    const snap = await getDocs(collection(db, collectionName));
    if (snap.empty) {
      for (const item of seedData) {
        await addDoc(collection(db, collectionName), item);
      }
      console.log(`[Marketing] Seeded ${seedData.length} docs into ${collectionName}`);
    }
  } catch (err) {
    console.warn(`[Marketing] Failed to seed ${collectionName}:`, err);
  }
}

export function MarketingDashboardProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [onboardingChecklists, setOnboardingChecklists] = useState<OnboardingChecklist[]>([]);
  const [contentAssets, setContentAssets] = useState<ContentAsset[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const seeded = useRef(false);

  // ── One-time seed ──
  useEffect(() => {
    if (!db || seeded.current) return;
    seeded.current = true;
    (async () => {
      await seedCollectionIfEmpty("leads", generateSeedLeads() as any[]);
      await seedCollectionIfEmpty("campaigns", generateSeedCampaigns() as any[]);
      await seedCollectionIfEmpty("content_assets", generateSeedContent() as any[]);
      // Team & onboarding use doc IDs
      try {
        const teamSnap = await getDocs(collection(db, "team_members"));
        if (teamSnap.empty) {
          for (const m of generateSeedTeam()) {
            await setDoc(doc(db, "team_members", m.id), m);
          }
        }
        const obSnap = await getDocs(collection(db, "onboarding_checklists"));
        if (obSnap.empty) {
          for (const ob of generateSeedOnboarding()) {
            await setDoc(doc(db, "onboarding_checklists", ob.productId), ob);
          }
        }
      } catch (e) {
        console.warn("[Marketing] Seed error:", e);
      }
    })();
  }, []);

  // ── Realtime subscriptions ──
  useEffect(() => {
    if (!db) {
      // Fallback: no Firebase → use in-memory seed data
      setLeads(generateSeedLeads().map((l, i) => ({ ...l, id: `lead-${i + 1}` })));
      setCampaigns(generateSeedCampaigns().map((c, i) => ({ ...c, id: `camp-${i + 1}` })));
      setContentAssets(generateSeedContent().map((a, i) => ({ ...a, id: `asset-${i + 1}` })));
      setTeamMembers(generateSeedTeam());
      setOnboardingChecklists(generateSeedOnboarding());
      setIsLoading(false);
      return;
    }

    const unsubs: (() => void)[] = [];

    // Leads
    unsubs.push(onSnapshot(query(collection(db, "leads"), orderBy("createdAt", "desc")), (snap) => {
      setLeads(snap.docs.map(d => ({ id: d.id, ...d.data() } as Lead)));
      setIsLoading(false);
    }));

    // Campaigns
    unsubs.push(onSnapshot(query(collection(db, "campaigns"), orderBy("createdAt", "desc")), (snap) => {
      setCampaigns(snap.docs.map(d => ({ id: d.id, ...d.data() } as Campaign)));
    }));

    // Content Assets
    unsubs.push(onSnapshot(query(collection(db, "content_assets"), orderBy("lastUpdated", "desc")), (snap) => {
      setContentAssets(snap.docs.map(d => ({ id: d.id, ...d.data() } as ContentAsset)));
    }));

    // Team Members
    unsubs.push(onSnapshot(collection(db, "team_members"), (snap) => {
      setTeamMembers(snap.docs.map(d => ({ id: d.id, ...d.data() } as TeamMember)));
    }));

    // Onboarding Checklists
    unsubs.push(onSnapshot(collection(db, "onboarding_checklists"), (snap) => {
      setOnboardingChecklists(snap.docs.map(d => (d.data() as OnboardingChecklist)));
    }));

    return () => unsubs.forEach(u => u());
  }, []);

  const funnelMetrics: FunnelMetrics = {
    leads: leads.length,
    trials: leads.filter(l => ["trial", "activated", "paid"].includes(l.status)).length,
    activated: leads.filter(l => ["activated", "paid"].includes(l.status)).length,
    paid: leads.filter(l => l.status === "paid").length,
    conversionRate: leads.length > 0 ? Math.round((leads.filter(l => l.status === "paid").length / leads.length) * 100) : 0,
  };

  const aiRecommendations = [
    { id: "ai-1", type: "lead-score" as const, message: "John Smith has high engagement - schedule a demo call", leadId: "lead-1", priority: "high" as const },
    { id: "ai-2", type: "outreach-time" as const, message: "Best time to contact Maria Garcia: 2-4 PM EST", leadId: "lead-2", priority: "medium" as const },
    { id: "ai-3", type: "follow-up" as const, message: "David Chen hasn't responded in 5 days - send follow-up", leadId: "lead-3", priority: "high" as const },
    { id: "ai-4", type: "upgrade" as const, message: "TechStart is ready for Pro plan upgrade based on usage", priority: "medium" as const },
  ];

  // ── CRUD Operations (all Firebase-first) ──

  const addLead = useCallback(async (lead: Omit<Lead, "id" | "createdAt" | "lastActivity">) => {
    const now = new Date().toISOString();
    const data = { ...lead, createdAt: now, lastActivity: now };
    if (db) {
      await addDoc(collection(db, "leads"), data);
    } else {
      setLeads(prev => [{ ...data, id: `lead-${Date.now()}` }, ...prev]);
    }
  }, []);

  const updateLead = useCallback(async (id: string, updates: Partial<Lead>) => {
    const data = { ...updates, lastActivity: new Date().toISOString() };
    if (db) {
      await updateDoc(doc(db, "leads", id), data);
    } else {
      setLeads(prev => prev.map(l => l.id === id ? { ...l, ...data } : l));
    }
  }, []);

  const deleteLead = useCallback(async (id: string) => {
    if (db) {
      await deleteDoc(doc(db, "leads", id));
    } else {
      setLeads(prev => prev.filter(l => l.id !== id));
    }
  }, []);

  const addCampaign = useCallback(async (campaign: Omit<Campaign, "id" | "createdAt">) => {
    const data = { ...campaign, createdAt: new Date().toISOString() };
    if (db) {
      await addDoc(collection(db, "campaigns"), data);
    } else {
      setCampaigns(prev => [{ ...data, id: `camp-${Date.now()}` }, ...prev]);
    }
  }, []);

  const updateCampaign = useCallback(async (id: string, updates: Partial<Campaign>) => {
    if (db) {
      await updateDoc(doc(db, "campaigns", id), updates as Record<string, unknown>);
    } else {
      setCampaigns(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
    }
  }, []);

  const updateOnboardingStep = useCallback(async (productId: string, stepId: string, completed: boolean) => {
    setOnboardingChecklists(prev => prev.map(checklist => {
      if (checklist.productId === productId) {
        const updated = {
          ...checklist,
          steps: checklist.steps.map(step => step.id === stepId ? { ...step, completed } : step),
        };
        // Persist to Firestore
        if (db) {
          setDoc(doc(db, "onboarding_checklists", productId), updated).catch(console.error);
        }
        return updated;
      }
      return checklist;
    }));
  }, []);

  const addContentAsset = useCallback(async (asset: Omit<ContentAsset, "id" | "downloads" | "lastUpdated">) => {
    const data = { ...asset, downloads: 0, lastUpdated: new Date().toISOString().split("T")[0] };
    if (db) {
      await addDoc(collection(db, "content_assets"), data);
    } else {
      setContentAssets(prev => [{ ...data, id: `asset-${Date.now()}` }, ...prev]);
    }
  }, []);

  const refreshData = useCallback(async () => {
    setIsLoading(true);
    // Firestore listeners handle auto-refresh; this is just for the loading spinner
    await new Promise(resolve => setTimeout(resolve, 300));
    setIsLoading(false);
  }, []);

  return (
    <MarketingDashboardContext.Provider
      value={{
        leads,
        addLead,
        updateLead,
        deleteLead,
        campaigns,
        addCampaign,
        updateCampaign,
        onboardingChecklists,
        updateOnboardingStep,
        contentAssets,
        addContentAsset,
        teamMembers,
        funnelMetrics,
        aiRecommendations,
        isLoading,
        refreshData,
      }}
    >
      {children}
    </MarketingDashboardContext.Provider>
  );
}

export function useMarketingDashboard() {
  const context = useContext(MarketingDashboardContext);
  if (!context) {
    throw new Error("useMarketingDashboard must be used within MarketingDashboardProvider");
  }
  return context;
}
