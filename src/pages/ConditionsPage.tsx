import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSpots } from '../lib/records';
import { getForecast } from '../api/openMeteo';
import { scoreAll, topWindows, type HourScore } from '../lib/biteScore';
import { moonPhase } from '../lib/moon';
import { compass, formatDate, formatTime, localToMs, nowMelbourne, todayMelbourne } from '../lib/time';
import type { Forecast, HourConditions } from '../types';
import { BackLink, ScoreBadge } from '../components/ui';
import { SpotIcon } from '../components/Icon';
import { mapsUrl } from '../lib/place';
import { describeOpenWater, ensureExposures, exposureFor, getExposure, useExposureVersion } from '../lib/exposure';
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

  const shelterVersion = useExposureVersion();
  useEffect(() => {
    if (spot) ensureExposures([spot]);
  }, [spot]);
  const exposure = getExposure(spot);
  const scores = useMemo(
    () => (forecast ? scoreAll(forecast.hours, forecast.days, undefined, forecast.tides, { exposure, spotType: spot?.type }) : []),
    [forecast, shelterVersion, spot?.lat, spot?.lon, spot?.type], // eslint-disable-line react-hooks/exhaustive-deps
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
  const isToday = selectedDay === todayMelbourne();

  return (
    <>
      <BackLink href="#/spots">Spots</BackLink>
      <header className="page-head">
        <h1>
          <SpotIcon type={spot.type} /> {spot.name}
        </h1>
        <a className="btn" href={`#/spots/${spot.id}/edit`}>Edit</a>
      </header>
      {spot.notes && <p className="muted">{spot.notes}</p>}

      {error && (
        <p className="error" role="alert">
          Couldn't load the forecast: {error}
        </p>
      )}

      {forecast && (
        <>
          <div className="day-tabs" role="tablist" aria-label="Day">
            {dates.map((d) => (
              <button key={d} role="tab" aria-selected={d === selectedDay} className={d === selectedDay ? 'on' : ''} onClick={() => setDay(d)}>
                {d === todayMelbourne() ? 'Today' : formatDate(d).split(' ').slice(0, 2).join(' ')}
              </button>
            ))}
          </div>

          <SummaryCard
            best={ranked.find((r) => !r.passed)?.w ?? null}
            isToday={selectedDay === todayMelbourne()}
            dayLabel={selectedDay ? formatDate(selectedDay) : ''}
            now={isToday && nowIdx >= 0 ? { h: forecast.hours[nowIdx], score: scores[nowIdx], tide: tideDirection(forecast.hours, nowIdx) } : null}
            openWater={exposure ? describeOpenWater(exposure.dirs) : null}
            shelterNow={exposure && isToday && nowIdx >= 0 && forecast.hours[nowIdx].windDirDeg != null ? exposureFor(exposure.dirs, forecast.hours[nowIdx].windDirDeg!) : null}
          />

          <div className="toolbar">
            <a className="btn primary" href={`#/log/new?spot=${spot.id}`}>+ Log a catch here</a>
            <a className="btn" href={mapsUrl(spot)} target="_blank" rel="noreferrer">🗺️ Open in Maps</a>
          </div>
          <p className="muted small updated-line">
            Updated {new Date(forecast.fetchedAt).toLocaleString('en-AU', { hour: 'numeric', minute: '2-digit', weekday: 'short' })}
            {stale && ' · offline, showing saved forecast'} ·{' '}
            <button className="link-btn" onClick={() => load(true)} disabled={loading}>
              {loading ? 'Loading…' : '↻ Refresh'}
            </button>
          </p>

          {forecast.tideSource && (
            <TideChart
              // include the next midnight so the curve runs the full day
              hours={[...dayIdx, (dayIdx[dayIdx.length - 1] ?? -2) + 1].map((i) => forecast.hours[i]).filter(Boolean)}
              events={tides}
              now={isToday ? now : null}
              source={forecast.tideSource}
            />
          )}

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

          <h2>Hour by hour</h2>
          <p className="muted small">
            Swipe along and tap an hour for details.
            {!forecast.marineAvailable && (spot.type === 'river' ? ' Waves aren\'t shown for river spots.' : ' No wave data for this location.')}
          </p>
          <HourStrip
            key={selectedDay}
            hours={forecast.hours}
            idx={dayIdx}
            scores={scores}
            nowIdx={nowIdx}
            now={now}
            open={openHour}
            onOpen={setOpenHour}
          />

          {ranked.length > 1 && (
            <>
              <h2>All bite windows · {selectedDay && formatDate(selectedDay)}</h2>
              <ol className="list">
                {ranked.map(({ w, passed }, i) => (
                  <li key={w.start} className={`card window${passed ? ' passed' : ''}`}>
                    <div className="window-head">
                      <div>
                        <div className="muted small">{passed ? 'Earlier today' : i === 0 ? '★ Best' : `#${i + 1}`}</div>
                        <div className="big">{windowTime(w)}</div>
                      </div>
                      <ScoreBadge score={w.peak.score} />
                    </div>
                    <p className="small">{w.summary}</p>
                    <details className="why">
                      <summary>Why?</summary>
                      <FactorList score={w.peak} />
                    </details>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </>
  );
}

type BiteWindow = ReturnType<typeof topWindows>[number];

function windowTime(w: BiteWindow) {
  return `${formatTime(w.start)}${w.end !== w.start ? `–${formatTime(endOfHour(w.end))}` : ''}`;
}

function SummaryCard({
  best,
  isToday,
  dayLabel,
  now,
  openWater,
  shelterNow,
}: {
  best: BiteWindow | null;
  isToday: boolean;
  dayLabel: string;
  now: { h: HourConditions; score: HourScore; tide: 'rising' | 'falling' | null } | null;
  openWater: string | null;
  shelterNow: number | null;
}) {
  const from = now ? compass(now.h.windDirDeg) : '';
  return (
    <section className="card spot-summary">
      <div className="summary-cols">
        {now && (
          <div className="summary-now">
            <div className="muted small">Right now</div>
            <ScoreBadge score={now.score.score} large />
          </div>
        )}
        <div className="summary-best">
          <div className="muted small">{isToday ? 'Best still to come today' : `Best on ${dayLabel}`}</div>
          {best ? (
            <>
              <div className="best-row">
                <span className="hero-sm">{windowTime(best)}</span>
                <ScoreBadge score={best.peak.score} />
              </div>
              <div className="small muted">{best.summary}</div>
            </>
          ) : (
            <div className="muted">No good windows left today. Check tomorrow.</div>
          )}
        </div>
      </div>
      {now && (
        <div className="chips summary-chips">
          <span className="chip">💨 {fmt(now.h.windKmh, 0)} km/h {from}</span>
          {shelterNow != null && (
            <span className={`chip shelter-chip ${shelterNow < 0.35 ? 'sheltered' : shelterNow >= 0.75 ? 'exposed' : ''}`}>
              {shelterNow < 0.35 ? `🛡 Sheltered from the ${from}` : shelterNow >= 0.75 ? `🌊 Exposed to the ${from}` : `Partly sheltered from the ${from}`}
            </span>
          )}
          {now.h.waveHeightM != null && <span className="chip">🌊 {now.h.waveHeightM.toFixed(1)} m waves</span>}
          {now.tide && <span className="chip">{now.tide === 'rising' ? '↑ Rising tide' : '↓ Falling tide'}</span>}
          <span className="chip">🌡 {fmt(now.h.temperatureC, 0)}°C</span>
        </div>
      )}
      {openWater && (
        <p className="muted small shelter-note">
          Open water: {openWater}. Wind blowing off the land counts for less in the score.
        </p>
      )}
      {(now || best) && (
        <details className="why">
          <summary>Why?</summary>
          {now && (
            <>
              <h3 className="small">Right now</h3>
              <ConditionsGrid h={now.h} tide={now.tide} />
              <FactorList score={now.score} />
            </>
          )}
          {best && (
            <>
              <h3 className="small">Best window · {windowTime(best)}</h3>
              <FactorList score={best.peak} />
            </>
          )}
        </details>
      )}
    </section>
  );
}

function HourStrip({
  hours,
  idx,
  scores,
  nowIdx,
  now,
  open,
  onOpen,
}: {
  hours: HourConditions[];
  idx: number[];
  scores: HourScore[];
  nowIdx: number;
  now: string;
  open: string | null;
  onOpen: (t: string | null) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Start the strip at the current hour (or 5am on other days).
    const el = strip.current?.querySelector<HTMLElement>('.hcell.now') ?? strip.current?.children[5] as HTMLElement | undefined;
    if (el && strip.current) strip.current.scrollLeft = Math.max(0, el.offsetLeft - 8);
  }, []);
  const openI = idx.find((i) => hours[i].time === open);
  return (
    <>
      <div className="hour-strip" ref={strip}>
        {idx.map((i) => {
          const h = hours[i];
          const s = scores[i];
          const past = h.time < now.slice(0, 13);
          return (
            <button
              key={h.time}
              className={`hcell${past ? ' past' : ''}${i === nowIdx ? ' now' : ''}${open === h.time ? ' on' : ''}`}
              aria-pressed={open === h.time}
              aria-label={`${formatTime(h.time)}, score ${s.score}`}
              onClick={() => onOpen(open === h.time ? null : h.time)}
            >
              <span className="hcell-time">{i === nowIdx ? 'Now' : formatTime(h.time)}</span>
              <span className="hcell-bar" aria-hidden>
                <span className={`fill tone-${toneOf(s.score)}`} style={{ height: `${Math.max(6, s.score)}%` }} />
              </span>
              <span className="hcell-score">{s.score}</span>
              <span className="hcell-wind">
                <WindArrow deg={h.windDirDeg} /> {fmt(h.windKmh, 0)}
              </span>
            </button>
          );
        })}
      </div>
      {openI != null && (
        <div className="card hour-detail">
          <div className="window-head">
            <div className="big">{formatTime(hours[openI].time)}</div>
            <ScoreBadge score={scores[openI].score} />
          </div>
          <ConditionsGrid h={hours[openI]} tide={tideDirection(hours, openI)} />
          <FactorList score={scores[openI]} />
        </div>
      )}
    </>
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
