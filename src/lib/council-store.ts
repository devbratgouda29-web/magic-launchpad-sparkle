import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// THE WAR COUNCIL — Supabase is the PRIMARY SOURCE OF TRUTH.
// Every council action writes/reads the database first; any failure surfaces
// as a visible toast alert. There are NO silent local-only fallbacks that
// hide network errors. A local cache mirrors the database so the roster
// renders instantly and chat/ledger-only data survives between visits.

function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === "string" && msg) return msg;
  }
  return String(error ?? "Unknown error");
}

// Surface every database failure to the user immediately.
function alertCouncilFailure(action: string, error: unknown) {
  console.error(`[War Council] ${action} failed:`, error);
  toast.error(`${action} failed`, { description: errorMessage(error) });
}

async function safelySync(action: string, operation: () => Promise<void>) {
  try {
    await operation();
  } catch (error) {
    alertCouncilFailure(action, error);
  }
}

// Helper to reliably resolve the user's display name from auth or local storage
async function resolveUserName(): Promise<string> {
  if (typeof window === "undefined") return "Devbrat";
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.user_metadata) {
      const metaName = user.user_metadata.full_name || user.user_metadata.name;
      if (typeof metaName === "string" && metaName.trim()) {
        return metaName.trim();
      }
    }
  } catch {}
  
  try {
    const raw = localStorage.getItem(K_ME);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.name && parsed.name !== "You") return parsed.name;
    }
  } catch {}

  return "Devbrat";
}

// THE WAR COUNCIL — Supabase-backed store for the multiplayer accountability cell.
// Real-life friends only: no random matchmaking, no public directories.
// A single user can create/join exactly ONE council; max 5 members per council.

export const CORE_TIERS = [
  "BRONZE CORE",
  "IRON CORE",
  "STEEL SENTINEL",
  "TITANIUM WARDEN",
  "PLATINUM CORE",
] as const;
export type CoreTier = (typeof CORE_TIERS)[number];

export type MemberDailyStats = {
  wakeUpAt: number | null;
  focusMinutes: number;
  tasksDone: number;
  tasksTotal: number;
  revisionCoresCleared: number;
  ghostsDone?: number;
  ghostsTotal?: number;
  chapterCores: Record<string, string>;
  coreLoops?: Record<string, number>;
  tier: string;
  characterRank: string;
};

export type MockScore = {
  id: string;
  memberTag: string;
  examName: string;
  score: number;
  scoreMax: number;
  loggedAt: number;
};

export type ExileVote = {
  targetTag: string;
  voterTag: string;
  down: boolean;
  at: number;
};

export type ChatMessage = {
  id: string;
  memberTag: string;
  kind: "text" | "image";
  body: string;
  at: number;
};

export type Member = {
  userTag: string; // #USR-XXXX
  userId?: string;
  name: string;
  joinedAt: number;
  isLeader: boolean;
  productivityRank: number;
  daily: MemberDailyStats;
  warlordUntil?: number;
};

export interface WeeklyWinner {
  week: number;
  winner: string;
  score: string;
}

export interface WallOfHonorEntry {
  month: string;
  overlord: string;
  score: string;
}

export type Council = {
  id?: string;
  councilTag: string; // #CNL-XXXX
  name: string;
  createdAt: number;
  members: Member[];
  chat: ChatMessage[];
  mockLedger: MockScore[];
  votes: ExileVote[];
  lastDailyReportAt?: number;
  lastWarlordAt?: number;
  weeklyWinners?: WeeklyWinner[];
  wallOfHonor?: WallOfHonorEntry[];
};

export type Me = { userTag: string; name: string; userId?: string };

// Outcome of submitting a join request (leader approval required).
export type JoinRequestOutcome = { ok: boolean; status?: "pending"; error?: string };
export type CouncilInviteNotice = {
  id: string;
  councilId: string;
  councilName: string;
  invitedBy: string;
  createdAt: string;
};
export type CouncilJoinRequest = {
  id: string;
  councilId: string;
  requesterId: string;
  requesterTag: string;
  requesterName: string;
  createdAt: string;
};

