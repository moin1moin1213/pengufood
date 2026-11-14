import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pengufood.app',
  appName: 'PenguFood',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
