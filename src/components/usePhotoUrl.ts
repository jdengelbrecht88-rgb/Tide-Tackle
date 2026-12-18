import { useEffect, useState } from 'react';
import { getPhoto } from '../lib/photos';

/** Object URL for a stored photo, revoked on unmount. */
export function usePhotoUrl(photoId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const [arrived, setArrived] = useState(0);
  useEffect(() => {
    const onPhoto = (e: Event) => (e as CustomEvent<string>).detail === photoId && setArrived((n) => n + 1);
    window.addEventListener('tt-photo', onPhoto);
    return () => window.removeEventListener('tt-photo', onPhoto);
  }, [photoId]);
  useEffect(() => {
    if (!photoId) return setUrl(null);
    let objectUrl: string | null = null;
    let cancelled = false;
    getPhoto(photoId)
      .then((blob) => {
        if (blob && !cancelled) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch(() => setUrl(null));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, arrived]);
  return url;
}
