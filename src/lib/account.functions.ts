import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Deletes the signed-in user from Supabase Auth. The profiles row goes with it
// (ON DELETE CASCADE). The service-role client is loaded inside the handler so it
// never ships to the browser bundle.
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true }> => {
    // Delete only this authenticated account's private files before its profile cascades.
    const removeFiles = async (): Promise<void> => {
      const { data: files, error: listError } = await context.supabase.storage.from("aprova-private").list(context.userId, { limit: 100 });
      if (listError !== null) {
        throw new Error("Não foi possível remover suas fotos. Tente novamente.");
      }
      if (files.length === 0) {
        return;
      }
      const { error: removeError } = await context.supabase.storage.from("aprova-private").remove(files.map((file) => `${context.userId}/${file.name}`));
      if (removeError !== null) {
        throw new Error("Não foi possível remover suas fotos. Tente novamente.");
      }
      await removeFiles();
    };
    await removeFiles();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error !== null) {
      throw new Error("Não foi possível excluir a conta.");
    }
    return { ok: true };
  });
