import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@livredning/core'],
  images: { remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }] },
};

export default nextConfig;
