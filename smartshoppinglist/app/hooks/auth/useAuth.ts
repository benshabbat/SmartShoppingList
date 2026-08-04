'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'
import { supabase } from '../../../lib/supabase'
import { useAuthStore } from '../../stores/core/authStore'
import { useUIStore } from '../../stores/ui/uiStore'
import { AuthErrorHandler } from '../../components/forms/LoginForm/utils'
import type { User } from '@supabase/supabase-js'
import type { LoginCredentials, SignUpCredentials } from '../../types'

// Query Keys
export const authKeys = {
  all: ['auth'] as const,
  user: () => [...authKeys.all, 'user'] as const,
  session: () => [...authKeys.all, 'session'] as const,
} as const

/**
 * Hook to get current session
 */
export function useSession() {
  const { setUser, setInitialized } = useAuthStore()

  return useQuery({
    queryKey: authKeys.session(),
    queryFn: async () => {
      const { data: { session }, error } = await supabase.auth.getSession()
      
      if (error) {
        throw new Error(`Session error: ${error.message}`)
      }

      if (session?.user) {
        setUser({
          id: session.user.id,
          email: session.user.email || '',
          isGuest: false,
        })
      } else {
        setUser(null)
      }

      setInitialized(true)
      return session
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: 1,
  })
}

/**
 * Hook to get current user
 */
export function useCurrentUser() {
  const { user, setUser } = useAuthStore()

  return useQuery({
    queryKey: authKeys.user(),
    queryFn: async () => {
      const { data: { user: supabaseUser }, error } = await supabase.auth.getUser()
      
      if (error) {
        throw new Error(`User fetch error: ${error.message}`)
      }

      if (supabaseUser) {
        const userData = {
          id: supabaseUser.id,
          email: supabaseUser.email || '',
          isGuest: false,
        }
        setUser(userData)
        return userData
      }

      setUser(null)
      return null
    },
    enabled: !!user && !user.isGuest,
    staleTime: 5 * 60 * 1000, // 5 minutes
  })
}

/**
 * Shared wrapper for auth mutations - manages the loading flag and
 * translates errors into a toast
 */
function useAuthMutation<TData, TVariables>(options: {
  mutationFn: (variables: TVariables) => Promise<TData>
  onSuccess: (data: TData) => void
}) {
  const { setLoading } = useAuthStore()
  const { addToast } = useUIStore()

  return useMutation({
    mutationFn: (variables: TVariables) => {
      setLoading(true)
      return options.mutationFn(variables)
    },
    onSuccess: (data: TData) => {
      options.onSuccess(data)
      setLoading(false)
    },
    onError: (error: Error) => {
      setLoading(false)
      addToast({
        message: AuthErrorHandler.translateError(error),
        type: 'error',
        duration: 5000,
      })
    },
  })
}

/**
 * Login mutation hook
 */
export function useLogin() {
  const queryClient = useQueryClient()
  const { setUser } = useAuthStore()
  const { addToast } = useUIStore()

  return useAuthMutation({
    mutationFn: async ({ email, password }: LoginCredentials) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        throw new Error(error.message)
      }

      return data
    },
    onSuccess: (data) => {
      if (data.user) {
        setUser({
          id: data.user.id,
          email: data.user.email || '',
          isGuest: false,
        })

        queryClient.invalidateQueries({ queryKey: authKeys.all })

        addToast({
          message: 'התחברת בהצלחה!',
          type: 'success',
          duration: 3000,
        })
      }
    },
  })
}

/**
 * Sign up mutation hook
 */
export function useSignUp() {
  const queryClient = useQueryClient()
  const { addToast } = useUIStore()

  return useAuthMutation({
    mutationFn: async ({ email, password, options }: SignUpCredentials) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options,
      })

      if (error) {
        throw new Error(error.message)
      }

      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.all })

      addToast({
        message: 'החשבון נוצר בהצלחה! בדוק את תיבת המייל שלך לאימות.',
        type: 'success',
        duration: 5000,
      })
    },
  })
}

/**
 * Logout mutation hook
 */
export function useLogout() {
  const queryClient = useQueryClient()
  const { logout } = useAuthStore()
  const { addToast } = useUIStore()

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signOut()
      
      if (error) {
        throw new Error(error.message)
      }
    },
    onSuccess: () => {
      logout()
      queryClient.clear()

      addToast({
        message: 'התנתקת בהצלחה',
        type: 'success',
        duration: 3000,
      })
    },
    onError: (error: Error) => {
      addToast({
        message: AuthErrorHandler.translateError(error),
        type: 'error',
        duration: 5000,
      })
    },
  })
}

/**
 * Guest mode hook
 */
export function useGuestMode() {
  const { switchToGuestMode } = useAuthStore()
  const { addToast } = useUIStore()

  return useMutation({
    mutationFn: async () => {
      return Promise.resolve()
    },
    onSuccess: () => {
      switchToGuestMode()

      addToast({
        message: 'עברת למצב אורח. הנתונים יישמרו במכשיר זה.',
        type: 'info',
        duration: 5000,
      })
    },
    onError: () => {
      addToast({
        message: 'המעבר למצב אורח נכשל',
        type: 'error',
        duration: 3000,
      })
    },
  })
}

/**
 * Legacy useAuth hook for backward compatibility
 */
export function useAuth() {
  const { user, isLoading, logout, switchToGuestMode, setUser } = useAuthStore()
  const { data: session } = useSession()

  // Listen for auth state changes
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email || '',
            isGuest: false,
          })
        } else if (event === 'SIGNED_OUT') {
          logout()
        }
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [setUser, logout])

  const signOut = useCallback(async () => {
    logout()
    if (typeof window !== 'undefined') {
      const keysToRemove = [
        'guest_mode',
        'guest_notification_dismissed',
        'guest_explanation_seen'
      ]
      keysToRemove.forEach(key => localStorage.removeItem(key))
    }

    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Error signing out:', error)
    }
  }, [logout])

  const signInAsGuest = useCallback(() => {
    switchToGuestMode()
    if (typeof window !== 'undefined') {
      localStorage.setItem('guest_mode', 'true')
    }
  }, [switchToGuestMode])

  const switchToAuth = useCallback(() => {
    logout()
    if (typeof window !== 'undefined') {
      localStorage.setItem('guest_mode', 'false')
      localStorage.removeItem('guest_notification_dismissed')
    }
  }, [logout])

  // Memoized so consumers don't re-render (or re-run effects) on every render
  const authUser = useMemo((): User | null => {
    if (!user) return null
    const timestamp = new Date().toISOString()
    return {
      id: user.id,
      email: user.email,
      user_metadata: { full_name: user.isGuest ? 'אורח' : '' },
      app_metadata: {},
      aud: 'authenticated',
      created_at: timestamp,
      updated_at: timestamp
    } as User
  }, [user])

  return useMemo(() => ({
    user: authUser,
    session,
    loading: isLoading,
    isGuest: user?.isGuest || false,
    isAuthenticated: !!user,
    signOut,
    signInAsGuest,
    switchToAuth,
  }), [authUser, session, isLoading, user, signOut, signInAsGuest, switchToAuth])
}
