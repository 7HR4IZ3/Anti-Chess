import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@chess/convex', '@chess/engine', '@chess/shared'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
}

export default nextConfig
