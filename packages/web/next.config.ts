import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: [
    '@chess/convex',
    '@chess/engine',
    '@chess/server',
    '@chess/shared',
  ],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.simpleicons.org',
      },
    ],
  },
  serverExternalPackages: [
    '@mapbox/node-pre-gyp',
    'mock-aws-s3',
    'aws-sdk',
    'nock',
  ],
}

export default nextConfig
