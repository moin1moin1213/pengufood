import fs from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nm = (pkg: string) => {
  const local = path.resolve(__dirname, 'node_modules', pkg);
  if (fs.existsSync(local)) return local;
  return path.resolve(__dirname, '../node_modules', pkg);
};

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    publicDir: path.resolve(__dirname, '../public'),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '..'),
        react: nm('react'),
        'react-dom': nm('react-dom'),
        'react-is': nm('react-is'),
        'lucide-react': nm('lucide-react'),
        leaflet: nm('leaflet'),
        qrcode: nm('qrcode'),
        recharts: nm('recharts'),
        jspdf: nm('jspdf'),
        'canvas-confetti': nm('canvas-confetti'),
        '@supabase/supabase-js': nm('@supabase/supabase-js'),
      },
      dedupe: ['react', 'react-dom', 'react-is', 'leaflet', 'lucide-react', 'recharts'],
    },
    server: {
      fs: {
        allow: ['..'],
      },
    },
  };
});
