import { useEffect, useMemo, useState } from 'react';
import { useSpots } from '../lib/records';
import { getCachedForecast, getForecast } from '../api/openMeteo';
import { planWeek, windowLabel, type SpotDay, type WeekPlan } from '../lib/week';
import { formatDate, nowMelbourne, todayMelbourne } from '../lib/time';
import type { Forecast, Spot } from '../types';
import { BackLink, ScoreBadge } from '../components/ui';
import { SpotIcon } from '../components/Icon';
import { ensureExposures, useExposureVersion } from '../lib/exposure';

const MAX_SPOTS = 12;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function dayName(date: string): string {
  if (date === todayMelbourne()) return 'Today';
  const tomorrow = new Date(Date.parse(`${todayMelbourne()}T00:00Z`) + 86400000).toISOString().slice(0, 10);
  if (date === tomorrow) return 'Tomorrow';
  return DAY_NAMES[new Date(`${date}T00:00Z`).getUTCDay()];
}

/** Forecasts for your spots (cached for an hour each), and the week's plan. */
export interface WeekData {
  plan: WeekPlan | null;
  loading: boolean;
  failed: string[];
  spots: Spot[];
  forecasts: Map<string, Forecast>;
}

export function useWeekPlan(): WeekData {
  const spots = useSpots().slice(0, MAX_SPOTS);
  const key = spots.map((s) => `${s.id}:${s.lat}:${s.lon}:${s.type}`).join('|');
  // Start from the forecasts saved on the phone, so there's an answer straight away; then refresh.
  const [items, setItems] = useState<Array<{ spot: Spot; forecast: Forecast }>>(() =>
    spots.flatMap((spot) => {
      const forecast = getCachedForecast(spot.id);
      return forecast ? [{ spot, forecast }] : [];
    }),
  );
  const [failed, setFailed] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!spots.length) return;
    // Spots load from the phone a moment after the page opens: show their saved forecasts first.
    const cached = spots.flatMap((spot) => {
      const forecast = getCachedForecast(spot.id);
      return forecast ? [{ spot, forecast }] : [];
    });
    if (cached.length) setItems((cur) => (cur.length >= cached.length ? cur : cached));
    setLoading(true);
    void Promise.all(
      spots.map((spot) =>
        getForecast(spot)
          .then((r) => ({ spot, forecast: r.forecast }))
          .catch(() => ({ spot, forecast: null })),
      ),
    ).then((rs) => {
      if (cancelled) return;
      const fresh = rs.filter((r): r is { spot: Spot; forecast: Forecast } => r.forecast != null);
      if (fresh.length) setItems(fresh);
      setFailed(rs.filter((r) => !r.forecast).map((r) => r.spot.name));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Work out wind shelter for any new spots in the background; re-plan when it arrives.
  const shelterVersion = useExposureVersion();
  useEffect(() => {
    if (spots.length) ensureExposures(spots);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const plan = useMemo(() => (items.length ? planWeek(items, nowMelbourne()) : null), [items, shelterVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const forecasts = useMemo(() => new Map(items.map((i) => [i.spot.id, i.forecast])), [items]);
  return { plan, loading, failed, spots, forecasts };
}

export function headline(b: SpotDay): string {
  return `${dayName(b.date)} ${windowLabel(b.window!)} at ${b.spot.name} looks best`;
}

export default function WeekPage() {
  const { plan, loading, failed, spots } = useWeekPlan();

  return (
    <>
      <BackLink href="#/spots">Spots</BackLink>
      <h1>Best times this week</h1>
      <p className="muted small">
        The bite score run over the 7-day forecast for {spots.length > 1 ? `your ${spots.length} spots` : 'your spot'}. Days with
        dangerous wind or swell are flagged and never picked as the best.
      </p>

      {spots.length === 0 && (
        <p className="muted">
          Add a spot first: <a href="#/spots/new">+ Add spot</a>
        </p>
      )}
      {loading && !plan && <p className="muted">Checking the forecast…</p>}
      {failed.length > 0 && <p className="error small">Couldn’t get the forecast for {failed.join(', ')}.</p>}

      {plan?.top && (
        <section className="card week-top">
          <div className="muted small">Best bet</div>
          <div className="week-headline">{headline(plan.top)}</div>
          <div className="muted small">{plan.top.window!.summary}</div>
          <a className="btn primary" href={`#/spots/${plan.top.spot.id}`}>See the forecast</a>
        </section>
      )}
      {plan && !plan.top && (
        <section className="card">
          <h2>No good window this week</h2>
          <p className="small">Every day looks rough at your spots. Check back as the forecast changes.</p>
        </section>
      )}

      {plan && (
        <ul className="list">
          {plan.days.map((d) => (
            <li key={d.date} className="card week-day">
              <h2>
                {dayName(d.date)} <span className="muted small">{formatDate(d.date)}</span>
              </h2>
              <ul className="week-spots">
                {d.spots.map((s) => {
                  const unsafe = s.warnings.some((w) => w.level === 'unsafe');
                  return (
                    <li key={s.spot.id} className={unsafe ? 'unsafe' : ''}>
                      <a href={`#/spots/${s.spot.id}`}>
                        <span className="week-spot">
                          <SpotIcon type={s.spot.type} size="sm" /> {s.spot.name}
                          {s === d.best && !unsafe && <span className="shared-pill best-pill">Best</span>}
                        </span>
                        <span className="week-when">
                          {s.window ? (
                            <>
                              {windowLabel(s.window)} <ScoreBadge score={s.window.avg} />
                            </>
                          ) : (
                            <span className="muted small">No safe window</span>
                          )}
                        </span>
                      </a>
                      {s.warnings.map((w) => (
                        <div key={w.text} className={`warn warn-${w.level} small`}>
                          {w.level === 'unsafe' ? '⛔' : '⚠️'} {w.text}
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small footer-link">
        Forecasts are estimates. Always check the official BOM warnings before heading out, and never fish rocks in big swell.
      </p>
    </>
  );
}

/** Small card for the top of the Spots list. */
export function WeekCard({ week }: { week: WeekData }) {
  const { plan, loading, spots } = week;
  if (!spots.length) return null;
  const unsafeDays = plan?.days.filter((d) => d.spots.every((s) => s.warnings.some((w) => w.level === 'unsafe'))).length ?? 0;
  return (
    <a className="card week-card card-link" href="#/week">
      <div className="muted small">📅 Best times this week</div>
      <div className="week-headline">
        {plan?.top ? headline(plan.top) : loading || !plan ? 'Checking the forecast…' : 'No good window this week'}
      </div>
      {unsafeDays > 0 && <div className="warn warn-unsafe small">⛔ {unsafeDays} day{unsafeDays === 1 ? '' : 's'} with dangerous conditions</div>}
      <div className="card-cta">See the whole week →</div>
    </a>
  );
}
