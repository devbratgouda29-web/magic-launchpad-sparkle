import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Copy,
  Users,
  Send,
  Image as ImageIcon,
  Crown,
  Gavel,
  Trophy,
  X,
  ShieldAlert,
  LogOut,
  UserPlus,
  ClipboardPaste,
  CheckCircle2,
  ArrowLeft,
  Eye,
  Circle,
  Search,
  Flame,
  Award,
} from "lucide-react";
import {
  activeDownVotes,
  castExileVote,
  forgeCouncil,
  getCouncil,
  getMe,
  refreshCouncilFromSupabase,
  submitJoinRequest,
  leaveCouncil,
  logMockScore,
  MAX_MEMBERS,
  maybeCrownWarlord,
  processAcademicImage,
  sendChat,
  sendImage,
  ensureProfileTagSync,
  setMyName,
  setMyUserId,
  subscribeCouncil,
  type Council,
  type CouncilJoinRequest,
  type Member,
} from "@/lib/council-store";
import { ARMORY_GROUPS } from "@/lib/armory";
import { WeeklyBadge } from "@/components/WeeklyBadge";
import { useAuth } from "@/hooks/use-auth";
import {
  memberInitials,
  useCouncilAvatars,
  type AvatarMap,
} from "@/hooks/use-council-avatars";
import { evaluateWeeklyTier, memberWeeklyHours } from "@/lib/weekly-badge";
import { getAllItems } from "@/lib/revision-engine";
import {
  readGhostCounts,
  readTodayGhostList,
  readTodayTaskList,
  type InspectTask,
} from "@/lib/report-data";
import { dateKey } from "@/lib/weekly-badge";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

function ghostStats(member: Member, isMe: boolean): { done: number; total: number } {
  if (isMe) {
    try {
      const today = readGhostCounts()[dateKey(new Date())] ?? { cleared: 0, total: 0 };
      return { done: today.cleared, total: Math.max(today.total, today.cleared) };
    } catch {
      /* fall through */
    }
  }
  const done = member.daily.ghostsDone ?? member.daily.revisionCoresCleared;
  const total =
    member.daily.ghostsTotal ??
    Math.max(done, Object.keys(member.daily.chapterCores ?? {}).length);
  return { done, total };
}

const CORE_TIER_ORDER = [
  "BRONZE CORE",
  "IRON CORE",
  "STEEL SENTINEL",
  "TITANIUM WARDEN",
  "PLATINUM CORE",
] as const;
type CoreTierName = (typeof CORE_TIER_ORDER)[number];

const LEGACY_CORE_ALIAS: Record<string, CoreTierName> = {
  Bronze: "BRONZE CORE",
  Iron: "IRON CORE",
  Silver: "STEEL SENTINEL",
  Gold: "TITANIUM WARDEN",
  Platinum: "PLATINUM CORE",
  Diamond: "PLATINUM CORE",
};

function normalizeCoreTier(raw: string): CoreTierName {
  if ((CORE_TIER_ORDER as readonly string[]).includes(raw)) return raw as CoreTierName;
  return LEGACY_CORE_ALIAS[raw] ?? "BRONZE CORE";
}

const CORE_TIER_TO_IMAGE: Record<CoreTierName, number> = {
  "BRONZE CORE": 1,
  "IRON CORE": 2,
  "STEEL SENTINEL": 3,
  "TITANIUM WARDEN": 4,
  "PLATINUM CORE": 5,
};