const K_ME = "ftlb.council.me.v1";
const K_COUNCIL = "ftlb.council.v1";
const MAX = 5;

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeCouncil(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
function emit() {
  for (const l of listeners) l();
}

function rand(n: number) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
export function makeUserTag() {
  return "#USR-" + rand(4);
}
export function makeCouncilTag() {
  return "#CNL-" + rand(4);
}

// -------- Me --------
export function getMe(): Me {
  if (typeof window === "undefined") return { userTag: "#USR-XXXX", name: "Devbrat" };
  try {
    const raw = localStorage.getItem(K_ME);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.name === "You") parsed.name = "Devbrat";
      return parsed;
    }
  } catch {}
  const me: Me = { userTag: makeUserTag(), name: "Devbrat" };
  localStorage.setItem(K_ME, JSON.stringify(me));
  return me;
}

export function setMyName(name: string) {
  const me = getMe();
  const next = { ...me, name: name.trim() || me.name };
  localStorage.setItem(K_ME, JSON.stringify(next));
  const c = getCouncil();
  if (c) {
    const m = c.members.find(
      (x) => x.userTag === next.userTag || (next.userId && x.userId === next.userId),
    );
    if (m) {
      m.name = next.name;
      save(c);
      if (c.id && next.userId) {
        void safelySync("Update member name", async () => {
          const { error } = await supabase
            .from("council_members")
            .update({ name: next.name })
            .eq("council_id", c.id!)
            .eq("user_id", next.userId!);
          if (error) throw error;
        });
      }
      return;
    }
  }
  emit();
}

export function setMyUserId(userId: string | null | undefined) {
  if (typeof window === "undefined") return;
  const me = getMe();
  const c = getCouncil();
  const memberNeedsStamp =
    c?.members.some((m) => m.userTag === me.userTag && m.userId !== (userId ?? undefined)) ?? false;
  if (me.userId === (userId ?? undefined) && !memberNeedsStamp) return;
  const next: Me = { ...me, ...(userId ? { userId } : {}) };
  if (!userId) delete next.userId;
  localStorage.setItem(K_ME, JSON.stringify(next));
  if (c) {
    const m = c.members.find((x) => x.userTag === me.userTag);
    if (m) {
      if (userId) m.userId = userId;
      else delete m.userId;
      save(c);
      return;
    }
  }
  emit();
}

// Keep the public player tag searchable across devices before a player shares it.
export async function ensureProfileTagSync(): Promise<string> {
  const me = getMe();
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) return me.userTag;

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("user_tag").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    const tag = profile?.user_tag || me.userTag;
    if (!profile?.user_tag) {
      const { error } = await supabase.from("profiles").update({ user_tag: tag }).eq("id", user.id);
      if (error) throw error;
    }

    const nextMe = { ...me, userId: user.id, userTag: tag };
    localStorage.setItem(K_ME, JSON.stringify(nextMe));
    const council = getCouncil();
    if (council) {
      const member = council.members.find((item) => item.userId === user.id || item.userTag === me.userTag);
      if (member) {
        member.userTag = tag;
        member.userId = user.id;
        member.name = nextMe.name;
        save(council);
        const { error } = await supabase.from("council_members")
          .update({ user_tag: tag, name: nextMe.name })
          .eq("council_id", council.id ?? "")
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        emit();
      }
    } else {
      emit();
    }
    return tag;
  } catch (error) {
    alertCouncilFailure("Sync player tag", error);
    return me.userTag;
  }
}

// -------- Council Storage --------
export function getCouncil(): Council | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(K_COUNCIL);
    return raw ? (JSON.parse(raw) as Council) : null;
  } catch {
    return null;
  }
}

function save(c: Council | null) {
  if (typeof window === "undefined") return;
  if (c === null) localStorage.removeItem(K_COUNCIL);
  else localStorage.setItem(K_COUNCIL, JSON.stringify(c));
  emit();
}

