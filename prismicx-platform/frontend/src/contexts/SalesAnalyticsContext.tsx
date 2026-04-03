import { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from "react";
import { collection, query, orderBy, limit, onSnapshot, doc, setDoc, getDocs, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

// ==========================================
// FIREBASE-CONNECTED SALES ANALYTICS
// Reads from Firestore collections:
//   - sales_metrics (single doc "current")
//   - revenue_history (daily docs)
//   - customer_history (daily docs)
//   - transactions (from Stripe webhook sync)
//   - settings/stripe (connection status)
// Seeds demo data on first load if empty.
// ==========================================

export interface SalesMetrics {
  totalRevenue: number;
  monthlyRevenue: number;
  yearlyRevenue: number;
  revenueGrowth: number;
  totalCustomers: number;
  newCustomersThisMonth: number;
  customerGrowth: number;
  avgRevenuePerUser: number;
  churnRate: number;
  conversionRate: number;
  activePlans: { planId: string; planName: string; count: number; revenue: number }[];
}

export interface RevenueDataPoint {
  date: string;
  revenue: number;
  subscriptions: number;
  oneTime: number;
}

export interface CustomerDataPoint {
  date: string;
  total: number;
  new: number;
  churned: number;
}

export interface Transaction {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  currency: string;
  status: "succeeded" | "pending" | "failed" | "refunded";
  type: "subscription" | "one_time";
  planName?: string;
  createdAt: string;
}

export interface StripeConnection {
  isConnected: boolean;
  accountId?: string;
  accountName?: string;
  liveMode: boolean;
  connectedAt?: string;
}

interface SalesAnalyticsContextType {
  metrics: SalesMetrics;
  revenueHistory: RevenueDataPoint[];
  customerHistory: CustomerDataPoint[];
  recentTransactions: Transaction[];
  stripeConnection: StripeConnection;
  connectStripe: () => Promise<void>;
  disconnectStripe: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  isLoading: boolean;
}


// ==========================================
// SEEDING DISABED - Data now managed manually via Firebase or API
// ==========================================


const SalesAnalyticsContext = createContext<SalesAnalyticsContextType | undefined>(undefined);

export function SalesAnalyticsProvider({ children }: { children: ReactNode }) {
  const [metrics, setMetrics] = useState<SalesMetrics>({
    totalRevenue: 0,
    monthlyRevenue: 0,
    yearlyRevenue: 0,
    revenueGrowth: 0,
    totalCustomers: 0,
    newCustomersThisMonth: 0,
    customerGrowth: 0,
    avgRevenuePerUser: 0,
    churnRate: 0,
    conversionRate: 0,
    activePlans: [],
  });
  const [revenueHistory, setRevenueHistory] = useState<RevenueDataPoint[]>([]);
  const [customerHistory, setCustomerHistory] = useState<CustomerDataPoint[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [stripeConnection, setStripeConnection] = useState<StripeConnection>({ isConnected: false, liveMode: false });
  const [isLoading, setIsLoading] = useState(true);
  const seeded = useRef(false);


  useEffect(() => {
    if (!db) {
      setIsLoading(false);
      return;
    }

    const unsubs: (() => void)[] = [];

    // Sales Metrics (single doc)
    unsubs.push(onSnapshot(doc(db, "sales_metrics", "current"), (snap) => {
      if (snap.exists()) {
        setMetrics(snap.data() as SalesMetrics);
      }
      setIsLoading(false);
    }));

    // Revenue History
    unsubs.push(onSnapshot(query(collection(db, "revenue_history"), orderBy("date", "asc")), (snap) => {
      setRevenueHistory(snap.docs.map(d => d.data() as RevenueDataPoint));
    }));

    // Customer History
    unsubs.push(onSnapshot(query(collection(db, "customer_history"), orderBy("date", "asc")), (snap) => {
      setCustomerHistory(snap.docs.map(d => d.data() as CustomerDataPoint));
    }));

    // Transactions
    unsubs.push(onSnapshot(query(collection(db, "transactions"), orderBy("createdAt", "desc"), limit(50)), (snap) => {
      setRecentTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)));
    }));

    // Stripe Connection Status
    unsubs.push(onSnapshot(doc(db, "settings", "stripe"), (snap) => {
      if (snap.exists()) {
        setStripeConnection(snap.data() as StripeConnection);
      }
    }));

    return () => unsubs.forEach(u => u());
  }, []);

  const connectStripe = useCallback(async () => {
    setIsLoading(true);
    // In production: redirect to Stripe OAuth → backend stores connection → webhook writes to Firestore.
    // For now, simulate a successful connection and persist to Firestore.
    const connectionData: StripeConnection = {
      isConnected: true,
      accountId: "acct_demo123",
      accountName: "Demo Business",
      liveMode: false,
      connectedAt: new Date().toISOString(),
    };
    if (db) {
      await setDoc(doc(db, "settings", "stripe"), connectionData);
    }
    setStripeConnection(connectionData);
    setIsLoading(false);
  }, []);

  const disconnectStripe = useCallback(async () => {
    setIsLoading(true);
    const disconnected: StripeConnection = { isConnected: false, liveMode: false };
    if (db) {
      await setDoc(doc(db, "settings", "stripe"), disconnected);
    }
    setStripeConnection(disconnected);
    setIsLoading(false);
  }, []);

  const refreshMetrics = useCallback(async () => {
    setIsLoading(true);
    // Realtime listeners handle auto-refresh; this is for manual trigger feedback
    await new Promise(resolve => setTimeout(resolve, 300));
    setIsLoading(false);
  }, []);

  return (
    <SalesAnalyticsContext.Provider
      value={{
        metrics,
        revenueHistory,
        customerHistory,
        recentTransactions,
        stripeConnection,
        connectStripe,
        disconnectStripe,
        refreshMetrics,
        isLoading,
      }}
    >
      {children}
    </SalesAnalyticsContext.Provider>
  );
}

export function useSalesAnalytics() {
  const context = useContext(SalesAnalyticsContext);
  if (context === undefined) {
    throw new Error("useSalesAnalytics must be used within a SalesAnalyticsProvider");
  }
  return context;
}
