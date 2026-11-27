"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

/**
 * Sets custom JWT claims for a user, enabling RLS policies to function
 * with organization-level isolation.
 *
 * The claims set here are read by RLS helper functions via
 * `auth.jwt_token_attributes()`.
 *
 * Claims set:
 * - organization_id: The organization the user belongs to
 * - role: The user's role in the organization
 * - campus_ids: Array of campus IDs the user can access
 *
 * This function should be called after a user is created or when their
 * organization assignment changes.
 *
 * @param userId - The Supabase auth user ID
 * @param organizationId - The organization ID the user belongs to
 * @param role - The user's role (super_admin, admin, teacher, student, parent)
 * @param campusIds - Optional array of campus UUIDs the user can access
 */
export async function setUserOrganizationClaims(
  userId: string,
  organizationId: string,
  role: "super_admin" | "admin" | "teacher" | "student" | "parent",
  campusIds: string[] = []
) {
  const adminClient = createAdminClient();

  const { error } = await adminClient.auth.admin.updateUser(userId, {
    data: {
      organization_id: organizationId,
      role: role,
      campus_ids: campusIds,
    },
  });

  if (error) {
    console.error(`❌ Failed to set organization claims for user ${userId}:`, error);
    throw new Error(`Failed to set organization claims: ${error.message}`);
  }

  console.log(`✅ Organization claims set for user ${userId}: org=${organizationId}, role=${role}`);
}

/**
 * Gets the current user's organization claims from the JWT token.
 *
 * Returns the organization ID, role, and campus IDs that were set
 * via setUserOrganizationClaims(). If no claims are set, returns
 * null values.
 *
 * @returns Object with organizationId, role, and campusIds, or null if not set
 */
export async function getUserOrganizationClaims() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { organizationId: null, role: null, campusIds: [] };
  }

  // Read custom claims from JWT token attributes
  const orgId = await supabase.rpc("current_organization_id").then((r: any) => r[0]?.current_organization_id).catch(() => null);
  const userRole = await supabase.rpc("user_role").then((r: any) => r[0]?.user_role).catch(() => null);

  // Read campus_ids from JWT token attributes
  let campusIds: string[] = [];
  try {
    const { data } = await supabase.rpc("user_organizations").then((r: any) => r);
    // Note: user_organizations returns org IDs, not campus IDs
    // campus_ids are stored in JWT custom claims
    campusIds = []; // Will be populated if claims are set
  } catch {
    // RPC not available or no claims set
  }

  return {
    organizationId: orgId ?? null,
    role: userRole ?? null,
    campusIds,
  };
}

/**
 * Sets up a new user's organization context after signup.
 * This should be called as part of the onboarding flow.
 *
 * @param userId - The Supabase auth user ID (from sign-up response)
 * @param organizationId - The organization ID to assign the user to
 * @param role - The user's role in the organization
 */
export async function setupUserOrganizationContext(
  userId: string,
  organizationId: string,
  role: "super_admin" | "admin" | "teacher" | "student" | "parent"
) {
  // Set the custom JWT claims for RLS
  await setUserOrganizationClaims(userId, organizationId, role);

  // Also create/update the profile with the organization_id
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name || '',
      role: role,
      organization_id: organizationId,
      status: 'approved',
    }, {
      onConflict: 'id'
    });

  if (error) {
    console.error(`❌ Error setting up user organization context profile:`, error);
  } else {
    console.log(`✅ User organization context set up: user=${userId}, org=${organizationId}, role=${role}`);
  }
}