import { useEffect, useState } from 'react';
import { getPhoto } from '../lib/photos';

/** Object URL for a stored photo, revoked on unmount. */
export function usePhotoUrl(photoId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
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
  }, [photoId]);
  return url;
}
