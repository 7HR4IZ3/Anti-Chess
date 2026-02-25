const AUTH_TOKEN_KEY = 'chess-auth-token'

export function readAuthToken() {
  if (typeof window === 'undefined') {
    return null
  }

  return window.localStorage.getItem(AUTH_TOKEN_KEY)
}

export function writeAuthToken(authToken: string) {
  window.localStorage.setItem(AUTH_TOKEN_KEY, authToken)
}

export function clearAuthToken() {
  window.localStorage.removeItem(AUTH_TOKEN_KEY)
}
