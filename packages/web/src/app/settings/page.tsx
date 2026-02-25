'use client'

import { useState } from 'react'
import {
  Check,
  ChevronRight,
  Copy,
  Palette,
  Save,
  Settings,
  Shield,
  User,
  Volume2,
} from 'lucide-react'
import Link from 'next/link'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'

const preferences = [
  {
    id: 'coordinates',
    label: 'Show coordinates',
    description: 'Display file and rank labels on the board',
    default: true,
  },
  {
    id: 'animations',
    label: 'Enable animations',
    description: 'Smooth piece movement and transitions',
    default: true,
  },
  {
    id: 'sound',
    label: 'Sound effects',
    description: 'Play sounds for moves and events',
    default: false,
  },
  {
    id: 'auto-queen',
    label: 'Auto-queen promotion',
    description: 'Automatically promote to queen when reaching the back rank',
    default: false,
  },
]

export default function SettingsPage() {
  const { user, updateDisplayName } = useAuth()
  const [settings, setSettings] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(preferences.map((p) => [p.id, p.default]))
  )
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [isSavingName, setIsSavingName] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [showCopied, setShowCopied] = useState(false)

  const copyUserId = () => {
    if (user?._id) {
      navigator.clipboard.writeText(user._id)
      setShowCopied(true)
      setTimeout(() => setShowCopied(false), 2000)
    }
  }

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.04] to-transparent p-6 md:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-transparent" />
        <div className="relative flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-500/15">
            <Settings className="h-7 w-7 text-emerald-400" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-400/80">
              Settings
            </p>
            <h2 className="mt-1 text-xl font-semibold text-zinc-100">
              Customize Your Experience
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Manage your account and preferences
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="border-white/[0.06] bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-zinc-400" />
              Account
            </CardTitle>
            <CardDescription>Your public profile information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Display Name
              </label>
              <input
                className="w-full rounded-lg border border-white/[0.08] bg-black/20 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={40}
                placeholder="Enter your display name"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                User ID
              </label>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2 font-mono text-xs text-zinc-400">
                  {user?._id ?? '-'}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={copyUserId}
                  className="shrink-0"
                >
                  {showCopied ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <Button
              className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              disabled={isSavingName || !displayName.trim()}
              onClick={async () => {
                setSaveMessage('')
                setIsSavingName(true)

                try {
                  await updateDisplayName(displayName)
                  setSaveMessage('Display name updated successfully')
                } catch (error) {
                  setSaveMessage(
                    error instanceof Error
                      ? error.message
                      : 'Failed to save name'
                  )
                } finally {
                  setIsSavingName(false)
                }
              }}
            >
              <Save className="mr-2 h-4 w-4" />
              {isSavingName ? 'Saving...' : 'Save Changes'}
            </Button>

            {saveMessage && (
              <p
                className={`text-xs ${
                  saveMessage.includes('success')
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {saveMessage}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-white/[0.06] bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="h-4 w-4 text-zinc-400" />
              Board Preferences
            </CardTitle>
            <CardDescription>
              Customize how the chess board looks and behaves
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {preferences.map((pref) => (
              <div
                key={pref.id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-4 py-3"
              >
                <div className="flex-1 pr-4">
                  <p className="text-sm font-medium text-zinc-200">
                    {pref.label}
                  </p>
                  <p className="text-xs text-zinc-500">{pref.description}</p>
                </div>
                <Switch
                  checked={settings[pref.id]}
                  onCheckedChange={(checked) =>
                    setSettings((state) => ({
                      ...state,
                      [pref.id]: checked,
                    }))
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/[0.06] bg-white/[0.02]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-zinc-400" />
            Quick Links
          </CardTitle>
          <CardDescription>
            Navigate to other sections of the app
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            <QuickLink
              href="/profile"
              icon={User}
              label="View Profile"
              description="See your stats and activity"
            />
            <QuickLink
              href="/friends"
              icon={User}
              label="Friends"
              description="Manage your network"
            />
            <QuickLink
              href="/arena"
              icon={Settings}
              label="AI Arena"
              description="Configure AI agents"
            />
            <QuickLink
              href="/play"
              icon={Settings}
              label="New Game"
              description="Start a match"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function QuickLink({
  href,
  icon: Icon,
  label,
  description,
}: {
  href: string
  icon: React.ElementType
  label: string
  description: string
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-4 py-3 transition-all hover:border-emerald-500/30 hover:bg-black/30"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04] group-hover:bg-emerald-500/20 transition-colors">
          <Icon className="h-4 w-4 text-zinc-400 group-hover:text-emerald-400" />
        </div>
        <div>
          <p className="text-sm font-medium text-zinc-200">{label}</p>
          <p className="text-xs text-zinc-500">{description}</p>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 text-zinc-600 group-hover:text-emerald-400 transition-colors" />
    </Link>
  )
}
