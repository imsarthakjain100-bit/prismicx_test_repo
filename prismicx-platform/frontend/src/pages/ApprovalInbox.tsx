import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  ChevronRight,
  AlertTriangle,
  Zap,
  User,
  Calendar,
  MessageSquare,
  ArrowUpRight,
  Inbox as InboxIcon,
  RotateCcw,
  Eye,
  Shield,
} from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";

/* ───────────────────────────── Types ───────────────────────────── */
interface ApprovalTask {
  id: string;
  workflowName: string;
  workflowId: string;
  runId: string;
  nodeId: string;
  nodeLabel: string;
  requestedBy: string;
  requestedAt: string;
  priority: "urgent" | "high" | "normal" | "low";
  status: "pending" | "approved" | "rejected" | "expired";
  description: string;
  context: Record<string, unknown>;
  approver?: string;
  decidedAt?: string;
  comment?: string;
  expiresAt?: string;
}

/* ───────────────────────── Demo seed data ─────────────────────── */
const SEED_TASKS: ApprovalTask[] = [
  {
    id: "appr-001",
    workflowName: "Enterprise Onboarding",
    workflowId: "wf-101",
    runId: "run-5001",
    nodeId: "node-approve-1",
    nodeLabel: "Manager Sign-Off",
    requestedBy: "alice@prismicx.com",
    requestedAt: new Date(Date.now() - 25 * 60000).toISOString(),
    priority: "urgent",
    status: "pending",
    description:
      "New enterprise customer TechCorp requires final approval before account provisioning.",
    context: {
      customerName: "TechCorp Inc",
      plan: "Enterprise",
      seats: 250,
      annualValue: "$124,500",
    },
    expiresAt: new Date(Date.now() + 4 * 3600000).toISOString(),
  },
  {
    id: "appr-002",
    workflowName: "Invoice Processing",
    workflowId: "wf-102",
    runId: "run-5002",
    nodeId: "node-approve-2",
    nodeLabel: "Finance Approval",
    requestedBy: "bob@prismicx.com",
    requestedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    priority: "high",
    status: "pending",
    description:
      'Invoice #INV-2024-0847 for vendor "CloudServe Ltd" exceeds the auto-approval threshold of $5,000.',
    context: {
      invoiceId: "INV-2024-0847",
      vendor: "CloudServe Ltd",
      amount: "$12,340.00",
      category: "Infrastructure",
    },
    expiresAt: new Date(Date.now() + 24 * 3600000).toISOString(),
  },
  {
    id: "appr-003",
    workflowName: "Lead Qualification",
    workflowId: "wf-103",
    runId: "run-5003",
    nodeId: "node-approve-3",
    nodeLabel: "Sales Director Review",
    requestedBy: "carol@prismicx.com",
    requestedAt: new Date(Date.now() - 5 * 3600000).toISOString(),
    priority: "normal",
    status: "pending",
    description:
      "AI-scored lead scored 92/100 — requires manual review before enterprise demo is scheduled.",
    context: {
      leadName: "Sarah Chen",
      company: "MegaFinance Corp",
      aiScore: 92,
      channel: "WebChat",
    },
  },
  {
    id: "appr-004",
    workflowName: "Deployment Pipeline",
    workflowId: "wf-104",
    runId: "run-5004",
    nodeId: "node-approve-4",
    nodeLabel: "Release Gate",
    requestedBy: "dave@prismicx.com",
    requestedAt: new Date(Date.now() - 12 * 3600000).toISOString(),
    priority: "normal",
    status: "pending",
    description:
      "Production release v2.14.0 passed all CI checks and staging smoke tests. Awaiting manual go/no-go.",
    context: {
      version: "v2.14.0",
      commitCount: 47,
      testsPassed: "142/142",
      deployTarget: "production-us-east",
    },
  },
  {
    id: "appr-005",
    workflowName: "Refund Request",
    workflowId: "wf-105",
    runId: "run-4990",
    nodeId: "node-approve-5",
    nodeLabel: "Support Lead Review",
    requestedBy: "emma@prismicx.com",
    requestedAt: new Date(Date.now() - 48 * 3600000).toISOString(),
    priority: "low",
    status: "approved",
    description: "Customer requested a refund for unused portion of annual plan.",
    context: {
      customer: "John Doe",
      refundAmount: "$340.00",
      reason: "Downgrading to free tier",
    },
    approver: "finance-team@prismicx.com",
    decidedAt: new Date(Date.now() - 24 * 3600000).toISOString(),
    comment: "Approved — customer retention attempted, customer confirmed.",
  },
  {
    id: "appr-006",
    workflowName: "Access Request",
    workflowId: "wf-106",
    runId: "run-4985",
    nodeId: "node-approve-6",
    nodeLabel: "Security Approval",
    requestedBy: "frank@prismicx.com",
    requestedAt: new Date(Date.now() - 72 * 3600000).toISOString(),
    priority: "high",
    status: "rejected",
    description: "Request for admin-level database access to production cluster.",
    context: {
      requestor: "Frank Miller",
      accessLevel: "admin",
      resource: "prod-db-cluster-1",
      justification: "Debugging performance issue",
    },
    approver: "security@prismicx.com",
    decidedAt: new Date(Date.now() - 60 * 3600000).toISOString(),
    comment:
      "Rejected — read-only access granted instead. Admin access requires VP approval.",
  },
];

