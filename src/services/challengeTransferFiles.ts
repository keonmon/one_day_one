import { t } from '../i18n';
import { Directory, File } from 'expo-file-system';
import { getDocumentAsync } from 'expo-document-picker';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { MAX_TRANSFER_BYTES, TRANSFER_FOLDER, TRANSFER_MIME } from '../domain/challengeTransfer';

export type TransferLocation = 'device' | 'cloud';

function initialUri(location: TransferLocation) {
  return Platform.OS === 'android' && location === 'device'
    ? 'content://com.android.externalstorage.documents/root/primary' : undefined;
}

export async function saveChallengeFile(name: string, location: TransferLocation, getText: () => Promise<string>) {
  let directory: Directory;
  try { directory = await Directory.pickDirectoryAsync(initialUri(location)); }
  catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return false;
    throw error;
  }
  const text = await getText();
  const folder = directory.name === TRANSFER_FOLDER ? directory
    : directory.list().find((entry): entry is Directory => entry instanceof Directory && entry.name === TRANSFER_FOLDER)
      ?? directory.createDirectory(TRANSFER_FOLDER);
  const file = folder.createFile(name, TRANSFER_MIME);
  try { await file.write(text); }
  catch (error) {
    try { file.delete(); } catch { /* The provider may deny deleting a partial file. */ }
    throw error;
  }
  return true;
}

export async function openGoogleDrive(name: string, text: string) {
  const drive = requireOptionalNativeModule<{ openDrive: (name: string, text: string) => Promise<void> }>('OneDayOneDriveExport');
  if (!drive) throw new Error(t('Google Drive 내보내기를 사용하려면 ONE DAY ONE의 최신 Android 빌드를 설치해 주세요.'));
  await drive.openDrive(name, text);
}

export async function pickChallengeFile(location: TransferLocation) {
  if (location === 'cloud') {
    const result = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (result.canceled) return undefined;
    const asset = result.assets[0];
    const file = new File(asset.uri);
    try {
      if ((asset.size ?? file.size) > MAX_TRANSFER_BYTES) throw new Error(t('파일이 너무 커요. 최대 8MB까지 가져올 수 있어요.'));
      return await file.text();
    } finally {
      try { file.delete(); } catch { /* The selected copy is in the app cache. */ }
    }
  }
  const pick = await File.pickFileAsync({ initialUri: initialUri(location) });
  if (pick.canceled) return undefined;
  const file = pick.result;
  if (file.size > MAX_TRANSFER_BYTES) throw new Error(t('파일이 너무 커요. 최대 8MB까지 가져올 수 있어요.'));
  return file.text();
}
