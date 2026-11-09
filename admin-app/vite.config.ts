import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

const nm = (pkg: string) => path.resolve(import.meta.dirname, 'node_modules', pkg);

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    publicDir: path.resolve(import.meta.dirname, '../public'),
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '..'),
        react: nm('react'),
        'react-dom': nm('react-dom'),
        'react-is': nm('react-is'),
        'lucide-react': nm('lucide-react'),
        leaflet: nm('leaflet'),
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
