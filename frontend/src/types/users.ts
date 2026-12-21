export type UserRole = 'ADMIN' | 'RECORDER' | 'VIEWER' | 'BUYER'

/** An account as returned by the admin user-management API (/api/auth/users/). */
export interface ManagedUser {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
  is_active: boolean
  is_self_registered: boolean
  email_verified: boolean
  date_joined: string
  last_login?: string | null
}

export interface NewUserInput {
  username: string
  password: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
}

export type UserUpdateInput = Partial<Pick<ManagedUser, 'email' | 'first_name' | 'last_name' | 'role' | 'email_verified'>>

export interface UserFilters {
  search?: string
  role?: UserRole | ''
  is_active?: 'true' | 'false' | ''
}