/* ──────────────────────── Helper Components ───────────────────── */
function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function timeUntil(dateStr: string): string {
  const diff = new Date(dateStr).getTime() - Date.now();
  if (diff <= 0) return "expired";
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 1) {
    const mins = Math.floor(diff / 60000);
    return `${mins}m left`;
  }
  if (hrs < 24) return `${hrs}h left`;
  return `${Math.floor(hrs / 24)}d left`;
}

const priorityConfig = {
  urgent: {
    color: "bg-red-500/15 text-red-400 border-red-500/30",
    dot: "bg-red-500",
    icon: AlertTriangle,
  },
  high: {
    color: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    dot: "bg-orange-500",
    icon: Zap,
  },
  normal: {
    color: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    dot: "bg-blue-500",
    icon: Clock,
  },
  low: {
    color: "bg-slate-500/15 text-slate-400 border-slate-500/30",
    dot: "bg-slate-500",
    icon: Clock,
  },
};

const statusConfig = {
  pending: { color: "bg-amber-500/15 text-amber-400", label: "Pending" },
  approved: { color: "bg-emerald-500/15 text-emerald-400", label: "Approved" },
  rejected: { color: "bg-red-500/15 text-red-400", label: "Rejected" },
  expired: { color: "bg-slate-500/15 text-slate-400", label: "Expired" },
};

