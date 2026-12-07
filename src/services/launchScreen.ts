import * as SplashScreen from 'expo-splash-screen';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export function hideLaunchScreen() {
  SplashScreen.hide();
}