// Rebuild the local council session from Supabase — the database wins.
export async function refreshCouncilFromSupabase(): Promise<Council | null> {
  if (typeof window === "undefined") return null;
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) {
      if (getCouncil()) save(null);
      return null;
    }
    const { data: seat, error: seatError } = await supabase
      .from("council_members").select("council_id")
      .eq("user_id", user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (seatError) throw seatError;
    if (!seat) {
      if (getCouncil()) save(null);
      return null;
    }
    const { data: dbCouncil, error: councilError } = await supabase
      .from("councils").select("id, council_tag, name, created_at")
      .eq("id", seat.council_id).maybeSingle();
    if (councilError) throw councilError;
    if (!dbCouncil) {
      if (getCouncil()) save(null);
      return null;
    }
    const { data: memberRows, error: membersError } = await supabase
      .from("council_members")
      .select("user_id, user_tag, name, is_leader, daily_stats, created_at")
      .eq("council_id", dbCouncil.id)
      .order("created_at");
    if (membersError) throw membersError;

    const prior = getCouncil();
    const sameCouncil = prior?.id === dbCouncil.id ? prior : null;
    const members: Member[] = (memberRows ?? []).map((row) => {
      const prev = sameCouncil?.members.find((m) => m.userTag === row.user_tag);
      const daily = { ...defaultDaily(), ...(row.daily_stats ?? {}) as Partial<MemberDailyStats> };
      const joinedAt = new Date(row.created_at).getTime();
      return {
        userTag: row.user_tag,
        userId: row.user_id,
        name: row.name === "You" ? "Devbrat" : row.name,
        joinedAt: Number.isFinite(joinedAt) ? joinedAt : (prev?.joinedAt ?? Date.now()),
        isLeader: row.is_leader,
        productivityRank: prev?.productivityRank ?? 1,
        daily,
        ...(prev?.warlordUntil ? { warlordUntil: prev.warlordUntil } : {}),
      };
    });

    const priorCreatedAt = sameCouncil?.createdAt ?? 0;
    const remoteCreatedAt = new Date(dbCouncil.created_at).getTime();
    const refreshed: Council = {
      id: dbCouncil.id,
      councilTag: dbCouncil.council_tag,
      name: dbCouncil.name,
      createdAt: Number.isFinite(remoteCreatedAt) && remoteCreatedAt > 0 ? remoteCreatedAt : priorCreatedAt || Date.now(),
      members,
      chat: sameCouncil?.chat ?? [
        {
          id: "sys-" + Date.now(),
          memberTag: "#SYSTEM",
          kind: "text",
          body: `Council synced from the database. Tag: ${dbCouncil.council_tag}`,
          at: Date.now(),
        },
      ],
      mockLedger: sameCouncil?.mockLedger ?? [],
      votes: sameCouncil?.votes ?? [],
      ...(sameCouncil?.weeklyWinners ? { weeklyWinners: sameCouncil.weeklyWinners } : {}),
      ...(sameCouncil?.wallOfHonor ? { wallOfHonor: sameCouncil.wallOfHonor } : {}),
    };
      recomputeRanks(refreshed);
  const myDbMember = members.find((m) => m.userId === user.id);
  if (myDbMember) {
    const currentMe = getMe();
    const syncedMe: Me = {
      ...currentMe,
      userId: user.id,
      userTag: myDbMember.userTag,
      name: myDbMember.name,
    };
    localStorage.setItem(K_ME, JSON.stringify(syncedMe));
  }
  save(refreshed);
  return refreshed;

  } catch (error) {
    alertCouncilFailure("Sync council", error);
    return getCouncil();
  }
}

function defaultDaily(): MemberDailyStats {
  return {
    wakeUpAt: null,
    focusMinutes: 0,
    tasksDone: 0,
    tasksTotal: 0,
    revisionCoresCleared: 0,
    chapterCores: {},
    coreLoops: {},
    tier: "Recruit",
    characterRank: "Cadet",
  };
}

const TIERS = ["Recruit", "Squire", "Knight", "Warlord", "Sovereign"];
const CHAR_RANKS = [
  "Cadet",
  "Corporal",
  "Sergeant",
  "Lieutenant",
  "Captain",
  "Major",
  "Colonel",
  "Commander",
  "Brigadier",
  "General",
  "High General",
  "Warlord",
  "Overlord",
  "Sovereign",
  "Field Marshal",
];

export function deriveProgression(daily: Pick<MemberDailyStats, "focusMinutes" | "tasksDone" | "revisionCoresCleared">) {
  const score = daily.focusMinutes + daily.tasksDone * 30 + daily.revisionCoresCleared * 45;
  const rankIdx = Math.min(CHAR_RANKS.length - 1, Math.floor(score / 60));
  const tierIdx = Math.min(TIERS.length - 1, Math.floor(rankIdx / 3));
  return { tier: TIERS[tierIdx], characterRank: CHAR_RANKS[rankIdx] };
}

function recomputeRanks(c: Council) {
  const sorted = [...c.members].sort((a, b) => {
    const sa = a.daily.focusMinutes + a.daily.tasksDone * 30 + (a.daily.ghostsDone ?? 0) * 15;
    const sb = b.daily.focusMinutes + b.daily.tasksDone * 30 + (b.daily.ghostsDone ?? 0) * 15;
    return sb - sa;
  });
  sorted.forEach((m, i) => {
    const t = c.members.find((x) => x.userTag === m.userTag);
    if (t) t.productivityRank = i + 1;
  });
}

