import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@chess/convex', '@chess/engine', '@chess/shared'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.simpleicons.org',
      },
    ],
  },
}

export default nextConfig
