/**
 * Hesabyar platform contracts.
 * These types describe the target boundaries; runtime validation remains mandatory.
 */
export type IndustryKey =
  | "general" | "restaurant" | "retail" | "manufacturing" | "services"
  | "clinic" | "education" | "apparel" | "watch" | "mobile"
  | "supermarket" | "autoparts";

export type SubscriptionState =
  | "trialing" | "active" | "past_due" | "grace" | "cancelled" | "expired";

export interface TenantContext {
  tenantId: string;
  industry: IndustryKey;
  membershipId: string;
  role: string;
  subscription: {
    state: SubscriptionState;
    planId: string;
    currentPeriodEndsAt: string;
  };
}

export interface IndustryPanelDefinition {
  key: IndustryKey;
  label: string;
  routeBase: string;
  capabilities: readonly string[];
  navigation: readonly {
    id: string;
    label: string;
    href: string;
    requiredCapability?: string;
  }[];
}

/** Every persisted business record must carry a tenant boundary. */
export interface TenantRecord {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}
