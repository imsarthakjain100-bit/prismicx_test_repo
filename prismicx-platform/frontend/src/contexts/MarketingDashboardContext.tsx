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
// SEEDING DISABED - Data now managed manually via Firebase or API
// ==========================================


export function MarketingDashboardProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [onboardingChecklists, setOnboardingChecklists] = useState<OnboardingChecklist[]>([]);
  const [contentAssets, setContentAssets] = useState<ContentAsset[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const seeded = useRef(false);


  useEffect(() => {
    if (!db) {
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
