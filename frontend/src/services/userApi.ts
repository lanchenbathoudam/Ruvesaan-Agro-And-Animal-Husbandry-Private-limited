import { apiClient } from './api'
import type { ManagedUser, NewUserInput, UserFilters, UserUpdateInput } from '../types/users'

interface Paginated<T> {
  results: T[]
}

const unwrap = <T,>(data: Paginated<T> | T[]): T[] => (Array.isArray(data) ? data : data.results)

export const userApi = {
  async list(filters: UserFilters = {}): Promise<ManagedUser[]> {
    const params: Record<string, string | number> = { page_size: 200 }
    if (filters.search?.trim()) params.search = filters.search.trim()
    if (filters.role) params.role = filters.role
    if (filters.is_active) params.is_active = filters.is_active
    const res = await apiClient.get<Paginated<ManagedUser> | ManagedUser[]>('/auth/users/', { params })
    return unwrap(res.data)
  },
  async create(input: NewUserInput): Promise<ManagedUser> {
    return (await apiClient.post<ManagedUser>('/auth/users/', input)).data
  },
  async update(id: number, input: UserUpdateInput): Promise<ManagedUser> {
    return (await apiClient.patch<ManagedUser>(`/auth/users/${id}/`, input)).data
  },
  async deactivate(id: number): Promise<ManagedUser> {
    return (await apiClient.post<ManagedUser>(`/auth/users/${id}/deactivate/`)).data
  },
  async activate(id: number): Promise<ManagedUser> {
    return (await apiClient.post<ManagedUser>(`/auth/users/${id}/activate/`)).data
  },
}
