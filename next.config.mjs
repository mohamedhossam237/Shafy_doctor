/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: [
      '@mui/material',
      '@mui/icons-material',
      'framer-motion',
      'recharts',
    ],
  },
  // Reports are written on the appointment page only; old links and bookmarks still work.
  redirects: async () => [
    { source: '/prescription/new', destination: '/visit/new', permanent: false },
    { source: '/patient-reports/new', destination: '/visit/new', permanent: false },
    { source: '/visit/:id((?!new$)[^/]+)', destination: '/appointments/:id?report=1', permanent: false },
  ],
  // transformers.js runs in the browser (local Word-file search in Ask Shafy): keep its Node-only
  // backends out of the client bundle.
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        sharp$: false,
        'onnxruntime-node$': false,
      };
    }
    return config;
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ibb.co' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
    ],
  },
};

export default nextConfig;
