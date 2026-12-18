/**
 * The cloud side of sync. `Remote` is the small interface the sync engine
 * needs; `supabaseRemote` implements it. Tests use an in-memory fake.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RecordKind } from './records';

export interface RemoteRow {
  id: string;
  data: Record<string, unknown> | null;
  updated_at: number;
  deleted: boolean;
  synced_at?: string; // set by the server
}

export interface Remote {
  userId: string;
  upsert(kind: RecordKind, rows: RemoteRow[]): Promise<void>;
  /** Rows changed on the server after `since` (oldest first), at most `limit`. */
  pullSince(kind: RecordKind, since: string | null, limit: number): Promise<RemoteRow[]>;
  uploadPhoto(id: string, blob: Blob): Promise<void>;
  downloadPhoto(id: string): Promise<Blob | null>;
}

export function supabaseRemote(client: SupabaseClient, userId: string): Remote {
  const path = (id: string) => `${userId}/${id}.jpg`;
  return {
    userId,
    async upsert(kind, rows) {
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await client
          .from(kind)
          .upsert(rows.slice(i, i + 200).map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,id' });
        if (error) throw new Error(error.message);
      }
    },
    async pullSince(kind, since, limit) {
      let q = client.from(kind).select('id,data,updated_at,deleted,synced_at').order('synced_at').limit(limit);
      if (since) q = q.gt('synced_at', since);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as RemoteRow[];
    },
    async uploadPhoto(id, blob) {
      const { error } = await client.storage.from('photos').upload(path(id), blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
      if (error) throw new Error(error.message);
    },
    async downloadPhoto(id) {
      const { data, error } = await client.storage.from('photos').download(path(id));
      if (error) return null;
      return data;
    },
  };
}
