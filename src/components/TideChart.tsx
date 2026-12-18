import { useMemo, useRef, useState } from 'react';
import type { HourConditions, TideEvent } from '../types';
import { formatTime, localToMs } from '../lib/time';

/**
 * One day's tide curve: a single 2px line (series slot 1), dots on the highs
 * and lows with time labels, a "now" marker on today, and a tap/drag readout.
 * A table view lists the same hourly heights.
 */
export default function TideChart({
  hours,
  events,
  now,
  source,
}: {
  hours: HourConditions[];
  events: TideEvent[];
  now: string | null; // local time if `hours` is today, else null
  source: string;
}) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const pts = hours.filter((h) => h.tideHeightM != null) as (HourConditions & { tideHeightM: number })[];
  const W = 340;
  const H = 170;
  const pad = { l: 34, r: 10, t: 26, b: 22 };
  const dayStart = pts.length ? localToMs(pts[0].time.slice(0, 10) + 'T00:00') : 0;
  const x = (t: string) => pad.l + ((localToMs(t) - dayStart) / 86_400_000) * (W - pad.l - pad.r);

  const { lo, hi } = useMemo(() => {
    const vals = [...pts.map((p) => p.tideHeightM), ...events.map((e) => e.heightM)];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.2, max - min);
    // Extra room below so the low-tide time labels clear the hour axis.
    return { lo: min - span * 0.38, hi: max + span * 0.12 };
  }, [pts, events]);
  const y = (m: number) => pad.t + (1 - (m - lo) / (hi - lo)) * (H - pad.t - pad.b);

  if (pts.length < 2) return null;

  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(1)},${y(p.tideHeightM).toFixed(1)}`).join(' ');
  const zeroY = lo < 0 && hi > 0 ? y(0) : null;
  const ticks = [0, 6, 12, 18, 24];
  const tickLabel = (h: number) => (h === 0 || h === 24 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`);
  const nowX = now ? x(now) : null;

  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const sx = ((clientX - r.left) / r.width) * W;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(x(p.time) - sx) < Math.abs(x(pts[best].time) - sx)) best = i;
    });
    setHover(best);
  };
  const hp = hover != null ? pts[hover] : null;
  const next = now ? events.find((e) => e.time > now) : null;

  return (
    <section className="card chart-card tide-card">
      <div className="chart-head">
        <h2>Tide</h2>
        <button className="btn small-btn" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Chart' : 'Table'}
        </button>
      </div>
      <div className="col-tooltip" aria-live="polite">
        {hp
          ? `${formatTime(hp.time)} · ${hp.tideHeightM.toFixed(2)} m`
          : next
            ? `Next ${next.type} ${formatTime(next.time)} · ${next.heightM.toFixed(2)} m`
            : events.map((e) => `${e.type === 'high' ? 'High' : 'Low'} ${formatTime(e.time)}`).join(' · ')}
      </div>

      {table ? (
        <table className="data-table">
          <tbody>
            {events.map((e) => (
              <tr key={e.time} className="tide-event-row">
                <th scope="row">{e.type === 'high' ? '▲ High' : '▼ Low'} {formatTime(e.time)}</th>
                <td>{e.heightM.toFixed(2)} m</td>
              </tr>
            ))}
            {pts.filter((p) => p.time.startsWith(pts[0].time.slice(0, 10))).map((p) => (
              <tr key={p.time}>
                <th scope="row">{formatTime(p.time)}</th>
                <td>{p.tideHeightM.toFixed(2)} m</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg
          ref={svgRef}
          className="tide-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Tide height through the day. ${events.map((e) => `${e.type} ${formatTime(e.time)} ${e.heightM.toFixed(2)} metres`).join(', ')}`}
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={() => setHover(null)}
        >
          {/* recessive axes */}
          {zeroY != null && <line x1={pad.l} x2={W - pad.r} y1={zeroY} y2={zeroY} className="tide-grid" />}
          {zeroY != null && (
            <text x={pad.l - 6} y={zeroY + 4} className="tide-axis" textAnchor="end">0 m</text>
          )}
          <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="tide-grid" />
          {ticks.map((h) => {
            const tx = pad.l + (h / 24) * (W - pad.l - pad.r);
            return (
              <text key={h} x={tx} y={H - 6} className="tide-axis" textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}>
                {tickLabel(h)}
              </text>
            );
          })}

          {nowX != null && (
            <g>
              <line x1={nowX} x2={nowX} y1={pad.t - 6} y2={H - pad.b} className="tide-now" />
              <text x={nowX} y={pad.t - 10} className="tide-axis" textAnchor="middle">now</text>
            </g>
          )}

          <path d={path} className="tide-line" />

          {events.map((e) => {
            const ex = x(e.time);
            const ey = y(e.heightM);
            const above = e.type === 'high';
            const anchor = ex < pad.l + 24 ? 'start' : ex > W - pad.r - 24 ? 'end' : 'middle';
            return (
              <g key={e.time}>
                <circle cx={ex} cy={ey} r={5} className="tide-dot" />
                <text x={ex} y={above ? ey - 10 : ey + 18} className="tide-label" textAnchor={anchor}>
                  {formatTime(e.time)}
                </text>
              </g>
            );
          })}

          {hp && (
            <g>
              <line x1={x(hp.time)} x2={x(hp.time)} y1={pad.t} y2={H - pad.b} className="tide-cross" />
              <circle cx={x(hp.time)} cy={y(hp.tideHeightM)} r={5} className="tide-dot" />
            </g>
          )}
        </svg>
      )}
      <p className="muted small">
        {source.startsWith('Open-Meteo')
          ? 'Free estimate from Open-Meteo’s sea-level model (about 8 km grid, height above mean sea level, not chart datum). Times can be out by 30 minutes or more close to shore. Not for navigation.'
          : `Tide times from ${source}.`}
      </p>
    </section>
  );
}
