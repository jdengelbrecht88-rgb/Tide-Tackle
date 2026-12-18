/**
 * AI fish ID: sends the catch photo to the family's identify-fish function
 * (Supabase Edge Function, which calls Claude with the owner's key and keeps
 * to the spending cap). Needs signal and a signed-in family member.
 */
import { getClient } from './cloud';

export interface FishIdResult {
  is_catch: boolean;
  species: string;
  scientific_name: string;
  confidence: 'high' | 'medium' | 'low';
  key_features: string[];
  alternatives: Array<{ species: string; how_to_tell: string }>;
  advice: string;
}

export interface FishIdUsage {
  usedToday: number;
  dailyLimit: number;
  monthSpentUsd: number;
  monthCapUsd: number;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ''));
    r.onerror = () => reject(new Error('Could not read the photo.'));
    r.readAsDataURL(blob);
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Identify the catch in a photo. `where` and `dateTime` help with regional and seasonal look-alikes. */
export async function identifyFish(photo: Blob, where: string, dateTime: string): Promise<{ result: FishIdResult; usage: FishIdUsage }> {
  if (!navigator.onLine) throw new Error('Fish ID needs signal. Try again when you’re back online.');
  const client = await getClient();
  const month = MONTHS[Number(dateTime.slice(5, 7)) - 1] ?? '';
  const { data, error } = await client.functions.invoke('identify-fish', {
    body: { image: await toBase64(photo), where: where.slice(0, 120), month },
  });
  if (error) {
    // The function explains itself in a JSON body ({ error, code }).
    const ctx = (error as { context?: Response }).context;
    let message = '';
    try {
      message = ctx ? ((await ctx.json()) as { error?: string }).error ?? '' : '';
    } catch {
      /* not JSON */
    }
    throw new Error(message || (/fetch|network/i.test(error.message) ? 'Couldn’t reach fish ID. Check your signal.' : error.message));
  }
  return data as { result: FishIdResult; usage: FishIdUsage };
}
