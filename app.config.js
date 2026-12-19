const fs = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const productionAdMobAppId = 'ca-app-pub-1306615891601538~3984928029';
const testAdMobAppId = 'ca-app-pub-3940256099942544~3347511713';
const workManagerKeepRules = [
  '# WorkManager and Room locate these generated classes and constructors reflectively.',
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
  '-keep class * extends androidx.work.InputMerger { <init>(); }',
].join('\n');

module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_BASE_URL;
  const preview = process.env.ANDROID_BUILD_PROFILE === 'preview';
  const versionCode = process.env.ANDROID_VERSION_CODE;
  const androidAdMobAppId = process.env.EXPO_PUBLIC_ADMOB_LIVE_ANDROID === '1'
    ? productionAdMobAppId : testAdMobAppId;

  const nativeConfig = withAndroidManifest({
    ...config,
    ...(preview ? {
      name: 'ONE DAY ONE Preview',
      scheme: 'onedayone-preview',
      locales: Object.fromEntries(Object.keys(config.locales ?? {}).map(locale => {
        const name = locale === 'ko' ? '원데이원 Preview' : 'ONE DAY ONE Preview';
        return [locale, { ios: { CFBundleDisplayName: name }, android: { app_name: name } }];
      })),
    } : {}),
    ...(preview || versionCode ? {
      android: {
        ...config.android,
        ...(preview ? { package: 'com.keonmon.onedayone.preview' } : {}),
        ...(versionCode ? { versionCode: Number(versionCode) } : {}),
      },
    } : {}),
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

  return withDangerousMod(nativeConfig, ['android', async config => {
    const rulesPath = path.join(config.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const rules = await fs.readFile(rulesPath, 'utf8');
    if (!rules.includes(workManagerKeepRules)) await fs.appendFile(rulesPath, `\n${workManagerKeepRules}\n`);
    return config;
  }]);
};
