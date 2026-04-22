/** @type {import('next').NextConfig} */
const nextConfig = {
  // Raise the allowed request body size for the /api/analyze route so that
  // base64-encoded images (up to ~10 MB) make it through without a 413.
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
