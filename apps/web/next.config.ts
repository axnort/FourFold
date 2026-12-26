import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@card-room/shared'],
  reactStrictMode: true,
};

export default nextConfig;
