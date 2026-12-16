import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.revanpro.app',
  appName: 'youtube-addfree android',
  webDir: 'dist',
  server: {
    allowNavigation: ['youtube.com', '*.youtube.com', '*.googlevideo.com']
  }
};

export default config;
