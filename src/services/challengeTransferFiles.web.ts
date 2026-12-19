import { t } from '../i18n';
import { MAX_TRANSFER_BYTES, TRANSFER_FOLDER } from '../domain/challengeTransfer';
import type { TransferLocation } from './challengeTransferFiles';

type DirectoryPicker = (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;

export async function saveChallengeFile(name: string, _location: TransferLocation, getText: () => Promise<string>) {
  const picker = (window as Window & { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  if (!picker) throw new Error(t('이 브라우저에서는 폴더를 선택해 저장할 수 없어요. PC의 Chrome이나 Edge, 또는 휴대폰 앱에서 내보내 주세요.'));
  let handle: FileSystemDirectoryHandle;
  try {
    handle = await picker.call(window, { mode: 'readwrite' });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return false;
    throw error;
  }
  const text = await getText();
  const folder = handle.name === TRANSFER_FOLDER ? handle : await handle.getDirectoryHandle(TRANSFER_FOLDER, { create: true });
  const file = await folder.getFileHandle(name, { create: true });
  const destination = await file.createWritable();
  try {
    await destination.write(text);
    await destination.close();
  } catch (error) {
    await destination.abort().catch(() => {});
    throw error;
  }
  return true;
}

export async function openGoogleDrive(_name: string, _text: string) {
  throw new Error(t('Google Drive 앱으로 보내기는 Android 앱에서 사용할 수 있어요.'));
}

export function pickChallengeFile(_location: TransferLocation): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    input.addEventListener('cancel', () => { input.remove(); resolve(undefined); }, { once: true });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) resolve(undefined);
      else if (file.size > MAX_TRANSFER_BYTES) reject(new Error(t('파일이 너무 커요. 최대 8MB까지 가져올 수 있어요.')));
      else file.text().then(resolve, reject);
    }, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}
