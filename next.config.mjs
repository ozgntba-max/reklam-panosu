/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  devIndicators: { position: "top-right" },
};

export default nextConfig;
