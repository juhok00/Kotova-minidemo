import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: every page here depends on the logged-in user
  // and live booking data, so request-time rendering is simpler and easier to reason about.
  // The month calendar used to live at /tyonjohto/testikalenteri (#009); old links still work.
  async redirects() {
    return [
      {
        source: '/tyonjohto/testikalenteri',
        destination: '/tyonjohto/kalenteri',
        permanent: false,
      },
    ];
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
