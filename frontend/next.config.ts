import path from 'node:path';
import type { NextConfig } from 'next';

const backend = process.env.TACTISIM_API ?? 'http://127.0.0.1:8000';
const config: NextConfig = {
  turbopack: { root: path.resolve(import.meta.dirname) },
  rewrites: async () => [{ source: '/api/:path*', destination: `${backend}/api/:path*` }],
};
export default config;
