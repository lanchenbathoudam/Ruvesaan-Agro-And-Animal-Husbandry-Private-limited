/** Human labels and access descriptions for account roles (matches backend User.Role). */
export interface RoleInfo {
  label: string
  access: string
}

const ROLES: Record<string, RoleInfo> = {
  ADMIN: {
    label: 'Farm Administrator',
    access: 'Full control: manage cows, milk records, wholesale supply, payments, contract pricing, users and reports.',
  },
  RECORDER: {
    label: 'Milking Recorder',
    access: 'Can add and edit cows, milk, supply and payment records. Cannot change the contract rate.',
  },
  VIEWER: {
    label: 'Read-Only Viewer',
    access: 'Read-only access to dashboards, records and reports.',
  },
  BUYER: {
    label: 'Buyer',
    access: 'Can see your own supplies, payments and balance in the buyer portal. Other farm records are not available to buyer accounts.',
  },
}

export const getRoleInfo = (role?: string | null): RoleInfo => {
  if (role && ROLES[role]) return ROLES[role]
  return {
    label: role ? `Unknown role (${role})` : 'No role assigned',
    access: 'Your role is not recognised. Ask a Farm Administrator to check your account.',
  }
}
