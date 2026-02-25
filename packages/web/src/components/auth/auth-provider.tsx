'use client'

import { useMutation, useQuery } from 'convex/react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { api } from '@chess/convex'
import {
  clearAuthToken,
  readAuthToken,
  writeAuthToken,
} from '@/lib/auth-session'

type AuthContextValue = {
  authToken: string | null
  user: {
    _id: string
    displayName?: string
  } | null
  isAuthenticated: boolean
  isLoadingSession: boolean
  signIn: (displayName: string) => Promise<void>
  signOut: () => void
  updateDisplayName: (displayName: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authToken, setAuthToken] = useState<string | null>(null)
  const [hasHydrated, setHasHydrated] = useState(false)

  useEffect(() => {
    setAuthToken(readAuthToken())
    setHasHydrated(true)
  }, [])

  const currentUser = useQuery(
    api.auth.getCurrentUser,
    authToken ? { authToken } : 'skip'
  )

  const signInMutation = useMutation(api.auth.signIn)
  const updateDisplayNameMutation = useMutation(api.auth.updateDisplayName)

  useEffect(() => {
    if (!hasHydrated || !authToken || currentUser !== null) {
      return
    }

    setAuthToken(null)
    clearAuthToken()
  }, [hasHydrated, authToken, currentUser])

  const signIn = useCallback(
    async (displayName: string) => {
      const session = await signInMutation({ displayName })
      setAuthToken(session.authToken)
      writeAuthToken(session.authToken)
    },
    [signInMutation]
  )

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!authToken) {
        throw new Error('You are not signed in')
      }

      await updateDisplayNameMutation({ authToken, displayName })
    },
    [authToken, updateDisplayNameMutation]
  )

  const signOut = useCallback(() => {
    setAuthToken(null)
    clearAuthToken()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      authToken,
      user: currentUser
        ? {
            _id: currentUser._id,
            displayName: currentUser.displayName,
          }
        : null,
      isAuthenticated: Boolean(currentUser),
      isLoadingSession:
        hasHydrated && authToken ? currentUser === undefined : !hasHydrated,
      signIn,
      signOut,
      updateDisplayName,
    }),
    [authToken, currentUser, hasHydrated, signIn, signOut, updateDisplayName]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }

  return context
}
