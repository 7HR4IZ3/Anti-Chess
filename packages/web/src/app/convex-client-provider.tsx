'use client'

import { ConvexReactClient } from 'convex/react'
import { ConvexProvider } from 'convex/react'

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null

export function ConvexClientProvider({
  children,
}: {
  children: React.ReactNode
}) {
  if (!convex) {
    return (
      <div className="m-6 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
        Missing <code>NEXT_PUBLIC_CONVEX_URL</code>. Add it to
        <code> packages/web/.env.local</code> and restart{' '}
        <code>bun run dev:web</code>.
      </div>
    )
  }

  return <ConvexProvider client={convex}>{children}</ConvexProvider>
}