/* ═════════════════════════ MAIN COMPONENT ════════════════════════ */
const ApprovalInbox = () => {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<ApprovalTask[]>(SEED_TASKS);
  const [search, setSearch] = useState("");
  const [selectedTab, setSelectedTab] = useState("pending");
  const [selectedTask, setSelectedTask] = useState<ApprovalTask | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [comment, setComment] = useState("");
  const [processing, setProcessing] = useState(false);

  /* ── Derived data ── */
  const pendingCount = tasks.filter((t) => t.status === "pending").length;
  const resolvedCount = tasks.filter((t) => t.status !== "pending").length;

  const filteredTasks = useMemo(() => {
    let list = tasks;
    // Tab filter
    if (selectedTab === "pending") list = list.filter((t) => t.status === "pending");
    else if (selectedTab === "resolved")
      list = list.filter((t) => t.status !== "pending");
    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.workflowName.toLowerCase().includes(q) ||
          t.nodeLabel.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.requestedBy.toLowerCase().includes(q)
      );
    }
    // Sort by priority weight then recency
    const pw: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
    return list.sort(
      (a, b) =>
        (pw[a.priority] ?? 2) - (pw[b.priority] ?? 2) ||
        new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
    );
  }, [tasks, selectedTab, search]);

  /* ── Actions ── */
  const handleDecision = async (taskId: string, decision: "approved" | "rejected") => {
    setProcessing(true);
    // Simulated API call
    await new Promise((r) => setTimeout(r, 800));
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: decision,
              decidedAt: new Date().toISOString(),
              approver: "you@prismicx.com",
              comment: comment || undefined,
            }
          : t
      )
    );
    setProcessing(false);
    setShowDetail(false);
    setComment("");
    toast({
      title: decision === "approved" ? "✅ Approved" : "❌ Rejected",
      description: `Task "${selectedTask?.nodeLabel}" has been ${decision}.`,
    });
  };

  const openDetail = (task: ApprovalTask) => {
    setSelectedTask(task);
    setShowDetail(true);
    setComment("");
  };

  /* ── Stats cards ── */
  const stats = [
    {
      label: "Pending",
      value: pendingCount,
      icon: Clock,
      gradient: "from-amber-500/20 to-orange-500/20",
      border: "border-amber-500/30",
      text: "text-amber-400",
    },
    {
      label: "Urgent",
      value: tasks.filter((t) => t.status === "pending" && t.priority === "urgent").length,
      icon: AlertTriangle,
      gradient: "from-red-500/20 to-pink-500/20",
      border: "border-red-500/30",
      text: "text-red-400",
    },
    {
      label: "Resolved Today",
      value: tasks.filter(
        (t) =>
          t.status !== "pending" &&
          t.decidedAt &&
          new Date(t.decidedAt).toDateString() === new Date().toDateString()
      ).length,
      icon: CheckCircle2,
      gradient: "from-emerald-500/20 to-teal-500/20",
      border: "border-emerald-500/30",
      text: "text-emerald-400",
    },
    {
      label: "Total",
      value: tasks.length,
      icon: InboxIcon,
      gradient: "from-violet-500/20 to-indigo-500/20",
      border: "border-violet-500/30",
      text: "text-violet-400",
    },
  ];

  return (
    <AppLayout>
      <div className="flex flex-col gap-6 pb-8">
        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div>
            <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 shadow-lg shadow-amber-500/25">
                <Shield className="w-5 h-5 text-white" />
              </span>
              Approval Inbox
            </h1>
            <p className="text-muted-foreground mt-1.5">
              Review and act on pending workflow approvals
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="approval-search"
                placeholder="Search approvals..."
                className="pl-10 w-64 bg-card border-border/50"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </motion.div>

        {/* ── Stats row ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
            >
              <Card
                className={`relative overflow-hidden border ${s.border} bg-gradient-to-br ${s.gradient} backdrop-blur-sm`}
              >
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      {s.label}
                    </p>
                    <p className={`text-2xl font-bold mt-1 ${s.text}`}>{s.value}</p>
                  </div>
                  <s.icon className={`w-8 h-8 ${s.text} opacity-60`} />
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* ── Tabs + Task list ── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Tabs value={selectedTab} onValueChange={setSelectedTab}>
            <TabsList className="bg-card/80 border border-border/50 mb-4">
              <TabsTrigger value="pending" className="gap-2 data-[state=active]:bg-amber-500/15 data-[state=active]:text-amber-400">
                <Clock className="w-4 h-4" /> Pending
                {pendingCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                    {pendingCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="resolved" className="gap-2 data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Resolved
                {resolvedCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/80 text-white">
                    {resolvedCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="all" className="gap-2">
                <InboxIcon className="w-4 h-4" /> All
              </TabsTrigger>
            </TabsList>

            <TabsContent value={selectedTab} className="mt-0">
              <AnimatePresence mode="popLayout">
                {filteredTasks.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center justify-center py-20 text-center"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center mb-4">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground">
                      All caught up!
                    </h3>
                    <p className="text-muted-foreground mt-1 text-sm max-w-sm">
                      {selectedTab === "pending"
                        ? "No pending approvals — you're ahead of the curve."
                        : "No tasks match your search."}
                    </p>
                  </motion.div>
                ) : (
                  <div className="space-y-3">
                    {filteredTasks.map((task, i) => {
                      const pc = priorityConfig[task.priority];
                      const sc = statusConfig[task.status];
                      const PIcon = pc.icon;
                      return (
                        <motion.div
                          key={task.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20, height: 0 }}
                          transition={{ delay: i * 0.04, type: "spring", stiffness: 300, damping: 30 }}
                          layout
                        >
                          <Card
                            className={`group cursor-pointer border transition-all duration-200 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/30 ${
                              task.status === "pending"
                                ? "border-border/50 bg-card"
                                : "border-border/30 bg-card/60"
                            }`}
                            onClick={() => openDetail(task)}
                          >
                            <CardContent className="p-4 sm:p-5 flex items-center gap-4">
                              {/* Priority indicator */}
                              <div className="hidden sm:flex">
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${pc.color} border`}
                                >
                                  <PIcon className="w-4 h-4" />
                                </div>
                              </div>

                              {/* Content */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <span className="font-semibold text-foreground truncate">
                                    {task.nodeLabel}
                                  </span>
                                  <Badge variant="outline" className={`text-[10px] ${pc.color}`}>
                                    {task.priority}
                                  </Badge>
                                  <Badge variant="outline" className={`text-[10px] ${sc.color}`}>
                                    {sc.label}
                                  </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground line-clamp-1">
                                  {task.description}
                                </p>
                                <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                  <span className="flex items-center gap-1">
                                    <Zap className="w-3 h-3" /> {task.workflowName}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <User className="w-3 h-3" /> {task.requestedBy.split("@")[0]}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Calendar className="w-3 h-3" /> {timeAgo(task.requestedAt)}
                                  </span>
                                  {task.expiresAt && task.status === "pending" && (
                                    <span className="flex items-center gap-1 text-amber-400">
                                      <Clock className="w-3 h-3" /> {timeUntil(task.expiresAt)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Quick actions */}
                              <div className="flex items-center gap-2">
                                {task.status === "pending" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="text-emerald-400 hover:bg-emerald-500/15 hover:text-emerald-300"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDecision(task.id, "approved");
                                        setSelectedTask(task);
                                      }}
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="text-red-400 hover:bg-red-500/15 hover:text-red-300"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDecision(task.id, "rejected");
                                        setSelectedTask(task);
                                      }}
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </Button>
                                  </>
                                )}
                                <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </AnimatePresence>
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>

      {/* ═══════════ Detail Dialog ═══════════ */}
      <Dialog open={showDetail} onOpenChange={setShowDetail}>
        <DialogContent className="sm:max-w-[600px] bg-card border-border/60 max-h-[90vh]">
          {selectedTask && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      priorityConfig[selectedTask.priority].color
                    } border`}
                  >
                    {(() => {
                      const Icon = priorityConfig[selectedTask.priority].icon;
                      return <Icon className="w-4 h-4" />;
                    })()}
                  </div>
                  <div>
                    <DialogTitle className="text-lg">
                      {selectedTask.nodeLabel}
                    </DialogTitle>
                    <DialogDescription>
                      {selectedTask.workflowName} · Run {selectedTask.runId}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <ScrollArea className="max-h-[50vh] pr-4">
                <div className="space-y-5 py-2">
                  {/* Status + Priority badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className={`${statusConfig[selectedTask.status].color}`}
                    >
                      {statusConfig[selectedTask.status].label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`${priorityConfig[selectedTask.priority].color}`}
                    >
                      {selectedTask.priority.charAt(0).toUpperCase() +
                        selectedTask.priority.slice(1)}{" "}
                      Priority
                    </Badge>
                    {selectedTask.expiresAt && selectedTask.status === "pending" && (
                      <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30">
                        <Clock className="w-3 h-3 mr-1" />
                        {timeUntil(selectedTask.expiresAt)}
                      </Badge>
                    )}
                  </div>

                  {/* Description */}
                  <div>
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                      Description
                    </h4>
                    <p className="text-sm text-foreground leading-relaxed">
                      {selectedTask.description}
                    </p>
                  </div>

                  <Separator className="bg-border/30" />

                  {/* Context data */}
                  <div>
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                      Context Data
                    </h4>
                    <div className="rounded-lg border border-border/40 bg-background/50 overflow-hidden">
                      {Object.entries(selectedTask.context).map(
                        ([key, value], idx) => (
                          <div
                            key={key}
                            className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                              idx > 0 ? "border-t border-border/30" : ""
                            }`}
                          >
                            <span className="text-muted-foreground capitalize">
                              {key.replace(/([A-Z])/g, " $1").trim()}
                            </span>
                            <span className="font-medium text-foreground">
                              {String(value)}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <Separator className="bg-border/30" />

                  {/* Meta info */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <User className="w-3.5 h-3.5" />
                      <span>
                        Requested by:{" "}
                        <span className="text-foreground">
                          {selectedTask.requestedBy}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{timeAgo(selectedTask.requestedAt)}</span>
                    </div>
                    {selectedTask.approver && (
                      <>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Shield className="w-3.5 h-3.5" />
                          <span>
                            Decided by:{" "}
                            <span className="text-foreground">
                              {selectedTask.approver}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>
                            {selectedTask.decidedAt
                              ? timeAgo(selectedTask.decidedAt)
                              : "—"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Previous comment if resolved */}
                  {selectedTask.comment && (
                    <div className="rounded-lg bg-background/50 border border-border/40 p-3">
                      <div className="flex items-center gap-2 mb-1 text-xs text-muted-foreground">
                        <MessageSquare className="w-3 h-3" /> Decision Comment
                      </div>
                      <p className="text-sm text-foreground">
                        {selectedTask.comment}
                      </p>
                    </div>
                  )}

                  {/* Comment input for pending tasks */}
                  {selectedTask.status === "pending" && (
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                        Add Comment (optional)
                      </h4>
                      <Textarea
                        id="approval-comment"
                        placeholder="Add a note explaining your decision..."
                        className="bg-background/50 border-border/40 min-h-[80px]"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* Action buttons */}
              {selectedTask.status === "pending" && (
                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setShowDetail(false)}
                    className="border-border/50"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => handleDecision(selectedTask.id, "rejected")}
                    disabled={processing}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    {processing ? (
                      <RotateCcw className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <XCircle className="w-4 h-4 mr-2" />
                    )}
                    Reject
                  </Button>
                  <Button
                    onClick={() => handleDecision(selectedTask.id, "approved")}
                    disabled={processing}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {processing ? (
                      <RotateCcw className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                    )}
                    Approve
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default ApprovalInbox;
