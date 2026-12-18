/**
 * Data for the fish ID admin page (admins only; the database enforces it):
 * the limits, this month's and last month's spending, and who used it.
 */
import { friendly, getClient } from './cloud';

export interface AiSettings {
  enabled: boolean;
  monthlyCapUsd: number;
  dailyLimitPerPerson: number;
}

export interface UsageRow {
  userId: string;
  createdAt: string;
  model: string;
  costUsd: number;
  species: string | null;
}

export interface Member {
  userId: string;
  email: string;
  name: string | null;
  lastSignIn: string | null;
}

export interface PersonUsage {
  member: Member;
  month: number;
  last24h: number;
  costUsd: number;
}

export interface FishAdminData {
  settings: AiSettings;
  members: Member[];
  thisMonth: UsageRow[];
  lastMonthUsd: number;
  lastMonthCount: number;
}

/** The function counts months from the 1st, UTC. */
export function monthStarts(now = new Date()): { thisMonth: string; lastMonth: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return { thisMonth: new Date(Date.UTC(y, m, 1)).toISOString(), lastMonth: new Date(Date.UTC(y, m - 1, 1)).toISOString() };
}

export async function loadFishAdmin(): Promise<FishAdminData> {
  const client = await getClient();
  const { thisMonth, lastMonth } = monthStarts();
  const [s, u, m] = await Promise.all([
    client.from('ai_settings').select('enabled, monthly_cap_usd, daily_limit_per_person').eq('id', 1).single(),
    client.from('ai_usage').select('user_id, created_at, model, cost_usd, species').gte('created_at', lastMonth).order('created_at', { ascending: false }).limit(5000),
    client.rpc('family_members'),
  ]);
  if (s.error) throw new Error(friendly(s.error));
  if (u.error) throw new Error(friendly(u.error));
  if (m.error) throw new Error(friendly(m.error));
  const rows: UsageRow[] = (u.data as Array<{ user_id: string; created_at: string; model: string; cost_usd: number; species: string | null }>).map((r) => ({
    userId: r.user_id, createdAt: r.created_at, model: r.model, costUsd: Number(r.cost_usd), species: r.species,
  }));
  const last = rows.filter((r) => r.createdAt < thisMonth);
  return {
    settings: {
      enabled: s.data.enabled,
      monthlyCapUsd: Number(s.data.monthly_cap_usd),
      dailyLimitPerPerson: Number(s.data.daily_limit_per_person),
    },
    members: (m.data as Array<{ user_id: string; email: string; display_name: string | null; last_sign_in_at: string | null }>).map((x) => ({
      userId: x.user_id, email: x.email, name: x.display_name, lastSignIn: x.last_sign_in_at,
    })),
    thisMonth: rows.filter((r) => r.createdAt >= thisMonth),
    lastMonthUsd: last.reduce((t, r) => t + r.costUsd, 0),
    lastMonthCount: last.length,
  };
}

export function perPerson(d: FishAdminData, now = Date.now()): PersonUsage[] {
  const dayAgo = new Date(now - 86400000).toISOString();
  return d.members
    .map((member) => {
      const mine = d.thisMonth.filter((r) => r.userId === member.userId);
      return {
        member,
        month: mine.length,
        last24h: mine.filter((r) => r.createdAt >= dayAgo).length,
        costUsd: mine.reduce((t, r) => t + r.costUsd, 0),
      };
    })
    .sort((a, b) => b.month - a.month || (a.member.name ?? a.member.email).localeCompare(b.member.name ?? b.member.email));
}

export async function saveAiSettings(next: AiSettings): Promise<void> {
  if (!(next.monthlyCapUsd >= 0 && next.monthlyCapUsd <= 500)) throw new Error('The monthly cap must be between $0 and $500.');
  if (!(Number.isInteger(next.dailyLimitPerPerson) && next.dailyLimitPerPerson >= 0 && next.dailyLimitPerPerson <= 200))
    throw new Error('The daily limit must be a whole number from 0 to 200.');
  const { data, error } = await (await getClient())
    .from('ai_settings')
    .update({ enabled: next.enabled, monthly_cap_usd: next.monthlyCapUsd, daily_limit_per_person: next.dailyLimitPerPerson })
    .eq('id', 1)
    .select('id');
  if (error) throw new Error(friendly(error));
  if (!data?.length) throw new Error('Only admins can change these settings.');
}
