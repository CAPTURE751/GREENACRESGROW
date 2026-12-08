import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { buildFarmMembershipPayload, buildNewUserProfileUpdate, USER_ROLES } from "./farm-membership.ts";

const CreateUserRequestSchema = z.object({
  action: z.literal("create"),
  email: z.string().trim().email().max(254),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(160).optional(),
  role: z.enum(USER_ROLES).optional(),
  farm_id: z.string().uuid(),
}).strict();

const DeleteUserRequestSchema = z.object({
  action: z.literal("delete"),
  user_id: z.string().uuid(),
}).strict();

const RequestSchema = z.discriminatedUnion("action", [CreateUserRequestSchema, DeleteUserRequestSchema]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: "Invalid request.", details: parsed.error.flatten().fieldErrors }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: "User management is temporarily unavailable." }, 500);
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const authorization = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
    if (authError || !caller) {
      return jsonResponse({ error: "Unauthorized." }, 401);
    }

    const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("user_id", caller.id)
      .maybeSingle();

    if (callerProfileError) {
      return jsonResponse({ error: "Unable to verify account permissions." }, 500);
    }
    if (callerProfile?.role !== "admin") {
      return jsonResponse({ error: "Admin access required." }, 403);
    }

    if (parsed.data.action === "create") {
      const input = parsed.data;
      const { data: farm, error: farmError } = await supabaseAdmin
        .from("farms")
        .select("id, owner_id")
        .eq("id", input.farm_id)
        .maybeSingle();

      if (farmError) {
        return jsonResponse({ error: "Unable to verify the selected farm." }, 500);
      }
      if (!farm) {
        return jsonResponse({ error: "The selected farm was not found." }, 404);
      }

      const { data: ownerMembership, error: ownerMembershipError } = await supabaseAdmin
        .from("farm_members")
        .select("id")
        .eq("farm_id", farm.id)
        .eq("user_id", caller.id)
        .eq("role", "owner")
        .maybeSingle();

      if (ownerMembershipError) {
        return jsonResponse({ error: "Unable to verify farm access." }, 500);
      }
      if (farm.owner_id !== caller.id && !ownerMembership) {
        return jsonResponse({ error: "Only a farm owner can add users to that farm." }, 403);
      }

      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: true,
        user_metadata: { name: input.name },
      });

      if (createError) {
        return jsonResponse({ error: createError.message }, 400);
      }
      if (!created.user) {
        return jsonResponse({ error: "The account could not be created." }, 500);
      }

      const rollbackCreatedUser = async () => {
        await supabaseAdmin
          .from("farm_members")
          .delete()
          .eq("farm_id", farm.id)
          .eq("user_id", created.user.id);
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      };

      const profileUpdate = buildNewUserProfileUpdate(input.role ?? "farmer", input.phone, input.location);
      const { data: updatedProfile, error: profileUpdateError } = await callerClient
        .from("profiles")
        .update(profileUpdate)
        .eq("user_id", created.user.id)
        .select("user_id")
        .maybeSingle();

      if (profileUpdateError || !updatedProfile) {
        await rollbackCreatedUser();
        return jsonResponse({ error: "Account setup failed; the new account was not kept." }, 500);
      }

      const { error: membershipError } = await callerClient
        .from("farm_members")
        .insert(buildFarmMembershipPayload(farm.id, created.user.id));

      if (membershipError) {
        await rollbackCreatedUser();
        return jsonResponse({ error: "Farm access could not be set; the new account was not kept." }, 500);
      }

      return jsonResponse({ success: true, user_id: created.user.id, farm_id: farm.id }, 201);
    }

    if (parsed.data.user_id === caller.id) {
      return jsonResponse({ error: "Cannot delete your own account." }, 400);
    }

    const { error: profileDeleteError } = await supabaseAdmin
      .from("profiles")
      .delete()
      .eq("user_id", parsed.data.user_id);
    if (profileDeleteError) {
      return jsonResponse({ error: "Unable to remove the user profile." }, 500);
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(parsed.data.user_id);
    if (deleteError) {
      return jsonResponse({ error: deleteError.message }, 400);
    }

    return jsonResponse({ success: true });
  } catch {
    return jsonResponse({ error: "An internal error occurred." }, 500);
  }
});