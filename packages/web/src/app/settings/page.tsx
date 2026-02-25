'use client'

import { useState } from 'react'

import { useAuth } from '@/components/auth/auth-provider'

const preferences = [
  { id: 'coordinates', label: 'Show coordinates', default: true },
  { id: 'animations', label: 'Enable animations', default: true },
  { id: 'sound', label: 'Sound effects', default: false },
  { id: 'auto-queen', label: 'Auto-queen promotion', default: false },
]

export default function SettingsPage() {
  const { user, updateDisplayName } = useAuth()
  const [settings, setSettings] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(preferences.map((p) => [p.id, p.default]))
  )
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [isSavingName, setIsSavingName] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-sm font-medium text-zinc-400">
          Board Preferences
        </h2>
        <div className="space-y-3">
          {preferences.map((pref) => (
            <label
              key={pref.id}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 transition-colors hover:bg-white/[0.04]"
            >
              <span className="text-sm text-zinc-200">{pref.label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings[pref.id]}
                onClick={() =>
                  setSettings((state) => ({
                    ...state,
                    [pref.id]: !state[pref.id],
                  }))
                }
                className={[
                  'relative h-5 w-9 rounded-full transition-colors',
                  settings[pref.id] ? 'bg-emerald-500' : 'bg-zinc-700',
                ].join(' ')}
              >
                <span
                  className={[
                    'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform',
                    settings[pref.id] ? 'translate-x-4' : 'translate-x-0',
                  ].join(' ')}
                />
              </button>
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-sm font-medium text-zinc-400">Account</h2>
        <div className="space-y-3">
          <label className="block text-xs font-medium uppercase tracking-wide text-zinc-500">
            Display name
            <input
              className="mt-2 w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={40}
            />
          </label>

          <button
            type="button"
            disabled={isSavingName || !displayName.trim()}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={async () => {
              setSaveMessage('')
              setIsSavingName(true)

              try {
                await updateDisplayName(displayName)
                setSaveMessage('Display name updated')
              } catch (error) {
                setSaveMessage(
                  error instanceof Error ? error.message : 'Failed to save name'
                )
              } finally {
                setIsSavingName(false)
              }
            }}
          >
            {isSavingName ? 'Saving...' : 'Save profile'}
          </button>

          {saveMessage ? (
            <p className="text-xs text-zinc-400">{saveMessage}</p>
          ) : null}

          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
            <p className="text-sm text-zinc-200">Session user id</p>
            <p className="mt-1 text-xs text-zinc-500">{user?._id ?? '-'}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
