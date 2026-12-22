import React, { createContext, useContext, useEffect, useState } from 'react'
import { User } from '../types'
import {
  SESSION_EXPIRED_EVENT,
  USER_STORAGE_KEY,
  extractApiError,
} from '../services/api'
import axios from 'axios'
import { authApi } from '../services/dairyApi'
import { EmailNotVerifiedError } from '../services/emailVerificationApi'

interface AuthContextType {
  user: User | null
  isLoading: boolean
  loginWithCredentials: (username: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem(USER_STORAGE_KEY)
    if (!saved) return null
    try {
      return JSON.parse(saved)
    } catch {
      return null
    }
  })
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return Boolean(localStorage.getItem(USER_STORAGE_KEY))
  })

  // Verify the cookie session on startup
  useEffect(() => {
    if (!localStorage.getItem(USER_STORAGE_KEY)) {
      return
    }
    let cancelled = false
    authApi
      .me()
      .then(profile => {
        if (!cancelled) {
          setUser(profile)
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile))
        }
      })
      .catch(() => {
        if (!cancelled) {
          localStorage.removeItem(USER_STORAGE_KEY)
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const loginWithCredentials = async (username: string, password: string): Promise<User> => {
    try {
      const data = await authApi.login(username, password)
      const parts = (data.user.name || data.user.username).split(' ')
      const loggedInUser: User = {
        id: data.user.id,
        username: data.user.username,
        email: data.user.email,
        role: data.user.role,
        is_self_registered: data.user.is_self_registered ?? false,
        first_name: parts[0] || data.user.username,
        last_name: parts.slice(1).join(' '),
      }
      setUser(loggedInUser)
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(loggedInUser))
      return loggedInUser
    } catch (err) {
      const message = extractApiError(err, 'Invalid username or password.')
      if (axios.isAxiosError(err) && (err.response?.data as { code?: string } | undefined)?.code === 'email_not_verified') {
        throw new EmailNotVerifiedError(message)
      }
      throw new Error(message)
    }
  }

  const logout = async () => {
    try {
      await authApi.logout()
    } catch {
      // Proceed clearing local state even if network fails
    } finally {
      localStorage.removeItem(USER_STORAGE_KEY)
      setUser(null)
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, loginWithCredentials, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
