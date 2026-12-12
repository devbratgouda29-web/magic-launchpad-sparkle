import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Sales analytics per note — admin only (reads all purchases). */
export const getNoteSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("purchases").select("note_id");
    if (error) throw new Error(error.message);

    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      counts[row.note_id] = (counts[row.note_id] ?? 0) + 1;
    }
    return counts;
  });

/** Signs only legacy preview files attached to notes visible to this user. */
export const signNotePreviewUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    if (typeof input !== "object" || input === null || !("paths" in input)) {
      throw new Error("Invalid preview request.");
    }
    const rawPaths = input.paths;
    if (!Array.isArray(rawPaths) || rawPaths.length === 0 || rawPaths.length > 100) {
      throw new Error("Invalid preview request.");
    }
    const paths: string[] = [];
    for (const path of rawPaths) {
      if (
        typeof path !== "string" ||
        path.length === 0 ||
        path.length > 1024 ||
        path.startsWith("/") ||
        path.startsWith("previews/") ||
        path.includes("\\") ||
        path.split("/").includes("..")
      ) {
        throw new Error("Invalid preview request.");
      }
      paths.push(path);
    }
    return { paths: Array.from(new Set(paths)) };
  })
  .handler(async ({ data, context }) => {
    const { data: notes, error: notesError } = await context.supabase
      .from("notes")
      .select("preview_images")
      .overlaps("preview_images", data.paths)
      .limit(100);
    if (notesError) throw new Error("Could not verify note preview access.");

    const requested = new Set(data.paths);
    const allowed = new Set<string>();
    for (const note of notes ?? []) {
      for (const path of note.preview_images ?? []) {
        if (requested.has(path)) allowed.add(path);
      }
    }
    const allowedPaths = data.paths.filter((path) => allowed.has(path));
    if (allowedPaths.length === 0) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signingError } = await supabaseAdmin.storage
      .from("note-previews")
      .createSignedUrls(allowedPaths, 3600);
    if (signingError) throw new Error("Could not create note preview links.");

    const signedByPath = new Map<string, string>();
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) signedByPath.set(item.path, item.signedUrl);
    }
    return allowedPaths.flatMap((path) => {
      const url = signedByPath.get(path);
      return url ? [{ path, url }] : [];
    });
  });
