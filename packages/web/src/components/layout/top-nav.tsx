'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const links = [
  { href: '/', label: 'Lobby' },
  { href: '/play', label: 'Play' },
  { href: '/arena', label: 'Arena' },
  { href: '/tournaments', label: 'Tournaments' },
  { href: '/settings', label: 'Settings' },
]

export function TopNav() {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center justify-between px-4 md:px-8">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-slate-900"
        >
          AntiChess
        </Link>

        <nav className="flex items-center gap-1 md:gap-2">
          {links.map((link) => {
            const active =
              pathname === link.href ||
              (link.href !== '/' && pathname.startsWith(link.href))

            return (
              <Link
                key={link.href}
                href={link.href}
                className={[
                  'rounded-lg px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-cyan-100 text-cyan-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                ].join(' ')}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