export const Route = createFileRoute("/_app/discipline/war-council")({
  head: () => ({
    meta: [
      { title: "The War Council — From The Last Bench" },
      {
        name: "description",
        content:
          "Five seats. Real allies. High-stakes study battle royale with monthly War Overlord crowning.",
      },
      { property: "og:title", content: "The War Council — From The Last Bench" },
      { property: "og:description", content: "Five seats. Real allies. High-stakes study battle royale with monthly War Overlord crowning." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WarCouncilPage,
});

function useCouncilState(userId?: string) {
  const [council, setCouncil] = useState<Council | null>(() =>
    typeof window === "undefined" ? null : getCouncil(),
  );
  const [me, setMe] = useState(() =>
    typeof window === "undefined" ? { userTag: "#USR-XXXX", name: "You" } : getMe(),
  );
  useEffect(() => {
    setCouncil(getCouncil());
    setMe(getMe());
    maybeCrownWarlord();
    let active = true;
    void refreshCouncilFromSupabase().then((next) => {
      if (active) setCouncil(next);
    });
    const u = subscribeCouncil(() => {
      setCouncil(getCouncil());
      setMe(getMe());
    });
    return () => {
      active = false;
      u();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const sync = () => {
      void refreshCouncilFromSupabase().then((next) => {
        if (active) setCouncil(next);
      });
    };
    const channel = supabase
      .channel(`war-council-roster-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "council_members", filter: `user_id=eq.${userId}` }, sync)
      .on("postgres_changes", { event: "*", schema: "public", table: "council_members", ...(council?.id ? { filter: `council_id=eq.${council.id}` } : {}) }, sync)
      .on("postgres_changes", { event: "*", schema: "public", table: "councils", ...(council?.id ? { filter: `id=eq.${council.id}` } : {}) }, sync)
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [userId, council?.id]);
  return { council, me };
}

function WarCouncilPage() {
  const { user } = useAuth();
  const { council, me } = useCouncilState(user?.id);

  useEffect(() => {
    setMyUserId(user?.id ?? null);
    if (user?.id) {
      void ensureProfileTagSync();
    }
  }, [user?.id]);

  const avatars = useCouncilAvatars(council?.members);

  return (
    <div className="flex flex-col gap-6 px-5 pt-6 pb-24">
      <header className="flex items-start gap-3">
        <Link
          to="/discipline"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground"
          aria-label="Back to Discipline hub"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-amber">
            Discipline · Section E
          </p>
          <h1 className="text-2xl leading-tight font-black">The War Council</h1>
          <p className="mt-1 text-sm font-medium italic text-accent-amber/90">
            "Five minds. One fortress. Standard-bearers of iron resolve — we rise together or fall alone."
          </p>
          <IdentityCard tag={me.userTag} name={me.name} />
        </div>
      </header>

      {council ? (
        <CouncilView council={council} meTag={me.userTag} userId={user?.id ?? null} avatars={avatars} />
      ) : (
        <NoCouncilView userId={user?.id ?? null} />
      )}
    </div>
  );
}

function IdentityCard({ tag, name }: { tag: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  return (
    <div className="mt-2 flex items-center justify-between rounded-xl border border-border bg-card p-3">
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          Your Player Tag
        </p>
        {editing ? (
          <div className="mt-1 flex items-center gap-2">
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-40 rounded-md border border-border bg-background px-2 py-1 text-sm"
            />
            <button
              className="rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground"
              onClick={() => {
                setMyName(draft);
                setEditing(false);
              }}
            >
              Save
            </button>
          </div>
        ) : (
          <p className="text-sm">
            <span className="font-semibold">{name}</span>{" "}
            <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 font-mono text-xs font-bold text-primary">
              {tag}
            </span>
          </p>
        )}
      </div>
      {!editing && (
        <button
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
          className="text-xs text-muted-foreground underline"
        >
          Rename
        </button>
      )}
    </div>
  );
}

function NoCouncilView({ userId }: { userId: string | null }) {
  const [name, setName] = useState("");
  const [searchTag, setSearchTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [requestPending, setRequestPending] = useState(false);
  const [pendingCouncilName, setPendingCouncilName] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const loadPendingRequest = async () => {
      const { data, error: requestError } = await supabase
        .from("council_join_requests")
        .select("id, council_id")
        .eq("requester_id", userId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!active) return;
      if (requestError) {
        console.error("[War Council] Could not load pending join request:", requestError);
        return;
      }
      setRequestPending(Boolean(data));
      if (!data) {
        setPendingCouncilName(null);
        return;
      }
      const { data: target, error: councilError } = await supabase
        .from("councils")
        .select("name")
        .eq("id", data.council_id)
        .maybeSingle();
      if (!active) return;
      if (councilError) console.error("[War Council] Could not load council name:", councilError);
      setPendingCouncilName(target?.name ?? null);
    };
    void loadPendingRequest();
    const channel = supabase
      .channel(`war-council-my-request-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "council_join_requests", filter: `requester_id=eq.${userId}` }, () => {
        void loadPendingRequest();
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const handleSearchAndJoin = async () => {
    if (!searchTag.trim()) {
      setError("Please enter a valid Player or Council Tag.");
      return;
    }
    const cleanTag = searchTag.trim().toUpperCase();
    const formattedTag = cleanTag.startsWith("#") ? cleanTag : `#${cleanTag}`;
    const r = await submitJoinRequest(formattedTag);
    if (!r.ok) {
      setError(r.error ?? "No match found for tag.");
      setRequestPending(false);
    } else {
      setError(null);
      setRequestPending(r.status === "pending");
      setPendingCouncilName(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-accent-amber/40 bg-card p-4">
        <div className="mb-2 flex items-center gap-2 text-accent-amber">
          <Search className="h-5 w-5" />
          <h2 className="font-bold">Search Tag to Join Alliance</h2>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Find your friends using their unique Tag (e.g. <span className="font-mono text-foreground">#USR-8CRW</span> or <span className="font-mono text-foreground">#CNL-FLM5</span>).
        </p>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              value={searchTag}
              onChange={(e) => {
                setSearchTag(e.target.value);
                if (error) setError(null);
              }}
              placeholder="#USR-XXXX or #CNL-XXXX"
              className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm uppercase pl-8"
            />
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          </div>
          <button
            onClick={handleSearchAndJoin}
            className="rounded-md bg-accent-amber px-4 py-2 text-sm font-bold text-accent-amber-foreground hover:opacity-90"
          >
            Search
          </button>
        </div>
        {error && <p className="mt-2 text-xs text-destructive font-medium">{error}</p>}
        {requestPending && (
          <p role="status" className="mt-3 rounded-md border border-accent-amber/40 bg-accent-amber/10 px-3 py-2 text-sm font-semibold text-accent-amber">
            Pending Leader Approval{pendingCouncilName ? ` · ${pendingCouncilName}` : ""}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-primary/40 bg-card p-4">
        <div className="mb-2 flex items-center gap-2 text-primary">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="font-bold">Forge a New Council</h2>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Form an exclusive 5-seat cell. Generate a Council Tag to recruit brothers in arms.
        </p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Council name (e.g. Bench 4 Bombers)"
          className="mb-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          onClick={() => forgeCouncil(name)}
          className="w-full rounded-md bg-primary py-2 text-sm font-bold text-primary-foreground"
        >
          Forge Council
        </button>
      </section>

      <p className="text-center text-[11px] font-semibold tracking-wide text-muted-foreground italic px-4">
        "As iron sharpens iron, so one ally sharpens another. Forge your council, lock your seats, and claim victory."
      </p>
    </div>
  );
}

function CouncilView({
  council,
  meTag,
  userId,
  avatars,
}: {
  council: Council;
  meTag: string;
  userId: string | null;
  avatars: AvatarMap;
}) {
  const [tab, setTab] = useState<"cell" | "chat" | "report" | "overlord" | "mock" | "exile">(
    "cell",
  );
  const [copied, setCopied] = useState(false);
  const [openMember, setOpenMember] = useState<Member | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const me = council.members.find(
    (m) => (userId && m.userId === userId) || m.userTag === meTag,
  );
  const inCouncil = Boolean(me);
  const isLeader = Boolean(me?.isLeader);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Active Council
            </p>
            <h2 className="truncate text-lg font-bold">{council.name}</h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {council.councilTag}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
              {council.members.length}/{MAX_MEMBERS} SEATS
            </span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(council.councilTag);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-primary"
            >
              <Copy className="h-3 w-3" /> {copied ? "Copied" : "Copy Tag"}
            </button>
          </div>
        </div>
      </section>

      <nav className="grid grid-cols-6 gap-1 rounded-xl border border-border bg-card p-1 text-[10px] font-bold uppercase tracking-wider">
        {(
          [
            ["cell", "Cell"],
            ["chat", "Chat"],
            ["report", "Report"],
            ["overlord", "Overlord"],
            ["mock", "Ledger"],
            ["exile", "Exile"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={
              tab === k
                ? "rounded-lg bg-primary py-2 text-primary-foreground shadow-sm"
                : "rounded-lg py-2 text-muted-foreground hover:text-foreground"
            }
          >
            {l}
          </button>
        ))}
      </nav>

      {tab === "cell" && (
        <CellPanel
          council={council}
          onOpen={setOpenMember}
          inCouncil={inCouncil}
          isLeader={isLeader}
          userId={userId}
          avatars={avatars}
        />
      )}

      {tab === "chat" && <ChatPanel council={council} inCouncil={inCouncil} />}
      {tab === "report" && <ReportPanel council={council} />}
      {tab === "overlord" && <OverlordPanel council={council} />}
      {tab === "mock" && <MockLedgerPanel council={council} inCouncil={inCouncil} />}
      {tab === "exile" && <ExilePanel council={council} meTag={meTag} />}

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setConfirmAbandon(true)}
          className="flex items-center gap-1 rounded-md border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
        >
          <LogOut className="h-3 w-3" /> Abandon Council
        </button>
      </div>

      {confirmAbandon && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          onClick={() => !leaving && setConfirmAbandon(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-3xl border border-border bg-card p-5 sm:rounded-3xl"
          >
            <div className="flex items-center gap-2 text-destructive">
              <LogOut className="h-4 w-4" />
              <h3 className="text-base font-bold">Abandon Council?</h3>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Leave <span className="font-semibold text-foreground">{council.name}</span>? Your active seat will open for others.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={leaving}
                onClick={() => setConfirmAbandon(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={leaving}
                onClick={() => {
                  setLeaving(true);
                  void leaveCouncil().finally(() => {
                    setLeaving(false);
                    setConfirmAbandon(false);
                  });
                }}
              >
                {leaving ? "Leaving…" : "Yes, Abandon"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {openMember && (
        <ArmoryModal
          member={openMember}
          meTag={meTag}
          avatarUrl={openMember.userId ? avatars?.[openMember.userId] : undefined}
          onClose={() => setOpenMember(null)}
        />
      )}
    </div>
  );
}

function CellPanel({
  council,
  onOpen,
  inCouncil,
  isLeader,
  userId,
  avatars,
}: {
  council: Council;
  onOpen: (m: Member) => void;
  inCouncil: boolean;
  isLeader: boolean;
  userId: string | null;
  avatars: AvatarMap;
}) {
  const slots = MAX_MEMBERS - council.members.length;
  const councilId = council.id;
  const [joinRequests, setJoinRequests] = useState<CouncilJoinRequest[]>([]);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [workingRequestId, setWorkingRequestId] = useState<string | null>(null);
  const meTag = getMe().userTag;
  const myTasks = readTodayTaskList();
  const myTaskCounts = {
    done: myTasks.filter((t) => t.done).length,
    total: myTasks.length,
  };

  useEffect(() => {
    if (!isLeader || !councilId) {
      setJoinRequests([]);
      return;
    }
    let active = true;
    const loadRequests = async () => {
      try {
        const { data, error } = await supabase
          .from("council_join_requests")
          .select("id, council_id, requester_id, requester_tag, requester_name, created_at")
          .eq("council_id", councilId)
          .eq("status", "pending")
          .order("created_at", { ascending: true });
        if (!active) return;
        if (error) {
          setRequestsError("Could not load join requests. Please try again.");
          console.error("[War Council] Could not load join requests:", error);
          return;
        }
        setRequestsError(null);
        setJoinRequests((data ?? []).map((request) => ({
          id: request.id,
          councilId: request.council_id,
          requesterId: request.requester_id,
          requesterTag: request.requester_tag,
          requesterName: request.requester_name,
          createdAt: request.created_at,
        })));
      } catch (error) {
        if (!active) return;
        setRequestsError("Could not load join requests. Please try again.");
        console.error("[War Council] Could not load join requests:", error);
      }
    };
    void loadRequests();
    const channel = supabase
      .channel(`war-council-requests-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "council_join_requests", filter: `council_id=eq.${councilId}` }, () => {
        void loadRequests();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "council_invites", filter: `council_id=eq.${councilId}` }, () => {
        void loadRequests();
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [councilId, isLeader]);

  const handleJoinRequest = async (request: CouncilJoinRequest, approve: boolean) => {
    setWorkingRequestId(request.id);
    setRequestsError(null);
    try {
      const result = approve
        ? await supabase.rpc("approve_council_join_request", { _request_id: request.id })
        : await supabase
            .from("council_join_requests")
            .update({ status: "declined" })
            .eq("id", request.id)
            .eq("status", "pending");
      if (result.error) {
        setRequestsError(result.error.message || "Could not update this request.");
        return;
      }
      setJoinRequests((current) => current.filter((item) => item.id !== request.id));
      if (approve) await refreshCouncilFromSupabase();
    } catch (error) {
      console.error("[War Council] Could not update join request:", error);
      setRequestsError(error instanceof Error ? error.message : "Could not update this request.");
    } finally {
      setWorkingRequestId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-1 gap-2">
        {council.members.map((m) => {
          const warlord = m.warlordUntil && m.warlordUntil > Date.now();
          const weeklyTier = evaluateWeeklyTier(memberWeeklyHours(m.daily.focusMinutes));
          const avatarUrl = m.userId ? avatars?.[m.userId] : undefined;
          return (
            <li key={m.userTag}>
              <button
                onClick={() => onOpen(m)}
                className={
                  "flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all " +
                  (warlord
                    ? "border-accent-amber bg-card shadow-[0_0_24px_-4px_var(--accent-amber)]"
                    : "border-border bg-card hover:border-primary/50")
                }
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`${m.name} profile photo`}
                    loading="lazy"
                    className={
                      "h-12 w-12 shrink-0 rounded-full object-cover ring-2 " +
                      (warlord ? "ring-accent-amber" : "ring-primary/30")
                    }
                  />
                ) : (
                  <div
                    className={
                      "grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-bold " +
                      (warlord
                        ? "bg-accent-amber text-accent-amber-foreground"
                        : "bg-primary/15 text-primary")
                    }
                  >
                    {memberInitials(m.name)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold">{m.name}</span>
                    {m.isLeader && (
                      <Crown className="h-3.5 w-3.5 text-accent-amber" />
                    )}
                    {warlord && (
                      <Trophy className="h-3.5 w-3.5 text-accent-amber" />
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {m.userTag} · Rank #{m.productivityRank} · {m.daily.tier}
                  </p>
                  <div className="mt-1 flex gap-3 text-[10px] text-muted-foreground">
                    <span>{Math.round(m.daily.focusMinutes / 6) / 10}h focus</span>
                    <span>
                      {m.userTag === meTag
                        ? `${myTaskCounts.done}/${myTaskCounts.total}`
                        : `${m.daily.tasksDone}/${m.daily.tasksTotal}`}{" "}
                      tasks
                    </span>
                  </div>
                  <p className={"mt-0.5 text-[10px] font-bold uppercase tracking-[0.14em] " + (weeklyTier?.accent ?? "text-muted-foreground")}>
                    {weeklyTier ? `T${weeklyTier.tier} · ${weeklyTier.name}` : "UNRANKED"}
                  </p>
                </div>
                <div className="shrink-0 pl-1">
                  <WeeklyBadge tier={weeklyTier} size="md" />
                </div>
              </button>
            </li>
          );
        })}
       {Array.from({ length: slots }).map((_, i) => (
          <li key={`slot-${i}`}>
            <OpenSeatInvite councilId={council.id} userId={userId ?? ""} />
          </li>
        ))}
      </ul>
      {isLeader && (
        <section aria-labelledby="incoming-requests-title" className="border-t border-border pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 id="incoming-requests-title" className="font-bold">Incoming Join Requests</h3>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">{joinRequests.length}</span>
          </div>
          {requestsError && <p role="alert" className="mb-3 text-sm text-destructive">{requestsError}</p>}
          {joinRequests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending requests.</p>
          ) : (
            <ul className="divide-y divide-border">
              {joinRequests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{request.requesterName}</p>
                    <p className="font-mono text-xs text-muted-foreground">{request.requesterTag}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void handleJoinRequest(request, true)} disabled={workingRequestId !== null}>
                      {workingRequestId === request.id ? "Working…" : "Approve"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleJoinRequest(request, false)} disabled={workingRequestId !== null}>
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function OpenSeatInvite({ councilId, userId }: { councilId?: string; userId: string }) {
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sendInvite = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTag = tag.trim().toUpperCase();
    const formattedTag = cleanTag.startsWith("#") ? cleanTag : `#${cleanTag}`;
    if (!councilId || !/^#USR-[A-Z0-9]{4}$/.test(formattedTag)) {
      setError("Enter a player tag in the format #USR-XXXX.");
      setMessage(null);
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { data: target, error: lookupError } = await supabase
        .from("profiles")
        .select("id, user_tag, full_name")
        .ilike("user_tag", formattedTag)
        .limit(1)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!target) throw new Error("No player found with that tag.");
      if (target.id === userId) throw new Error("You are already in this council.");

      const { data: existingMember, error: memberError } = await supabase
        .from("council_members")
        .select("id")
        .eq("council_id", councilId)
        .eq("user_id", target.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (memberError) throw memberError;
      if (existingMember) throw new Error("That player already has a seat.");

      const { data: existingInvite, error: inviteCheckError } = await supabase
        .from("council_invites")
        .select("id")
        .eq("council_id", councilId)
        .eq("target_user_id", target.id)
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (inviteCheckError) throw inviteCheckError;
      if (existingInvite) throw new Error("An invite is already pending for that player.");

      const { error: insertError } = await supabase.from("council_invites").insert({
        council_id: councilId,
        invited_by: userId,
        target_user_id: target.id,
        target_tag: target.user_tag ?? formattedTag,
      });
      if (insertError) throw insertError;
      setMessage(`Invite sent to ${target.user_tag ?? formattedTag}.`);
      setTag("");
      toast.success("Council invite sent");
    } catch (inviteError) {
      const description = inviteError instanceof Error ? inviteError.message : "Could not send the invite.";
      setError(description);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={sendInvite} className="rounded-xl border border-dashed border-border p-3">
      <label className="mb-2 block text-xs font-semibold text-muted-foreground">Invite a player to this open seat</label>
      <div className="flex gap-2">
        <input
          aria-label="Player tag to invite"
          value={tag}
          onChange={(event) => {
            setTag(event.target.value);
            setError(null);
            setMessage(null);
          }}
          placeholder="#USR-XXXX"
          className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-sm uppercase"
        />
        <Button type="submit" size="sm" disabled={busy || !tag.trim()}>
          <Send className="h-3.5 w-3.5" /> {busy ? "Sending…" : "Invite"}
        </Button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {message && <p role="status" className="mt-2 text-xs font-medium text-primary">{message}</p>}
    </form>
  );
}

function OverlordPanel({ council }: { council: Council }) {
  const currentMonthName = new Date().toLocaleString("default", { month: "long" });

  const sortedMembers = useMemo(() => {
    return [...council.members].sort((a, b) => {
      const scoreA = a.daily.focusMinutes * 2 + a.daily.tasksDone * 10 + (a.daily.ghostsDone ?? 0) * 15;
      const scoreB = b.daily.focusMinutes * 2 + b.daily.tasksDone * 10 + (b.daily.ghostsDone ?? 0) * 15;
      return scoreB - scoreA;
    });
  }, [council.members]);

  const activeLeader = sortedMembers[0]?.name ?? "None";

  const weeklyWinners = council.weeklyWinners ?? [
    { week: 1, winner: activeLeader, score: "1,420 PTS" },
    { week: 2, winner: "Awaiting...", score: "—" },
    { week: 3, winner: "Awaiting...", score: "—" },
    { week: 4, winner: "Awaiting...", score: "—" },
  ];

  const wallOfHonor = council.wallOfHonor ?? [
    { month: "August", overlord: council.members[0]?.name ?? "Devbrat", score: "5,840 PTS" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-accent-amber/50 bg-card p-4">
        <div className="mb-2 flex items-center gap-2 text-accent-amber">
          <Flame className="h-5 w-5" />
          <h3 className="text-base font-black uppercase tracking-wide">
            {currentMonthName} Battle Royale
          </h3>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Weekly study scores determine each week's champion. At month-end, the supreme candidate is crowned <span className="text-foreground font-bold">WAR OVERLORD</span>.
        </p>

        <div className="grid grid-cols-2 gap-2">
          {weeklyWinners.map((w) => (
            <div
              key={w.week}
              className="rounded-xl border border-border bg-background/60 p-3 flex flex-col justify-between"
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Week {w.week} Winner
                </span>
                <p className="text-sm font-bold truncate mt-0.5 text-primary">
                  {w.winner}
                </p>
              </div>
              <span className="mt-2 font-mono text-[10px] text-accent-amber font-semibold">
                {w.score}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-primary/40 bg-card p-4">
        <div className="mb-2 flex items-center gap-2 text-primary">
          <Award className="h-5 w-5 text-accent-amber" />
          <h3 className="text-base font-black uppercase tracking-wide">
            Wall of Honor
          </h3>
        </div>
        <p className="text-xs text-muted-foreground mb-3">
          Immortalized monthly War Overlords embedded permanently into council history.
        </p>

        <ul className="flex flex-col gap-2">
          {wallOfHonor.map((h, i) => (
            <li
              key={i}
              className="flex items-center justify-between rounded-xl border border-border bg-background p-3"
            >
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-accent-amber shrink-0" />
                <div>
                  <p className="text-xs font-bold text-foreground">{h.overlord}</p>
                  <p className="text-[10px] uppercase text-muted-foreground">{h.month} Overlord</p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-accent-amber">{h.score}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ArmoryModal({
  member,
  meTag,
  avatarUrl,
  onClose,
}: {
  member: Member;
  meTag: string;
  avatarUrl?: string | undefined;
  onClose: () => void;
}) {
  const warlord = member.warlordUntil && member.warlordUntil > Date.now();
  const wake = member.daily.wakeUpAt
    ? new Date(member.daily.wakeUpAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  const isMe = member.userTag === meTag;
  const REV_TIER_TO_CORE: Record<number, CoreTierName> = {
    1: "BRONZE CORE",
    2: "IRON CORE",
    3: "STEEL SENTINEL",
    4: "TITANIUM WARDEN",
    5: "PLATINUM CORE",
  };
  const liveEntries = isMe
    ? getAllItems()
        .filter((i) => !i.paused)
        .map((i) => ({
          chapter: i.name,
          tier: REV_TIER_TO_CORE[i.displayTier ?? i.tier] ?? "BRONZE CORE",
          loops: i.displayLoopCount ?? i.loopCount ?? 0,
        }))
    : Object.entries(member.daily.chapterCores).map(([chapter, raw]) => ({
        chapter,
        tier: normalizeCoreTier(raw),
        loops: member.daily.coreLoops?.[chapter] ?? 0,
      }));

  const [inspect, setInspect] = useState<"tasks" | "ghosts" | null>(null);

  const taskList: InspectTask[] = isMe
    ? readTodayTaskList()
    : Array.from({ length: member.daily.tasksTotal }, (_, i) => ({
        title: `Mission ${i + 1}`,
        done: i < member.daily.tasksDone,
      }));
  const ghostList: InspectTask[] = isMe
    ? readTodayGhostList()
    : (() => {
        const g = ghostStats(member, isMe);
        const names = Object.keys(member.daily.chapterCores ?? {});
        return Array.from({ length: g.total }, (_, i) => ({
          title: names[i] ?? `Obligatory Recall ${i + 1}`,
          done: i < g.done,
        }));
      })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={
          "w-full max-w-md overflow-hidden rounded-t-3xl border border-border bg-card sm:rounded-3xl " +
          (warlord ? "shadow-[0_0_60px_-10px_var(--accent-amber)]" : "")
        }
      >
        <div className="flex items-center justify-between border-b border-border bg-primary/10 p-4">
          <div className="flex min-w-0 items-center gap-3">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${member.name} profile photo`}
                className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-primary/30"
              />
            ) : (
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                {memberInitials(member.name)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.14em] text-primary">
                Live Armory Sheet{isMe ? " · Synced with Library" : ""}
              </p>
              <h3 className="text-lg font-bold">{member.name}</h3>
              <p className="font-mono text-[10px] text-muted-foreground">
                {member.userTag}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4">
          <Stat label="Wake-up" value={wake} />
          <Stat
            label="Focus Today"
            value={(Math.round(member.daily.focusMinutes / 6) / 10) + " h"}
          />
          <Stat
            label="Tasks"
            value={
              isMe
                ? taskList.filter((t) => t.done).length + " / " + taskList.length
                : member.daily.tasksDone + " / " + member.daily.tasksTotal
            }
            onInspect={() => setInspect("tasks")}
            inspectLabel={`Inspect ${member.name}'s tasks`}
          />
          <Stat
            label="Ghost Tasks"
            value={(() => {
              const g = ghostStats(member, isMe);
              return g.done + " / " + g.total;
            })()}
            onInspect={() => setInspect("ghosts")}
            inspectLabel={`Inspect ${member.name}'s ghost tasks`}
          />
        </div>
        {inspect && (
          <TaskInspectModal
            title={inspect === "tasks" ? "Today's Tasks" : "Today's Ghost Tasks"}
            memberName={member.name}
            tasks={inspect === "tasks" ? taskList : ghostList}
            onClose={() => setInspect(null)}
          />
        )}
        <div className="border-t border-border p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Active Cores · Armory Wall
            </p>
            <span className="text-[10px] font-mono text-muted-foreground">
              {liveEntries.length} forged
            </span>
          </div>
          <ul className="flex max-h-[52vh] flex-col gap-2 overflow-y-auto pr-1">
            {liveEntries.map(({ chapter, tier, loops }) => {
              const tierNum = CORE_TIER_TO_IMAGE[tier];
              return (
                <li
                  key={chapter}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background/60 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{chapter}</p>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                      {tier}
                      {tier === "PLATINUM CORE" ? " · MASTERED" : ""}
                    </p>
                  </div>
                  <div className="relative shrink-0">
                    <img
                      src={`/cores/tier-${tierNum}.png`}
                      alt={tier}
                      width={64}
                      height={64}
                      draggable={false}
                      loading="lazy"
                      className="block h-16 w-16 select-none object-contain"
                      style={{
                        filter: `drop-shadow(0 0 10px ${ARMORY_GROUPS[tierNum - 1]?.glow ?? "rgba(255,255,255,0.35)"})`,
                      }}
                    />
                    {loops >= 1 && (
                      <span
                        className="absolute -right-1 -top-1 rounded-full border border-background bg-[oklch(0.72_0.28_25)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white shadow-[0_0_10px_oklch(0.7_0.3_25/0.75)]"
                        title={`Re-looped ${loops + 1}× total`}
                      >
                        ×{loops + 1}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
            {liveEntries.length === 0 && (
              <li className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                {isMe
                  ? "No chapters tracked yet. Open a note in Library to forge your first core."
                  : "No cores forged yet. The armory wall awaits."}
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  onInspect,
  inspectLabel,
}: {
  label: string;
  value: string;
  onInspect?: () => void;
  inspectLabel?: string;
}) {
  return (
    <div className="relative rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
      {onInspect && (
        <button
          type="button"
          onClick={onInspect}
          aria-label={inspectLabel ?? `Inspect ${label}`}
          className="absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"
        >
          <Eye className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function TaskInspectModal({
  title,
  memberName,
  tasks,
  onClose,
}: {
  title: string;
  memberName: string;
  tasks: InspectTask[];
  onClose: () => void;
}) {
  const done = tasks.filter((t) => t.done).length;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-t-3xl border border-border bg-card sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-border p-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              {memberName}
            </p>
            <h4 className="text-base font-bold">{title}</h4>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
              {done}/{tasks.length}
            </span>
            <button
              onClick={onClose}
              aria-label="Close"
              className="rounded-full p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <ul className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto p-4">
          {tasks.map((t, i) => (
            <li
              key={`${t.title}-${i}`}
              className="flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3"
            >
              {t.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span
                className={
                  "min-w-0 flex-1 truncate text-sm " +
                  (t.done ? "text-muted-foreground line-through" : "font-semibold")
                }
              >
                {t.title}
              </span>
            </li>
          ))}
          {tasks.length === 0 && (
            <li className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Nothing logged for today yet.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function ChatPanel({ council, inCouncil }: { council: Council; inCouncil: boolean }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 999999 });
  }, [council.chat.length]);

  const nameFor = (tag: string) =>
    council.members.find((m) => m.userTag === tag)?.name ?? tag;

  const onFile = async (f?: File) => {
    if (!f) return;
    setErr(null);
    setBusy(true);
    const r = await processAcademicImage(f);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error);
      return;
    }
    sendImage(r.dataUrl);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={scrollRef}
        className="h-[420px] overflow-y-auto rounded-2xl border border-border bg-card p-3"
      >
        <ul className="flex flex-col gap-2">
          {council.chat.map((m) => (
            <li
              key={m.id}
              className={
                m.memberTag === "#SYSTEM"
                  ? "self-center rounded-full bg-muted px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground"
                  : "max-w-[85%] rounded-2xl border border-border bg-background p-2"
              }
            >
              {m.memberTag !== "#SYSTEM" && (
                <p className="mb-1 text-[10px] font-semibold text-primary">
                  {nameFor(m.memberTag)}{" "}
                  <span className="font-mono text-muted-foreground">
                    {m.memberTag}
                  </span>
                </p>
              )}
              {m.kind === "text" ? (
                <p className="whitespace-pre-wrap text-sm">{m.body}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => setLightbox(m.body)}
                  className="block overflow-hidden rounded-md focus:outline-none focus:ring-2 focus:ring-accent-amber"
                  aria-label="Open image"
                >
                  <img
                    src={m.body}
                    alt="academic diagram"
                    className="max-h-72 cursor-zoom-in rounded-md"
                  />
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {inCouncil ? (
        <div className="rounded-2xl border border-border bg-card p-2">
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              placeholder="Coordinate a study block…"
              className="flex-1 resize-none rounded-md border border-border bg-background p-2 text-sm"
            />
            <div className="flex flex-col gap-1">
              <button
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="grid h-9 w-9 place-items-center rounded-md border border-accent-amber text-accent-amber"
                title="Upload academic diagram"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  sendChat(text);
                  setText("");
                }}
                className="grid h-9 w-9 place-items-center rounded-md bg-primary text-primary-foreground"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => onFile(e.target.files?.[0] ?? undefined)}
          />
          <p className="mt-1 text-[10px] text-muted-foreground">
            Monochrome high-contrast diagram auto-filter active. Max 400 KB.
          </p>
          {busy && (
            <p className="mt-1 text-[10px] text-accent-amber">Scanning image…</p>
          )}
          {err && <p className="mt-1 text-[10px] text-destructive">{err}</p>}
        </div>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          Join this council to participate in chat.
        </p>
      )}
      {lightbox && (
        <ImageLightbox src={lightbox} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}

function ImageLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/95">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/70">
          Diagram Viewer · {Math.round(zoom * 100)}%
        </p>
        <button
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full bg-white text-black"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div ref={stageRef} className="relative flex-1 select-none overflow-hidden flex items-center justify-center">
        <img
          src={src}
          alt="enlarged diagram"
          className="max-h-full max-w-full object-contain"
          draggable={false}
        />
      </div>
    </div>
  );
}

function ReportPanel({ council }: { council: Council }) {
  const data = useMemo(() => {
    const meTag = getMe().userTag;
    return council.members.map((m) => ({
      name: m.name.length > 8 ? m.name.slice(0, 7) + "…" : m.name,
      Focus: Math.round(m.daily.focusMinutes / 6) / 10,
      Tasks: m.daily.tasksDone,
      "Ghost Tasks": ghostStats(m, m.userTag === meTag).done,
    }));
  }, [council]);

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-2 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-accent-amber" />
          <h3 className="text-sm font-bold">Daily Battle Report</h3>
        </div>
        <p className="mb-3 text-[10px] text-muted-foreground">
          Auto-aggregated across focus hours, completed core missions & ghost recall tasks.
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer>
            <BarChart data={data}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={10} />
              <YAxis stroke="var(--muted-foreground)" fontSize={10} />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="Focus" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Tasks" fill="var(--accent-amber)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Ghost Tasks" fill="var(--foreground)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function MockLedgerPanel({
  council,
  inCouncil,
}: {
  council: Council;
  inCouncil: boolean;
}) {
  const [exam, setExam] = useState("");
  const [score, setScore] = useState("");
  const [scoreMax, setScoreMax] = useState("");

  const rows = council.members.map((m) => {
    const latest = [...council.mockLedger]
      .filter((x) => x.memberTag === m.userTag)
      .sort((a, b) => b.loggedAt - a.loggedAt)[0];
    return { m, latest };
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-border bg-card p-3">
        <div className="mb-2 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">Truth & Transparency Shield</h3>
        </div>
        <p className="mb-3 text-[10px] text-muted-foreground">
          Cross-examines app productivity ranks against verified mock scores.
        </p>
        <div className="-mx-3 overflow-x-auto px-3">
          <table className="w-full min-w-[380px] table-fixed border-separate border-spacing-y-1 text-xs">
            <colgroup>
              <col className="w-[32%]" />
              <col className="w-[16%]" />
              <col className="w-[26%]" />
              <col className="w-[26%]" />
            </colgroup>
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <th className="px-2 py-1.5">Member</th>
                <th className="px-1 py-1.5">Rank</th>
                <th className="px-2 py-1.5">Score</th>
                <th className="px-2 py-1.5">Exam</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, latest }) => (
                <tr key={m.userTag} className="rounded-lg bg-background/60">
                  <td className="truncate px-2 py-2 font-semibold">{m.name}</td>
                  <td className="px-1 py-2 font-mono">#{m.productivityRank}</td>
                  <td className="px-2 py-2 font-mono">
                    {latest ? `${latest.score} / ${latest.scoreMax}` : "—"}
                  </td>
                  <td className="truncate px-2 py-2 text-muted-foreground">
                    {latest?.examName ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {inCouncil && (
        <div className="rounded-2xl border border-border bg-card p-3">
          <p className="mb-2 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            Log Mock Score
          </p>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={exam}
              onChange={(e) => setExam(e.target.value)}
              placeholder="Exam Name"
              className="col-span-3 rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            />
            <input
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder="Score"
              inputMode="numeric"
              className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            />
            <input
              value={scoreMax}
              onChange={(e) => setScoreMax(e.target.value)}
              placeholder="Max Score"
              inputMode="numeric"
              className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            />
            <button
              onClick={() => {
                logMockScore({
                  examName: exam,
                  score: Number(score) || 0,
                  scoreMax: Number(scoreMax) || 1,
                });
                setExam("");
                setScore("");
                setScoreMax("");
              }}
              className="rounded-md bg-primary py-1.5 text-xs font-semibold text-primary-foreground"
            >
              Log Score
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ExilePanel({ council, meTag }: { council: Council; meTag: string }) {
  const inCouncil = council.members.some((m) => m.userTag === meTag);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-destructive/40 bg-card p-3">
        <div className="mb-2 flex items-center gap-2">
          <Gavel className="h-4 w-4 text-destructive" />
          <h3 className="text-sm font-bold">Vote to Exile</h3>
        </div>
        <p className="text-[10px] text-muted-foreground">
          3 downvotes within 24 hours exiles an inactive or dishonest member, opening their seat.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {council.members
          .filter((m) => m.userTag !== meTag)
          .map((m) => {
            const downs = activeDownVotes(m.userTag);
            return (
              <li
                key={m.userTag}
                className="flex items-center justify-between rounded-xl border border-border bg-card p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{m.name}</p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {m.userTag}
                  </p>
                  <p className="mt-1 text-[10px] text-destructive">
                    {downs}/3 downvotes
                  </p>
                </div>
                {inCouncil && (
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => castExileVote(m.userTag, false)}
                      className="grid h-8 w-8 place-items-center rounded-md border border-border text-muted-foreground"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => castExileVote(m.userTag, true)}
                      className="grid h-8 w-8 place-items-center rounded-md border border-destructive text-destructive"
                    >
                      <Gavel className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
      </ul>
    </div>
  );
}