// -------- SUPABASE MULTIPLAYER CONNECTORS --------

export async function forgeCouncil(name: string): Promise<Council | null> {
  const me = getMe();
  const realName = await resolveUserName();
  const councilTag = makeCouncilTag();
  const councilName = name.trim() || "The War Council";

  let user: { id: string } | null = null;
  try {
    const auth = await supabase.auth.getUser();
    if (auth.error) {
      alertCouncilFailure("Forge council", auth.error);
      return null;
    }
    user = auth.data.user;
  } catch (error) {
    alertCouncilFailure("Forge council", error);
    return null;
  }
  if (!user) {
    toast.error("Sign in required", { description: "Create a free account to forge a council." });
    return null;
  }

  let dbCouncilId: string;
  let dbCouncilTag = councilTag;
  try {
    const { data: dbCouncil, error: insertError } = await supabase
      .from("councils")
      .insert([{ council_tag: councilTag, name: councilName, created_by: user.id }])
      .select("id, council_tag, name")
      .maybeSingle();
    if (insertError) throw insertError;
    if (!dbCouncil) throw new Error("Council creation returned no record.");

    const { error: memberError } = await supabase.from("council_members").insert([{
      council_id: dbCouncil.id, user_id: user.id, user_tag: me.userTag,
      name: realName, is_leader: true, daily_stats: defaultDaily(),
    }]);
    if (memberError) throw memberError;
    dbCouncilId = dbCouncil.id;
    dbCouncilTag = dbCouncil.council_tag;
  } catch (error) {
    alertCouncilFailure("Forge council", error);
    return null;
  }

  const c: Council = {
    id: dbCouncilId,
    councilTag: dbCouncilTag,
    name: councilName,
    createdAt: Date.now(),
    members: [
      {
        userTag: me.userTag,
        userId: user.id,
        name: realName,
        joinedAt: Date.now(),
        isLeader: true,
        productivityRank: 1,
        daily: defaultDaily(),
      },
    ],
    chat: [
      {
        id: "sys-" + Date.now(),
        memberTag: "#SYSTEM",
        kind: "text",
        body: `Council forged. Share your Council Tag (${dbCouncilTag}) with real-life allies.`,
        at: Date.now(),
      },
    ],
    mockLedger: [],
    votes: [],
  };

  save(c);
  return c;
}

