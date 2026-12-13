import { useCallback } from 'react';
import { Platform } from 'react-native';

export function useWebInert(hidden: boolean) {
  return useCallback((node: unknown) => {
    if (Platform.OS === 'web' && typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) {
      node.inert = hidden;
    }
  }, [hidden]);
}
