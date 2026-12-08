export interface FmipCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime: boolean;
  server: {
    androidScheme: 'https' | 'http';
    cleartext: boolean;
  };
  android: {
    allowMixedContent: boolean;
    backgroundColor: string;
  };
}

const config: FmipCapacitorConfig = {
  appId: 'com.fmip.terminal',
  appName: 'FMIP Terminal',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B1120',
  },
};

export default config;
