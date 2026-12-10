import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../');
// Dominios que pueden incrustar el widget en un <iframe> (separados por espacio).
const embedders = process.env.FRAME_ANCESTORS ?? "'self' https://www.softwaredt.com https://softwaredt.com http://localhost:*";

/** @type {import('next').NextConfig} */
export default {
  output: 'standalone',
  outputFileTracingRoot: root,
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    const common = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ];
    return [
      { source: '/embed', headers: [...common, { key: 'Content-Security-Policy', value: `frame-ancestors ${embedders}` }] },
      { source: '/((?!embed).*)', headers: [...common, { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" }] },
    ];
  },
};
