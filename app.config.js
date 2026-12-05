const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const androidAdMobAppId = 'ca-app-pub-1306615891601538~3984928029';

module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_BASE_URL;

  return withAndroidManifest({
    ...config,
    ...(baseUrl
      ? {
          experiments: {
            ...config.experiments,
            baseUrl,
          },
        }
      : {}),
  }, config => {
    const { modResults } = config;
    const { Manifest } = AndroidConfig;
    Manifest.ensureToolsAvailable(modResults);
    const application = Manifest.getMainApplicationOrThrow(modResults);
    for (const [name, value] of [
      ['com.google.android.gms.ads.APPLICATION_ID', androidAdMobAppId],
      ['com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT', 'true'],
    ]) {
      Manifest.addMetaDataItemToMainApplication(application, name, value);
      const item = application['meta-data'].find(item => item.$['android:name'] === name);
      item.$['tools:replace'] = 'android:value';
    }
    return config;
  });
};