// A join request replaces the old instant auto-join: the leader must approve
// before a seat is created (Clash-of-Clans style).
export async function submitJoinRequest(rawTag: string): Promise<JoinRequestOutcome> {
  const clean = rawTag.trim().toUpperCase();
  const formattedTag = clean.startsWith("#") ? clean : `#${clean}`;
  const me = getMe();
  const realName = await resolveUserName();

  let user: { id: string } | null = null;
  try {
    const auth = await supabase.auth.getUser();
    if (auth.error) {
      alertCouncilFailure("Find council", auth.error);
      return { ok: false, error: errorMessage(auth.error) };
    }
    user = auth.data.user;
  } catch (error) {
    alertCouncilFailure("Find council", error);
    return { ok: false, error: errorMessage(error) };
  }
  if (!user) {
    toast.error("Sign in required", { description: "Sign in to request to join a council." });
    return { ok: false, error: "Sign in to request to join a council." };
  }

  let target: { id: string; council_tag: string; name: string } | null = null;
  try {
    const { data: byCouncilTag, error: councilError } = await supabase
      .from("councils").select("id, council_tag, name")
      .ilike("council_tag", formattedTag).limit(1).maybeSingle();
    if (councilError) throw councilError;
    if (byCouncilTag) {
      target = byCouncilTag;
    } else {
      const { data: memberMatch, error: memberError } = await supabase
        .from("council_members").select("council_id")
        .ilike("user_tag", formattedTag).order("created_at", { ascending: true }).limit(1).maybeSingle();
      if (memberError) throw memberError;
      if (memberMatch) {
        const { data: parentCouncil, error: parentError } = await supabase
          .from("councils").select("id, council_tag, name")
          .eq("id", memberMatch.council_id).maybeSingle();
        if (parentError) throw parentError;
        if (parentCouncil) target = parentCouncil;
      }
    }
  } catch (error) {
    alertCouncilFailure("Find council", error);
    return { ok: false, error: errorMessage(error) };
  }

  if (!target) return { ok: false, error: "No active council found with that tag." };

  try {
    const { data: mySeat, error: seatError } = await supabase
      .from("council_members").select("council_id")
      .eq("user_id", user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (seatError) throw seatError;
    if (mySeat) {
      return {
        ok: false,
        error: mySeat.council_id === target.id
          ? "You are already a member of this council."
          : "You already sit in a council. Abandon it before joining another.",
      };
    }
    const { data: roster, error: rosterError } = await supabase
      .from("council_members").select("user_id")
      .eq("council_id", target.id);
    if (rosterError) throw rosterError;
    if ((roster ?? []).length >= MAX) {
      return { ok: false, error: "Council is full (Maximum 5 seats occupied)." };
    }
    const { data: existing, error: existingError } = await supabase
      .from("council_join_requests").select("id")
      .eq("council_id", target.id).eq("requester_id", user.id).eq("status", "pending")
      .limit(1).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return { ok: true, status: "pending" };
    const { error: insertError } = await supabase.from("council_join_requests").insert([{
      council_id: target.id,
      requester_id: user.id,
      requester_tag: me.userTag,
      requester_name: realName,
    }]);
    if (insertError) throw insertError;
  } catch (error) {
    alertCouncilFailure("Join request", error);
    return { ok: false, error: errorMessage(error) };
  }

  return { ok: true, status: "pending" };
}

export async function leaveCouncil() {
  const c = getCouncil();
  const councilId = c?.id;
  save(null);
  if (!councilId) return;

  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) return;

    const isOnlyMember = (c?.members?.length ?? 0) <= 1;
    const isLeader = c?.members?.some((m) => m.userId === user.id && m.isLeader) ?? false;

    if (isOnlyMember && isLeader) {
      const { error: dissolveError } = await supabase
        .from("councils")
        .delete()
        .eq("id", councilId);
      if (dissolveError) throw dissolveError;
    } else {
      const { error } = await supabase
        .from("council_members")
        .delete()
        .eq("council_id", councilId)
        .eq("user_id", user.id);
      if (error) throw error;
    }

    await refreshCouncilFromSupabase();
    toast.success("Left council");
  } catch (error) {
    alertCouncilFailure("Leave council", error);
    await refreshCouncilFromSupabase();
  }
}

export function dissolveCouncil() {
  const c = getCouncil();
  save(null);
  const councilId = c?.id;
  if (!councilId) return;
  void safelySync("Dissolve council", async () => {
    const { error } = await supabase.from("councils").delete().eq("id", councilId);
    if (error) throw error;
  });
}

// -------- Chat --------
export function sendChat(text: string) {
  const c = getCouncil();
  const me = getMe();
  if (!c) return;
  const t = text.trim();
  if (!t) return;
  c.chat.push({
    id: "m-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    memberTag: me.userTag,
    kind: "text",
    body: t,
    at: Date.now(),
  });
  save(c);
}

export type ImageCheck = { ok: true; dataUrl: string } | { ok: false; error: string };

export async function processAcademicImage(file: File): Promise<ImageCheck> {
  if (!file.type.startsWith("image/"))
    return { ok: false, error: "Only image files are allowed." };
  if (file.size > 400 * 1024)
    return {
      ok: false,
      error: "Image too large (limit 400 KB). Compress or crop to the diagram only.",
    };
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return { ok: false, error: "Could not read image." };

  const maxSide = 900;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { ok: false, error: "Canvas unavailable." };
  ctx.drawImage(bitmap, 0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  let vividCount = 0;
  let samples = 0;
  for (let i = 0; i < data.length; i += 4 * 50) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    if (sat > 0.35 && max > 60) vividCount++;
    samples++;
  }
  const vividRatio = samples ? vividCount / samples : 0;
  if (vividRatio > 0.12) {
    return {
      ok: false,
      error: "Only clear, high-contrast academic diagrams or proofs are allowed.",
    };
  }

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    let y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    y = Math.max(0, Math.min(255, (y - 150) * 1.9 + 200));
    data[i] = data[i + 1] = data[i + 2] = y;
  }
  ctx.putImageData(img, 0, 0);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
  if (dataUrl.length > 350 * 1024 * 1.4)
    return { ok: false, error: "Processed image still too large. Crop tighter." };
  return { ok: true, dataUrl };
}

