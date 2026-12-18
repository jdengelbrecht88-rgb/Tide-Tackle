import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSpots } from '../lib/records';
import { getForecast } from '../api/openMeteo';
import { scoreAll, topWindows, type HourScore } from '../lib/biteScore';
import { moonPhase } from '../lib/moon';
import { compass, formatDate, formatTime, localToMs, nowMelbourne, todayMelbourne } from '../lib/time';
import type { Forecast, HourConditions } from '../types';
import { BackLink, ScoreBadge, SPOT_ICON } from '../components/ui';
import TideChart from '../components/TideChart';
import { tideDirection } from '../lib/tides';

export default function ConditionsPage({ spotId }: { spotId: string }) {
  const spots = useSpots();
  const spot = spots.find((s) => s.id === spotId);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [day, setDay] = useState<string>(todayMelbourne());
  const [openHour, setOpenHour] = useState<string | null>(null);

  const load = useCallback(
    async (force = false) => {
      if (!spot) return;
      setLoading(true);
      setError('');
      try {
        const r = await getForecast(spot, force);
        setForecast(r.forecast);
        setStale(r.stale);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [spot],
  );

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotId]);

  const scores = useMemo(
    () => (forecast ? scoreAll(forecast.hours, forecast.days, undefined, forecast.tides) : []),
    [forecast],
  );
  const dates = forecast?.days.map((d) => d.date) ?? [];
  const selectedDay = dates.includes(day) ? day : dates[0];
  const now = nowMelbourne();

  const dayIdx = useMemo(() => {
    const out: number[] = [];
    forecast?.hours.forEach((h, i) => h.time.startsWith(selectedDay ?? '') && out.push(i));
    return out;
  }, [forecast, selectedDay]);
  const dayScores = dayIdx.map((i) => scores[i]);
  const windows = useMemo(() => topWindows(dayScores), [dayScores.map((s) => s.score).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // Best first; windows that have already finished today go to the end.
  const nowHour = nowMelbourne().slice(0, 13);
  const ranked = windows
    .map((w) => ({ w, passed: w.end.slice(0, 13) < nowHour }))
    .sort((a, b) => Number(a.passed) - Number(b.passed) || b.w.peak.score - a.w.peak.score || b.w.avg - a.w.avg);

  if (!spot) {
    return (
      <>
        <BackLink href="#/spots">Spots</BackLink>
        <p>Spot not found.</p>
      </>
    );
  }

  const astro = forecast?.days.find((d) => d.date === selectedDay);
  const moon = selectedDay ? moonPhase(new Date(localToMs(`${selectedDay}T12:00`) - 10 * 3600_000)) : null;
  const tides = forecast?.tides.filter((t) => t.time.startsWith(selectedDay ?? '')) ?? [];
  const nowIdx = forecast?.hours.findIndex((h) => h.time === now.slice(0, 13) + ':00') ?? -1;

  return (
    <>
      <BackLink href="#/spots">Spots</BackLink>
      <header className="page-head">
        <h1>
          <span aria-hidden>{SPOT_ICON[spot.type]}</span> {spot.name}
        </h1>
        <a className="btn" href={`#/spots/${spot.id}/edit`}>Edit</a>
      </header>
      {spot.notes && <p className="muted">{spot.notes}</p>}

      <div className="toolbar">
        <button className="btn" onClick={() => load(true)} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
        <a className="btn primary" href={`#/log/new?spot=${spot.id}`}>+ Log a catch here</a>
      </div>
      {forecast && (
        <p className="muted small">
          Updated {new Date(forecast.fetchedAt).toLocaleString('en-AU', { hour: 'numeric', minute: '2-digit', weekday: 'short' })}
          {stale && ' · offline, showing saved forecast'}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          Couldn't load the forecast: {error}
        </p>
      )}

      {forecast && nowIdx >= 0 && <NowCard hours={forecast.hours} index={nowIdx} score={scores[nowIdx]} />}

      {forecast && (
        <>
          <div className="day-tabs" role="tablist" aria-label="Day">
            {dates.map((d) => (
              <button key={d} role="tab" aria-selected={d === selectedDay} className={d === selectedDay ? 'on' : ''} onClick={() => setDay(d)}>
                {d === todayMelbourne() ? 'Today' : formatDate(d).split(' ').slice(0, 2).join(' ')}
              </button>
            ))}
          </div>

          <section className="card astro">
            <div>
              <div className="muted small">Sunrise</div>
              <div className="big">{astro ? formatTime(astro.sunrise) : '–'}</div>
            </div>
            <div>
              <div className="muted small">Sunset</div>
              <div className="big">{astro ? formatTime(astro.sunset) : '–'}</div>
            </div>
            <div>
              <div className="muted small">Moon</div>
              <div className="big" title={moon?.name}>
                <span aria-hidden>{moon?.emoji}</span> {moon ? Math.round(moon.illumination * 100) : 0}%
              </div>
              <div className="muted small">{moon?.name}</div>
            </div>
            <div className="astro-tides">
              <div className="muted small">Tides</div>
              {forecast.tideSource ? (
                tides.length ? (
                  <div className="small">
                    {tides.map((t) => (
                      <div key={t.time}>
                        {t.type === 'high' ? '▲ High' : '▼ Low'} {formatTime(t.time)} · {t.heightM.toFixed(2)} m
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="small muted">No tide data</div>
                )
              ) : (
                <div className="small muted">
                  {spot.type === 'river' ? 'Not shown for river spots.' : 'No tide data for this location.'}
                </div>
              )}
            </div>
          </section>

          {forecast.tideSource && (
            <TideChart
              // include the next midnight so the curve runs the full day
              hours={[...dayIdx, (dayIdx[dayIdx.length - 1] ?? -2) + 1].map((i) => forecast.hours[i]).filter(Boolean)}
              events={tides}
              now={selectedDay === todayMelbourne() ? now : null}
              source={forecast.tideSource}
            />
          )}

          <h2>Best bite windows · {selectedDay && formatDate(selectedDay)}</h2>
          <ol className="list">
            {ranked.map(({ w, passed }, i) => (
              <li key={w.start} className={`card window${passed ? ' passed' : ''}`}>
                <div className="window-head">
                  <div>
                    <div className="muted small">{passed ? 'Earlier today' : i === 0 ? '★ Best' : `#${i + 1}`}</div>
                    <div className="big">
                      {formatTime(w.start)}
                      {w.end !== w.start && `–${formatTime(endOfHour(w.end))}`}
                    </div>
                  </div>
                  <ScoreBadge score={w.peak.score} large />
                </div>
                <p>{w.summary}</p>
                <FactorList score={w.peak} />
              </li>
            ))}
          </ol>

          <h2>Hour by hour</h2>
          <p className="muted small">
            Tap an hour to see why it scored that way.
            {!forecast.marineAvailable && (spot.type === 'river' ? ' Waves aren\'t shown for river spots.' : ' No wave data for this location.')}
          </p>
          <div className="hours">
            {dayIdx.map((i) => {
              const h = forecast.hours[i];
              const s = scores[i];
              const open = openHour === h.time;
              const past = h.time < now.slice(0, 13);
              return (
                <div key={h.time} className={`hour${past ? ' past' : ''}${i === nowIdx ? ' now' : ''}`}>
                  <button className="hour-row" aria-expanded={open} onClick={() => setOpenHour(open ? null : h.time)}>
                    <span className="hour-time">{formatTime(h.time)}</span>
                    <span className="hour-bar" aria-hidden>
                      <span className={`fill tone-${toneOf(s.score)}`} style={{ width: `${s.score}%` }} />
                    </span>
                    <span className="hour-score">{s.score}</span>
                    <span className="hour-wx">
                      <WindArrow deg={h.windDirDeg} /> {fmt(h.windKmh, 0)}
                      <small> km/h</small>
                    </span>
                  </button>
                  {open && (
                    <div className="hour-detail">
                      <ConditionsGrid h={h} tide={tideDirection(forecast.hours, i)} />
                      <FactorList score={s} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function NowCard({ hours, index, score }: { hours: HourConditions[]; index: number; score: HourScore }) {
  const hour = hours[index];
  return (
    <section className="card now-card">
      <div className="window-head">
        <div>
          <div className="muted small">Right now</div>
          <div className="big">{formatTime(hour.time)}</div>
        </div>
        <ScoreBadge score={score.score} large />
      </div>
      <ConditionsGrid h={hour} tide={tideDirection(hours, index)} />
    </section>
  );
}

export function ConditionsGrid({ h, tide }: { h: HourConditions; tide?: 'rising' | 'falling' | null }) {
  return (
    <dl className="cond-grid">
      <div>
        <dt>Wind</dt>
        <dd>
          {fmt(h.windKmh, 0)} km/h {compass(h.windDirDeg)}
          {h.windGustKmh != null && <small> (gust {Math.round(h.windGustKmh)})</small>}
        </dd>
      </div>
      <div>
        <dt>Rain</dt>
        <dd>{fmt(h.precipMm, 1)} mm</dd>
      </div>
      <div>
        <dt>Temp</dt>
        <dd>{fmt(h.temperatureC, 0)}°C</dd>
      </div>
      <div>
        <dt>Pressure</dt>
        <dd>{fmt(h.pressureHpa, 0)} hPa</dd>
      </div>
      <div>
        <dt>Waves</dt>
        <dd>{h.waveHeightM != null ? `${h.waveHeightM.toFixed(1)} m` : '–'}</dd>
      </div>
      <div>
        <dt>Period</dt>
        <dd>{h.wavePeriodS != null ? `${Math.round(h.wavePeriodS)} s` : '–'}</dd>
      </div>
      {h.tideHeightM != null && (
        <div>
          <dt>Tide</dt>
          <dd>
            {h.tideHeightM.toFixed(2)} m
            {tide && <small> {tide === 'rising' ? '↑ rising' : '↓ falling'}</small>}
          </dd>
        </div>
      )}
    </dl>
  );
}

function FactorList({ score }: { score: HourScore }) {
  return (
    <ul className="factors">
      {score.factors.map((f) => (
        <li key={f.key}>
          <span className={`pts tone-${f.value >= 0.8 ? 'great' : f.value >= 0.4 ? 'fair' : 'poor'}`}>
            {Math.round(f.points)}/{f.maxPoints}
          </span>
          <span>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}

function WindArrow({ deg }: { deg: number | null }) {
  if (deg == null) return null;
  // Meteorological direction is where wind comes FROM; arrow points where it's going.
  return (
    <span className="wind-arrow" style={{ transform: `rotate(${deg + 180}deg)` }} aria-label={`from ${compass(deg)}`}>
      ↑
    </span>
  );
}

const fmt = (n: number | null, dp: number) => (n == null ? '–' : n.toFixed(dp));
const toneOf = (s: number) => (s >= 80 ? 'great' : s >= 60 ? 'good' : s >= 40 ? 'fair' : 'poor');
function endOfHour(t: string) {
  const h = Number(t.slice(11, 13)) + 1;
  return `${t.slice(0, 11)}${String(h % 24).padStart(2, '0')}:00`;
}
