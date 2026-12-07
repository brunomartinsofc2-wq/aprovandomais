import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Deletes the signed-in user from Supabase Auth. The profiles row goes with it
// (ON DELETE CASCADE). The service-role client is loaded inside the handler so it
// never ships to the browser bundle.
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error !== null) {
      throw new Error("Não foi possível excluir a conta.");
    }
    return { ok: true };
  });
