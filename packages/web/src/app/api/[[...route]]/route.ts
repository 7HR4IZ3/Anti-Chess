import { handle } from 'hono/vercel'
import { app as serverApp } from '@chess/server'

const wrappedApp = handle(serverApp)

export const GET = wrappedApp
export const POST = wrappedApp
export const PUT = wrappedApp
export const DELETE = wrappedApp
export const PATCH = wrappedApp
