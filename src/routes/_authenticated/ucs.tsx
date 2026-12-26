import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  History,
  Play,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "@/hooks/use-session";
import { ucsApi, type UcsProfile } from "@/lib/ucs.functions";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/ucs")({
  head: () => ({
    meta: [{ title: "Unity Credit Score (UCS) | Super Admin" }],
  }),
  component: UcsManagementPage,
});

type TabKey = "overview" | "members" | "assessments" | "events" | "tiers" | "audit" | "settings";

function scoreBadgeVariant(score: number) {
  if (score >= 750) return "default";
  if (score >= 500) return "secondary";
  return "destructive";
}

function UcsManagementPage() {
  const { roles } = useSession();
  const isSuperAdmin = roles.includes("super_admin");
  const qc = useQueryClient();

  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eligFilter, setEligFilter] = useState("all");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  // Adjustment / Default / Eligibility modal states inside Member Detail
  const [adjDelta, setAdjDelta] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [defaultLoanId, setDefaultLoanId] = useState("");
  const [defaultReason, setDefaultReason] = useState("");
  const [eligDecision, setEligDecision] = useState<"approved" | "hold" | "rejected" | "revoked">("approved");
  const [eligTierId, setEligTierId] = useState("");
  const [eligLimit, setEligLimit] = useState("");
  const [eligRemarks, setEligRemarks] = useState("");
  const [eligAuthorizeNotify, setEligAuthorizeNotify] = useState(false);
  const [eligException, setEligException] = useState(false);

  // Manual Score Generation modal states
  const [manualMemberId, setManualMemberId] = useState<string | null>(null);
  const [manualReason, setManualReason] = useState("");
  const [manualPreview, setManualPreview] = useState<any | null>(null);
  const [assessmentSelectMemberId, setAssessmentSelectMemberId] = useState("");

  // Tier form
  const [tierName, setTierName] = useState("");
  const [tierMinScore, setTierMinScore] = useState("750");
  const [tierMaxScore, setTierMaxScore] = useState("900");
  const [tierMinDays, setTierMinDays] = useState("90");
  const [tierMinSavings, setTierMinSavings] = useState("1000");
  const [tierMinShares, setTierMinShares] = useState("500");
  const [tierMaxMissedDep, setTierMaxMissedDep] = useState("10");
  const [tierMaxMissedEmi, setTierMaxMissedEmi] = useState("0");
  const [tierMaxLoans, setTierMaxLoans] = useState("1");
  const [tierMaxLoanAmt, setTierMaxLoanAmt] = useState("100000");

  const overviewQ = useQuery({
    queryKey: ["ucs", "overview"],
    queryFn: () => ucsApi.getOverview(),
    enabled: isSuperAdmin,
  });

  const membersQ = useQuery({
    queryKey: ["ucs", "members", search, statusFilter, eligFilter],
    queryFn: () =>
      ucsApi.listMembers({
        search: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        eligibility: eligFilter === "all" ? undefined : eligFilter,
      }),
    enabled: isSuperAdmin && (tab === "members" || tab === "overview" || tab === "assessments"),
  });

  const detailQ = useQuery({
    queryKey: ["ucs", "member", selectedMemberId],
    queryFn: () => ucsApi.getMemberDetail(selectedMemberId!),
    enabled: isSuperAdmin && Boolean(selectedMemberId),
  });

  const assessmentsQ = useQuery({
    queryKey: ["ucs", "assessments"],
    queryFn: () => ucsApi.listAssessments(),
    enabled: isSuperAdmin && tab === "assessments",
  });

  const eventsQ = useQuery({
    queryKey: ["ucs", "events"],
    queryFn: () => ucsApi.listEvents(),
    enabled: isSuperAdmin && tab === "events",
  });

  const tiersQ = useQuery({
    queryKey: ["ucs", "tiers"],
    queryFn: () => ucsApi.listTiers(),
    enabled: isSuperAdmin && (tab === "tiers" || Boolean(selectedMemberId)),
  });

  const auditQ = useQuery({
    queryKey: ["ucs", "audit"],
    queryFn: () => ucsApi.listAuditLogs(),
    enabled: isSuperAdmin && tab === "audit",
  });

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["ucs"] });
  };

  const enrolMut = useMutation({
    mutationFn: () => ucsApi.enrolMembers({}),
    onSuccess: (res) => {
      toast.success(`Enrolled ${res.enrolledCount} member(s) (checked ${res.totalChecked})`);
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Enrolment failed"),
  });

  const runAssessMut = useMutation({
    mutationFn: () => ucsApi.runAssessments(),
    onSuccess: (res) => {
      if (res.skippedDisabled > 0 && res.processed === 0) {
        toast.warning("UCS module is currently disabled in Settings");
      } else {
        toast.success(`Processed ${res.processed} due profile(s), created ${res.assessed} assessment(s)`);
      }
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Assessment run failed"),
  });

  const updateSettingsMut = useMutation({
    mutationFn: (patch: any) => ucsApi.updateSettings(patch),
    onSuccess: () => {
      toast.success("UCS settings saved");
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update settings"),
  });

  const adjustMut = useMutation({
    mutationFn: (body: any) => ucsApi.applyAdjustment(body),
    onSuccess: (res) => {
      toast.success(`Score updated: ${res.previous_score} → ${res.current_score}`);
      setAdjDelta("");
      setAdjReason("");
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Adjustment failed"),
  });

  const defaultMut = useMutation({
    mutationFn: (body: any) => ucsApi.confirmDefault(body),
    onSuccess: (res) => {
      toast.success(`Loan default confirmed: ${res.previous_score} → ${res.current_score}`);
      setDefaultLoanId("");
      setDefaultReason("");
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Default confirmation failed"),
  });

  const eligibilityMut = useMutation({
    mutationFn: ({ memberId, body }: { memberId: string; body: any }) => ucsApi.decideEligibility(memberId, body),
    onSuccess: (res) => {
      toast.success(
        `Eligibility set to ${res.decision}${res.notificationDispatched ? " & 'You Are Eligible!' notification sent" : ""}`,
      );
      setEligRemarks("");
      setEligAuthorizeNotify(false);
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Eligibility update failed"),
  });

  const saveTierMut = useMutation({
    mutationFn: (body: any) => ucsApi.saveTier(body),
    onSuccess: () => {
      toast.success("Eligibility tier saved");
      setTierName("");
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save tier"),
  });

  const manualPreviewMut = useMutation({
    mutationFn: (memberId: string) => ucsApi.manualPreview(memberId),
    onSuccess: (res) => {
      setManualPreview(res.preview);
    },
    onError: (e: any) => toast.error(e?.message || "Failed to preview UCS score"),
  });

  const manualConfirmMut = useMutation({
    mutationFn: ({ memberId, reason }: { memberId: string; reason: string }) =>
      ucsApi.manualConfirm(memberId, { reason }),
    onSuccess: (res) => {
      toast.success(`${res.label} recorded: ${res.previous_score} → ${res.calculated_score}`);
      setManualMemberId(null);
      setManualReason("");
      setManualPreview(null);
      refreshAll();
    },
    onError: (e: any) => toast.error(e?.message || "Failed to confirm manual assessment"),
  });

  const openManualModal = (memberId: string) => {
    setManualMemberId(memberId);
    setManualReason("");
    setManualPreview(null);
    manualPreviewMut.mutate(memberId);
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-6">
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="size-5" />
              Super Admin Access Required
            </CardTitle>
            <CardDescription>
              Unity Credit Score (UCS) is an internal Super Admin module and is not accessible to other roles.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const settings = overviewQ.data?.settings;
  const stats = overviewQ.data?.stats;
  const isEnabled = Boolean(Number(settings?.enabled || 0));

  const tabs: Array<{ key: TabKey; label: string; icon: any }> = [
    { key: "overview", label: "Overview", icon: ShieldCheck },
    { key: "members", label: "Members", icon: Users },
    { key: "assessments", label: "Assessments", icon: ClipboardCheck },
    { key: "events", label: "Score Events", icon: AlertTriangle },
    { key: "tiers", label: "Eligibility Tiers", icon: Award },
    { key: "audit", label: "Audit Trail", icon: History },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="Unity Credit Score (UCS)"
        description="Internal member financial discipline & multi-criteria credit eligibility system (Super Admin only)"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isEnabled ? "default" : "secondary"}>
              {isEnabled ? "Module Active" : "Module Disabled"}
            </Badge>
            <Button variant="outline" size="sm" onClick={() => enrolMut.mutate()} disabled={enrolMut.isPending}>
              <UserPlus className="mr-1.5 size-4" />
              Enrol Active Members
            </Button>
            <Button size="sm" onClick={() => runAssessMut.mutate()} disabled={runAssessMut.isPending || !isEnabled}>
              <Play className="mr-1.5 size-4" />
              Run Due Assessments
            </Button>
          </div>
        }
      />

      {!isEnabled && (
        <Card className="border-amber-300 bg-amber-50/70">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm text-amber-900">
            <span>
              UCS is currently <strong>disabled</strong> by default. Scheduled assessments and member eligibility notifications are paused until activated in Settings.
            </span>
            <Button size="sm" variant="outline" onClick={() => setTab("settings")}>
              Configure Settings
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2 border-b pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <Button
              key={t.key}
              variant={tab === t.key ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setTab(t.key);
                if (t.key !== "members") setSelectedMemberId(null);
              }}
            >
              <Icon className="mr-1.5 size-4" />
              {t.label}
            </Button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Enrolled Members</CardDescription>
                <CardTitle className="text-2xl">{stats?.total_enrolled ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>In 90-Day Observation</CardDescription>
                <CardTitle className="text-2xl">{stats?.in_observation ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Assessed Profiles</CardDescription>
                <CardTitle className="text-2xl">{stats?.assessed ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Eligible Approved</CardDescription>
                <CardTitle className="text-2xl text-emerald-600">{stats?.eligible_approved ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Average UCS Score</CardDescription>
                <CardTitle className="text-2xl">{stats?.avg_score ?? "—"}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Scheduled & Manual Job Runs</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Run Key</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Processed</TableHead>
                    <TableHead>Assessments Created</TableHead>
                    <TableHead>Started At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(overviewQ.data?.recentRuns || []).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.run_key}</TableCell>
                      <TableCell>
                        <Badge variant={r.status === "completed" ? "default" : "destructive"}>{r.status}</Badge>
                      </TableCell>
                      <TableCell>{r.members_processed}</TableCell>
                      <TableCell>{r.assessments_created}</TableCell>
                      <TableCell>{formatDateTime(r.started_at)}</TableCell>
                    </TableRow>
                  ))}
                  {(!overviewQ.data?.recentRuns || overviewQ.data.recentRuns.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No assessment runs recorded yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "members" && !selectedMemberId && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Enrolled Member UCS Profiles</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    className="w-56 pl-8"
                    placeholder="Search member name or ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Assessment Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="observation">Observation (90d)</SelectItem>
                    <SelectItem value="assessed">Assessed</SelectItem>
                    <SelectItem value="frozen">Frozen</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={eligFilter} onValueChange={setEligFilter}>
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="Eligibility" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Eligibility</SelectItem>
                    <SelectItem value="not_eligible">Not Eligible</SelectItem>
                    <SelectItem value="pending_review">Pending Review</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="hold">On Hold</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="revoked">Revoked</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Enrolled</TableHead>
                    <TableHead>Current Score</TableHead>
                    <TableHead>Deducted</TableHead>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Next Assessment</TableHead>
                    <TableHead>Eligibility</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(membersQ.data?.members || []).map((m: UcsProfile) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="font-medium">{m.full_name}</div>
                        <div className="text-xs text-muted-foreground">{m.member_number}</div>
                      </TableCell>
                      <TableCell>{m.enrolment_date}</TableCell>
                      <TableCell>
                        <Badge variant={scoreBadgeVariant(m.current_score)}>{m.current_score}</Badge>
                      </TableCell>
                      <TableCell className="text-destructive">-{m.total_deducted_points}</TableCell>
                      <TableCell className="capitalize">{m.assessment_status}</TableCell>
                      <TableCell>{m.next_assessment_date}</TableCell>
                      <TableCell className="capitalize">{m.eligibility_status.replace(/_/g, " ")}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openManualModal(m.member_id)}>
                            Generate UCS Score Now
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setSelectedMemberId(m.member_id)}>
                            Inspect & Manage
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {(!membersQ.data?.members || membersQ.data.members.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        No UCS member profiles found. Click "Enrol Active Members" to enrol active members.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "members" && selectedMemberId && detailQ.data && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">
                {detailQ.data.member.full_name} ({detailQ.data.member.member_number})
              </h2>
              <p className="text-sm text-muted-foreground">
                Joined: {detailQ.data.member.joined_date} • Observation Start: {detailQ.data.profile.observation_start_date} • Next Assessment: {detailQ.data.profile.next_assessment_date}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => openManualModal(selectedMemberId)}>
                Generate UCS Score Now
              </Button>
              <Button variant="outline" size="sm" onClick={() => setSelectedMemberId(null)}>
                Back to Members
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Current UCS Score</CardDescription>
                <CardTitle className="text-3xl">{detailQ.data.profile.current_score}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Previous Score</CardDescription>
                <CardTitle className="text-2xl">{detailQ.data.profile.previous_score ?? "—"}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Deducted</CardDescription>
                <CardTitle className="text-2xl text-destructive">-{detailQ.data.profile.total_deducted_points}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Eligibility Status</CardDescription>
                <CardTitle className="text-xl capitalize">
                  {detailQ.data.profile.eligibility_status.replace(/_/g, " ")}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Multi-Criteria Tier Evaluation */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Multi-Criteria Eligibility Evaluation</CardTitle>
              <CardDescription>
                Savings: {formatCurrency(detailQ.data.metrics.savingsBalance)} • Shares: {formatCurrency(detailQ.data.metrics.shareCapital)} • Active Loans: {detailQ.data.metrics.activeLoansCount} • KYC: {detailQ.data.metrics.kycStatus}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(detailQ.data.tierEvaluations || []).map((te: any) => (
                <div key={te.tier.id} className="rounded-lg border p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-semibold">
                      {te.tier.tier_name} (Score {te.tier.min_score}–{te.tier.max_score}, Max Loan {formatCurrency(te.tier.max_loan_amount)})
                    </span>
                    <Badge variant={te.evaluation.passed ? "default" : "secondary"}>
                      {te.evaluation.passed ? "All Criteria Passed" : "Criteria Not Met"}
                    </Badge>
                  </div>
                  <div className="grid gap-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    {te.evaluation.checks.map((c: any) => (
                      <div key={c.key} className="flex items-center gap-1.5">
                        {c.passed ? (
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                        ) : (
                          <XCircle className="size-3.5 text-destructive" />
                        )}
                        <span>
                          {c.label}: <strong>{String(c.actual)}</strong> (req {String(c.required)})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {(!detailQ.data.tierEvaluations || detailQ.data.tierEvaluations.length === 0) && (
                <p className="text-sm text-muted-foreground">No active eligibility tiers configured yet.</p>
              )}
            </CardContent>
          </Card>

          {/* Super Admin Actions: Eligibility Decision, Manual Adjustment, Confirm Loan Default */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Eligibility Decision & Notification</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Decision</Label>
                  <Select value={eligDecision} onValueChange={(v: any) => setEligDecision(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="approved">Approve Eligibility</SelectItem>
                      <SelectItem value="hold">Place on Hold</SelectItem>
                      <SelectItem value="rejected">Reject</SelectItem>
                      <SelectItem value="revoked">Revoke Eligibility</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Tier (Optional)</Label>
                  <Select value={eligTierId || "none"} onValueChange={(v) => setEligTierId(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select tier" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {(tiersQ.data?.tiers || []).map((t: any) => (
                        <SelectItem key={t.id} value={t.id}>{t.tier_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Internal Approved Limit (₹)</Label>
                  <Input type="number" value={eligLimit} onChange={(e) => setEligLimit(e.target.value)} placeholder="Internal limit (never shown to member)" />
                </div>
                <div>
                  <Label>Mandatory Reason (min 5 chars)</Label>
                  <Input value={eligRemarks} onChange={(e) => setEligRemarks(e.target.value)} placeholder="Decision / exception reason..." />
                </div>
                {eligDecision === "approved" && detailQ.data.profile.assessment_status === "observation" && Number(detailQ.data.metrics?.confirmedAssessmentsCount || 0) === 0 && (
                  <p className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                    Generate and confirm a Manual UCS Assessment first before approving early loan eligibility (default score 900 alone does not qualify).
                  </p>
                )}
                {eligDecision === "approved" && (
                  <>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={eligException}
                        onChange={(e) => setEligException(e.target.checked)}
                      />
                      Authorised Super Admin Exception (override unmet tier criteria with mandatory reason)
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={eligAuthorizeNotify}
                        onChange={(e) => setEligAuthorizeNotify(e.target.checked)}
                      />
                      Authorize sending generic "You Are Eligible!" notification (no amount/score/limit shown)
                    </label>
                  </>
                )}
                <Button
                  size="sm"
                  className="w-full"
                  disabled={
                    eligibilityMut.isPending ||
                    eligRemarks.trim().length < 5 ||
                    (eligDecision === "approved" &&
                      detailQ.data.profile.assessment_status === "observation" &&
                      Number(detailQ.data.metrics?.confirmedAssessmentsCount || 0) === 0)
                  }
                  onClick={() =>
                    eligibilityMut.mutate({
                      memberId: selectedMemberId,
                      body: {
                        decision: eligDecision,
                        tier_id: eligTierId || null,
                        approved_limit: eligLimit ? Number(eligLimit) : null,
                        remarks: eligRemarks,
                        authorize_notification: eligAuthorizeNotify,
                        is_exception: eligException,
                      },
                    })
                  }
                >
                  Save Eligibility Decision
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Manual Score Adjustment</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Points Delta (+/-)</Label>
                  <Input type="number" value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} placeholder="e.g. +10 or -25" />
                </div>
                <div>
                  <Label>Mandatory Reason</Label>
                  <Input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Reason for adjustment..." />
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={adjustMut.isPending || !adjDelta || adjReason.trim().length < 5}
                  onClick={() =>
                    adjustMut.mutate({
                      member_id: selectedMemberId,
                      event_type: "manual_adjustment",
                      points_delta: Number(adjDelta),
                      reason: adjReason,
                    })
                  }
                >
                  Apply Adjustment
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base text-destructive">Confirm Loan Default (-1000 pts)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Loan Application</Label>
                  <Select value={defaultLoanId || "none"} onValueChange={(v) => setDefaultLoanId(v === "none" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select loan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select loan...</SelectItem>
                      {(detailQ.data.loans || []).map((l: any) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.application_number} ({l.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Mandatory Reason</Label>
                  <Input value={defaultReason} onChange={(e) => setDefaultReason(e.target.value)} placeholder="Confirmed default details..." />
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  className="w-full"
                  disabled={defaultMut.isPending || !defaultLoanId || defaultReason.trim().length < 5}
                  onClick={() =>
                    defaultMut.mutate({
                      member_id: selectedMemberId,
                      loan_application_id: defaultLoanId,
                      reason: defaultReason,
                    })
                  }
                >
                  Confirm Default Penalty
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Member Score Events & Assessments */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Itemized Score Events</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Points</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(detailQ.data.events || []).map((ev: any) => (
                    <TableRow key={ev.id}>
                      <TableCell>{ev.event_date}</TableCell>
                      <TableCell className="capitalize">{ev.event_type.replace(/_/g, " ")}</TableCell>
                      <TableCell className={ev.points_delta < 0 ? "text-destructive font-medium" : "text-emerald-600 font-medium"}>
                        {ev.points_delta >= 0 ? `+${ev.points_delta}` : ev.points_delta}
                      </TableCell>
                      <TableCell>{ev.status}</TableCell>
                      <TableCell className="max-w-md text-xs">{ev.reason}</TableCell>
                      <TableCell className="text-right">
                        {ev.status === "applied" && ev.points_delta < 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const r = window.prompt("Enter mandatory waiver reason:");
                              if (r && r.trim().length >= 5) {
                                adjustMut.mutate({
                                  member_id: selectedMemberId,
                                  event_type: "waiver",
                                  target_event_id: ev.id,
                                  reason: r,
                                });
                              }
                            }}
                          >
                            Waive
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {(!detailQ.data.events || detailQ.data.events.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        No score events recorded for this member.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "assessments" && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Assessment History</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={assessmentSelectMemberId || "none"} onValueChange={(v) => setAssessmentSelectMemberId(v === "none" ? "" : v)}>
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Select member..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Select member...</SelectItem>
                    {(membersQ.data?.members || []).map((m: UcsProfile) => (
                      <SelectItem key={m.member_id} value={m.member_id}>
                        {m.full_name} ({m.member_number})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  disabled={!assessmentSelectMemberId}
                  onClick={() => openManualModal(assessmentSelectMemberId)}
                >
                  Generate UCS Score Now
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Cycle</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Working / Deposited</TableHead>
                  <TableHead>Leaves Used</TableHead>
                  <TableHead>Penalties (Dep / EMI)</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Type / Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(assessmentsQ.data?.assessments || []).map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="font-medium">{a.full_name}</div>
                      <div className="text-xs text-muted-foreground">{a.member_number}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{a.cycle_key}</TableCell>
                    <TableCell className="text-xs">{a.period_start} → {a.period_end}</TableCell>
                    <TableCell>{a.working_days_count} / {a.deposited_days_count}</TableCell>
                    <TableCell>{a.leaves_used}</TableCell>
                    <TableCell className="text-xs">-{a.deposit_penalty} / -{a.emi_penalty}</TableCell>
                    <TableCell>
                      {a.opening_score} → <strong>{a.closing_score}</strong>
                    </TableCell>
                    <TableCell className="max-w-xs text-xs">
                      <Badge variant={a.is_provisional ? "secondary" : "default"} className="mr-1.5">
                        {a.is_provisional ? "Provisional" : "Official"}
                      </Badge>
                      <span className="text-muted-foreground">{a.assessment_reason || a.cycle_type}</span>
                    </TableCell>
                  </TableRow>
                ))}
                {(!assessmentsQ.data?.assessments || assessmentsQ.data.assessments.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                      No assessments completed yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "events" && (
        <Card>
          <CardHeader>
            <CardTitle>Score Events & Penalties Ledger</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Event Type</TableHead>
                  <TableHead>Delta</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(eventsQ.data?.events || []).map((ev: any) => (
                  <TableRow key={ev.id}>
                    <TableCell>{ev.event_date}</TableCell>
                    <TableCell>{ev.full_name} ({ev.member_number})</TableCell>
                    <TableCell className="capitalize">{ev.event_type.replace(/_/g, " ")}</TableCell>
                    <TableCell className={ev.points_delta < 0 ? "text-destructive" : "text-emerald-600"}>
                      {ev.points_delta >= 0 ? `+${ev.points_delta}` : ev.points_delta}
                    </TableCell>
                    <TableCell>{ev.status}</TableCell>
                    <TableCell className="max-w-md text-xs">{ev.reason}</TableCell>
                  </TableRow>
                ))}
                {(!eventsQ.data?.events || eventsQ.data.events.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      No score events recorded.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "tiers" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Configured Eligibility Tiers</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tier</TableHead>
                    <TableHead>Score Band</TableHead>
                    <TableHead>Min Savings / Shares</TableHead>
                    <TableHead>Max Loan</TableHead>
                    <TableHead>KYC Req</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(tiersQ.data?.tiers || []).map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.tier_name}</TableCell>
                      <TableCell>{t.min_score} – {t.max_score}</TableCell>
                      <TableCell className="text-xs">
                        {formatCurrency(t.min_savings_balance)} / {formatCurrency(t.min_share_capital)}
                      </TableCell>
                      <TableCell>{formatCurrency(t.max_loan_amount)}</TableCell>
                      <TableCell>{t.require_kyc_verified ? "Yes" : "No"}</TableCell>
                    </TableRow>
                  ))}
                  {(!tiersQ.data?.tiers || tiersQ.data.tiers.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No eligibility tiers configured yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Eligibility Tier</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Tier Name</Label>
                <Input value={tierName} onChange={(e) => setTierName(e.target.value)} placeholder="e.g. Gold Tier" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Min Score</Label>
                  <Input type="number" value={tierMinScore} onChange={(e) => setTierMinScore(e.target.value)} />
                </div>
                <div>
                  <Label>Max Score</Label>
                  <Input type="number" value={tierMaxScore} onChange={(e) => setTierMaxScore(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Min Membership Days</Label>
                  <Input type="number" value={tierMinDays} onChange={(e) => setTierMinDays(e.target.value)} />
                </div>
                <div>
                  <Label>Max Active Loans</Label>
                  <Input type="number" value={tierMaxLoans} onChange={(e) => setTierMaxLoans(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Min Savings (₹)</Label>
                  <Input type="number" value={tierMinSavings} onChange={(e) => setTierMinSavings(e.target.value)} />
                </div>
                <div>
                  <Label>Min Share Capital (₹)</Label>
                  <Input type="number" value={tierMinShares} onChange={(e) => setTierMinShares(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Max Missed Deposits</Label>
                  <Input type="number" value={tierMaxMissedDep} onChange={(e) => setTierMaxMissedDep(e.target.value)} />
                </div>
                <div>
                  <Label>Max Missed EMIs</Label>
                  <Input type="number" value={tierMaxMissedEmi} onChange={(e) => setTierMaxMissedEmi(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Max Loan Amount (₹)</Label>
                <Input type="number" value={tierMaxLoanAmt} onChange={(e) => setTierMaxLoanAmt(e.target.value)} />
              </div>
              <Button
                className="w-full"
                disabled={saveTierMut.isPending || tierName.trim().length < 2}
                onClick={() =>
                  saveTierMut.mutate({
                    tier_name: tierName.trim(),
                    min_score: Number(tierMinScore),
                    max_score: Number(tierMaxScore),
                    min_membership_days: Number(tierMinDays),
                    min_savings_balance: Number(tierMinSavings),
                    min_share_capital: Number(tierMinShares),
                    max_missed_deposit_days: Number(tierMaxMissedDep),
                    max_missed_emis: Number(tierMaxMissedEmi),
                    max_active_loans: Number(tierMaxLoans),
                    max_loan_amount: Number(tierMaxLoanAmt),
                    allow_confirmed_default: false,
                    require_kyc_verified: true,
                  })
                }
              >
                Save Tier
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "audit" && (
        <Card>
          <CardHeader>
            <CardTitle>UCS Audit Trail</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(auditQ.data?.logs || []).map((l: any) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-xs">{formatDateTime(l.created_at)}</TableCell>
                    <TableCell>{l.user_name}</TableCell>
                    <TableCell className="font-mono text-xs">{l.module}</TableCell>
                    <TableCell>{l.action}</TableCell>
                    <TableCell className="text-xs">{l.description}</TableCell>
                  </TableRow>
                ))}
                {(!auditQ.data?.logs || auditQ.data.logs.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      No UCS audit entries yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {tab === "settings" && settings && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="size-5" />
              UCS Scoring & Activation Settings
            </CardTitle>
            <CardDescription>
              Keep UCS disabled until Super Admin formally activates the module. Changes are recorded in the audit trail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
              <div>
                <p className="font-medium">Enable Unity Credit Score (UCS) Module</p>
                <p className="text-xs text-muted-foreground">
                  Controls scheduled 90-day/30-day assessments and eligibility notification dispatch.
                </p>
              </div>
              <Button
                variant={isEnabled ? "destructive" : "default"}
                onClick={() => updateSettingsMut.mutate({ enabled: !isEnabled })}
                disabled={updateSettingsMut.isPending}
              >
                {isEnabled ? "Disable UCS" : "Activate UCS"}
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Initial / Max / Min Score</span>
                <p className="font-semibold">{settings.initial_score} / {settings.max_score} / {settings.min_score}</p>
              </div>
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Assessment Schedule</span>
                <p className="font-semibold">{settings.first_assessment_days}d initial, then every {settings.cycle_days}d</p>
              </div>
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Daily Deposit Leaves / Penalty</span>
                <p className="font-semibold">{settings.daily_deposit_leaves} leaves per 30d, -{settings.missed_deposit_penalty} pt/day</p>
              </div>
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Missed EMI / Loan Default Penalty</span>
                <p className="font-semibold">-{settings.missed_emi_penalty} pts / -{settings.loan_default_penalty} pts</p>
              </div>
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Historical Enrolment Policy</span>
                <p className="font-semibold capitalize">{settings.historical_enrolment_policy.replace(/_/g, " ")}</p>
              </div>
              <div className="rounded-lg border p-3">
                <span className="text-xs text-muted-foreground">Auto-Notify Eligibility</span>
                <p className="font-semibold">{Number(settings.auto_notify_eligibility) ? "Enabled" : "Disabled (Super Admin Only)"}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {manualMemberId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border bg-background p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold">Generate UCS Score Now</h3>
                  {manualPreview?.is_provisional && (
                    <Badge variant="secondary">Provisional UCS Score</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Manual assessment preserves observation period, 10-day leave allowance, and scheduled assessment dates.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setManualMemberId(null);
                  setManualPreview(null);
                  setManualReason("");
                }}
              >
                Close
              </Button>
            </div>

            {manualPreviewMut.isPending && !manualPreview && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Calculating UCS score preview...
              </div>
            )}

            {manualPreview && (
              <div className="space-y-4">
                <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                  <div><span className="text-muted-foreground">Member Name:</span> <strong>{manualPreview.member_name}</strong></div>
                  <div><span className="text-muted-foreground">Membership Number:</span> <strong>{manualPreview.member_number}</strong></div>
                  <div><span className="text-muted-foreground">Account Opening Date:</span> <strong>{manualPreview.account_opening_date}</strong></div>
                  <div><span className="text-muted-foreground">Calculation End Date:</span> <strong>{manualPreview.calculation_end_date}</strong></div>
                  <div><span className="text-muted-foreground">Total Account Age:</span> <strong>{manualPreview.total_account_age_days} day(s)</strong></div>
                  <div><span className="text-muted-foreground">Current UCS Score:</span> <strong>{manualPreview.current_score}</strong></div>
                  <div><span className="text-muted-foreground">Last Assessment Date:</span> <strong>{manualPreview.last_assessment_date ?? "Not yet assessed"}</strong></div>
                  <div><span className="text-muted-foreground">Next Scheduled Assessment:</span> <strong>{manualPreview.next_scheduled_assessment_date}</strong></div>
                </div>

                <div className="rounded-lg border p-3">
                  <h4 className="mb-2 text-sm font-semibold">
                    Score Preview {manualPreview.is_provisional ? "(Provisional UCS Score)" : ""}
                  </h4>
                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div>Starting Score: <strong>900</strong></div>
                    <div>Final Calculated UCS Score: <strong className="text-base">{manualPreview.calculated_score}</strong></div>
                    <div>Applicable Collection Days: <strong>{manualPreview.applicable_deposit_days}</strong></div>
                    <div>Paid Deposit Days: <strong>{manualPreview.successful_deposit_days}</strong></div>
                    <div>Missed Deposit Days: <strong>{manualPreview.missed_deposit_days}</strong></div>
                    <div>Allowed Leaves (per 30d): <strong>{manualPreview.allowed_leaves}</strong></div>
                    <div>Additional Missed Days: <strong>{manualPreview.additional_missed_days}</strong></div>
                    <div>Deposit Penalty Points: <strong className="text-destructive">-{manualPreview.deposit_penalty}</strong></div>
                    <div>EMI Penalty Points ({manualPreview.missed_emis_count}): <strong className="text-destructive">-{manualPreview.emi_penalty}</strong></div>
                    <div>Default Penalty Points: <strong className="text-destructive">-{manualPreview.default_penalty}</strong></div>
                    <div>Approved Adjustments: <strong>{manualPreview.approved_adjustments >= 0 ? `+${manualPreview.approved_adjustments}` : manualPreview.approved_adjustments}</strong></div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Mandatory Reason (required for audit history)</Label>
                  <Input
                    value={manualReason}
                    onChange={(e) => setManualReason(e.target.value)}
                    placeholder="Enter reason for manual UCS score generation..."
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    disabled={manualPreviewMut.isPending}
                    onClick={() => manualPreviewMut.mutate(manualMemberId)}
                  >
                    <RefreshCw className="mr-1.5 size-4" />
                    Preview UCS Score
                  </Button>
                  <Button
                    disabled={manualConfirmMut.isPending || manualReason.trim().length < 5}
                    onClick={() => manualConfirmMut.mutate({ memberId: manualMemberId, reason: manualReason.trim() })}
                  >
                    Confirm Manual Assessment
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