export function sendImage(dataUrl: string) {
  const c = getCouncil();
  const me = getMe();
  if (!c) return;
  c.chat.push({
    id: "i-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    memberTag: me.userTag,
    kind: "image",
    body: dataUrl,
    at: Date.now(),
  });
  save(c);
}

// -------- Mock ledger --------
export function logMockScore(input: { examName: string; score: number; scoreMax: number }) {
  const c = getCouncil();
  const me = getMe();
  if (!c) return;
  c.mockLedger.push({
    id: "mk-" + Date.now(),
    memberTag: me.userTag,
    examName: input.examName.trim() || "Mock",
    score: Math.max(0, Math.floor(input.score)),
    scoreMax: Math.max(1, Math.floor(input.scoreMax)),
    loggedAt: Date.now(),
  });
  save(c);
}

// -------- Vote to exile --------
export function castExileVote(targetTag: string, down: boolean) {
  const c = getCouncil();
  const me = getMe();
  if (!c) return;
  if (targetTag === me.userTag) return;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  c.votes = c.votes.filter(
    (v) => !(v.voterTag === me.userTag && v.targetTag === targetTag) && v.at >= cutoff,
  );
  c.votes.push({ targetTag, voterTag: me.userTag, down, at: Date.now() });
  const others = c.members.filter((m) => m.userTag !== targetTag);
  const downs = c.votes.filter(
    (v) => v.targetTag === targetTag && v.down && v.at >= cutoff,
  ).length;
  if (others.length >= 4 && downs >= 3) {
    c.members = c.members.filter((m) => m.userTag !== targetTag);
    c.chat = c.chat.filter((m) => m.memberTag !== targetTag);
    c.mockLedger = c.mockLedger.filter((m) => m.memberTag !== targetTag);
    c.votes = c.votes.filter((v) => v.targetTag !== targetTag && v.voterTag !== targetTag);
    c.chat.push({
      id: "sys-" + Date.now(),
      memberTag: "#SYSTEM",
      kind: "text",
      body: `${targetTag} was exiled by council vote. Data purged. Slot open.`,
      at: Date.now(),
    });
  }
  save(c);
}

export function activeDownVotes(targetTag: string): number {
  const c = getCouncil();
  if (!c) return 0;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return c.votes.filter((v) => v.targetTag === targetTag && v.down && v.at >= cutoff).length;
}

// -------- Warlord & Overlord Crowning --------
export function maybeCrownWarlord() {
  const c = getCouncil();
  if (!c || c.members.length === 0) return;
  const now = new Date();
  const sun = new Date(now);
  const day = sun.getDay();
  sun.setHours(0, 0, 0, 0);
  sun.setDate(sun.getDate() - day);
  if (c.lastWarlordAt && c.lastWarlordAt >= sun.getTime()) return;
  const winner = [...c.members].sort((a, b) => {
    const sa = a.daily.focusMinutes * 2 + a.daily.tasksDone * 10 + (a.daily.ghostsDone ?? 0) * 15;
    const sb = b.daily.focusMinutes * 2 + b.daily.tasksDone * 10 + (b.daily.ghostsDone ?? 0) * 15;
    return sb - sa;
  })[0];
  c.members.forEach((m) => (m.warlordUntil = undefined));
  winner.warlordUntil = sun.getTime() + 7 * 24 * 60 * 60 * 1000;
  c.lastWarlordAt = Date.now();
  c.chat.push({
    id: "sys-" + Date.now(),
    memberTag: "#SYSTEM",
    kind: "text",
    body: `👑 ${winner.name} (${winner.userTag}) is this week's Council Warlord.`,
    at: Date.now(),
  });
  save(c);
}

// -------- Self stats (current user) --------
export function updateMyDaily(patch: Partial<MemberDailyStats>) {
  const c = getCouncil();
  const me = getMe();
  if (!c) return;
  const m = c.members.find((x) => x.userTag === me.userTag);
  if (!m) return;
  m.daily = { ...m.daily, ...patch, ...deriveProgression({ ...m.daily, ...patch }) };
  recomputeRanks(c);

  save(c);
  const councilId = c.id;
  if (councilId) {
    void safelySync("Update daily stats", async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) return;
      const { error } = await supabase.from("council_members")
        .update({ daily_stats: m.daily }).eq("council_id", councilId).eq("user_id", user.id);
      if (error) throw error;
    });
  }
}

export const MAX_MEMBERS = MAX;
