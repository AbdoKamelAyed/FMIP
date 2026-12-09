export interface FmipCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime: boolean;
  server: {
    url?: string;
    androidScheme: 'https' | 'http';
    cleartext: boolean;
  };
  android: {
    allowMixedContent: boolean;
    backgroundColor: string;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  plugins?: {
    StatusBar?: {
      overlaysWebView?: boolean;
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
    };
    SplashScreen?: {
      launchShowDuration?: number;
      backgroundColor?: string;
      showSpinner?: boolean;
      spinnerColor?: string;
      splashFullScreen?: boolean;
      splashImmersive?: boolean;
    };
  };
}

const config: FmipCapacitorConfig = {
  appId: 'com.fmip.terminal',
  appName: 'FMIP Terminal',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    // Online connection: loads live FMIP application & WebSocket feeds directly in APK
    url: 'https://ais-pre-itmipvn76d4fgbdolivpnb-235791405454.europe-west2.run.app',
    androidScheme: 'https',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0B1120',
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    // Full screen immersive mode without black status bar letterboxing
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#0B1120',
    },
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0B1120',
      showSpinner: true,
      spinnerColor: '#38BDF8',
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
