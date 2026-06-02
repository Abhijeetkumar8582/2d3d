/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Raise the body size limit so larger blueprint images can be uploaded.
  experimental: {
    serverActions: { bodySizeLimit: '15mb' },
  },
};

export default nextConfig;
