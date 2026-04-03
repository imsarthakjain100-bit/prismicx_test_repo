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

// ── Seed data generators ──
function seedMetrics(): SalesMetrics {
  return {
    totalRevenue: 125430,
    monthlyRevenue: 12540,
    yearlyRevenue: 125430,
    revenueGrowth: 23.5,
    totalCustomers: 847,
    newCustomersThisMonth: 68,
    customerGrowth: 12.3,
    avgRevenuePerUser: 148,
    churnRate: 2.4,
    conversionRate: 8.7,
    activePlans: [
      { planId: "free", planName: "Free", count: 423, revenue: 0 },
      { planId: "pro", planName: "Pro", count: 312, revenue: 15288 },
      { planId: "enterprise", planName: "Enterprise", count: 112, revenue: 22288 },
    ],
  };
}

function seedRevenueHistory(): RevenueDataPoint[] {
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - i));
    return {
      date: date.toISOString().split("T")[0],
      revenue: Math.floor(Math.random() * 2000) + 800,
      subscriptions: Math.floor(Math.random() * 1500) + 600,
      oneTime: Math.floor(Math.random() * 500) + 200,
    };
  });
}

function seedCustomerHistory(): CustomerDataPoint[] {
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - i));
    return {
      date: date.toISOString().split("T")[0],
      total: 750 + i * 3 + Math.floor(Math.random() * 10),
      new: Math.floor(Math.random() * 8) + 2,
      churned: Math.floor(Math.random() * 3),
    };
  });
}

function seedTransactions(): Omit<Transaction, "id">[] {
  return [
    { customerId: "cus_1", customerName: "John Doe", customerEmail: "john@example.com", amount: 4900, currency: "usd", status: "succeeded", type: "subscription", planName: "Pro", createdAt: new Date().toISOString() },
    { customerId: "cus_2", customerName: "Jane Smith", customerEmail: "jane@example.com", amount: 19900, currency: "usd", status: "succeeded", type: "subscription", planName: "Enterprise", createdAt: new Date(Date.now() - 3600000).toISOString() },
    { customerId: "cus_3", customerName: "Bob Wilson", customerEmail: "bob@example.com", amount: 4900, currency: "usd", status: "pending", type: "subscription", planName: "Pro", createdAt: new Date(Date.now() - 7200000).toISOString() },
    { customerId: "cus_4", customerName: "Alice Brown", customerEmail: "alice@example.com", amount: 9900, currency: "usd", status: "succeeded", type: "one_time", createdAt: new Date(Date.now() - 86400000).toISOString() },
    { customerId: "cus_5", customerName: "Charlie Davis", customerEmail: "charlie@example.com", amount: 4900, currency: "usd", status: "refunded", type: "subscription", planName: "Pro", createdAt: new Date(Date.now() - 172800000).toISOString() },
  ];
}

const SalesAnalyticsContext = createContext<SalesAnalyticsContextType | undefined>(undefined);

export function SalesAnalyticsProvider({ children }: { children: ReactNode }) {
  const [metrics, setMetrics] = useState<SalesMetrics>(seedMetrics());
  const [revenueHistory, setRevenueHistory] = useState<RevenueDataPoint[]>([]);
  const [customerHistory, setCustomerHistory] = useState<CustomerDataPoint[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [stripeConnection, setStripeConnection] = useState<StripeConnection>({ isConnected: false, liveMode: false });
  const [isLoading, setIsLoading] = useState(true);
  const seeded = useRef(false);

  // ── One-time seed ──
  useEffect(() => {
    if (!db || seeded.current) return;
    seeded.current = true;

    (async () => {
      try {
        // Seed metrics doc
        const metricsSnap = await getDocs(collection(db, "sales_metrics"));
        if (metricsSnap.empty) {
          await setDoc(doc(db, "sales_metrics", "current"), seedMetrics());
        }
        // Seed revenue history
        const revSnap = await getDocs(collection(db, "revenue_history"));
        if (revSnap.empty) {
          for (const pt of seedRevenueHistory()) {
            await addDoc(collection(db, "revenue_history"), pt);
          }
        }
        // Seed customer history
        const custSnap = await getDocs(collection(db, "customer_history"));
        if (custSnap.empty) {
          for (const pt of seedCustomerHistory()) {
            await addDoc(collection(db, "customer_history"), pt);
          }
        }
        // Seed transactions
        const txnSnap = await getDocs(collection(db, "transactions"));
        if (txnSnap.empty) {
          for (const t of seedTransactions()) {
            await addDoc(collection(db, "transactions"), t);
          }
        }
      } catch (err) {
        console.warn("[SalesAnalytics] Seed error:", err);
      }
    })();
  }, []);

  // ── Realtime subscriptions ──
  useEffect(() => {
    if (!db) {
      // No Firebase, use local seeds
      setRevenueHistory(seedRevenueHistory());
      setCustomerHistory(seedCustomerHistory());
      setRecentTransactions(seedTransactions().map((t, i) => ({ ...t, id: `txn_${i + 1}` })));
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
