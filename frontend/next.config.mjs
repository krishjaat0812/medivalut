/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000";
    return [{ source: "/api/proxy/:path*", destination: `${base}/:path*` }];
  },
};
export default nextConfig;
