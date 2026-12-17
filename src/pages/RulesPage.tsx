import { LICENCES } from '../config/licences';

const VFA_GUIDE = 'https://vfa.vic.gov.au/recreational-fishing/recreational-fishing-guide';
const VFA_HOME = 'https://vfa.vic.gov.au/recreational-fishing';

export default function RulesPage() {
  return (
    <>
      <h1>Rules &amp; regs</h1>
      <a className="card rules-hero" href={VFA_GUIDE} target="_blank" rel="noopener noreferrer">
        <span className="big">📘 VFA Recreational Fishing Guide</span>
        <span className="muted small">Victorian Fisheries Authority — official size limits, bag limits, closed seasons and gear rules. Opens in a new tab.</span>
      </a>

      <section className="card">
        <h2>Fishing licences by state</h2>
        <p className="muted small">Fishing interstate? Here's roughly what each state needs. Rules change, so confirm on the official site before you go.</p>
        <ul className="licences">
          {LICENCES.map((l) => (
            <li key={l.code}>
              <span className={`lic-code lic-${l.level}`} title={l.state}>{l.code}</span>
              <span className="lic-text">
                <strong>{l.summary}</strong>
                <span className="muted small">{l.detail}</span>
                <span className="lic-links small">
                  <a href={l.site} target="_blank" rel="noopener noreferrer">{l.siteName} ↗</a>
                  {l.extra && (
                    <a href={l.extra.site} target="_blank" rel="noopener noreferrer">{l.extra.siteName} ↗</a>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Before every trip</h2>
        <ul className="bullets">
          <li>
            Carry a current <a href={VFA_HOME} target="_blank" rel="noopener noreferrer">Recreational Fishing Licence</a> (unless you're exempt). The free GoFishVic app holds a digital copy plus size and bag limits.
          </li>
          <li>Check the size and bag limit for every species you target — they differ between bays, inlets and inland waters.</li>
          <li>Check closed seasons and any marine parks or sanctuaries near your spot — fishing is banned in marine sanctuaries.</li>
          <li>Measure fish straight away and release undersize fish quickly and carefully.</li>
          <li>Rules change. This app doesn't store limits so it never shows you outdated numbers — always check the guide.</li>
        </ul>
      </section>

      <section className="card">
        <h2>Report it</h2>
        <p className="small">
          See illegal fishing? Call 13FISH (13 3474). More info on the <a href={VFA_HOME} target="_blank" rel="noopener noreferrer">VFA recreational fishing site</a>.
        </p>
      </section>

      <p className="muted small">
        Tide &amp; Tackle is an unofficial personal tool and isn't affiliated with the Victorian Fisheries Authority. Weather data by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> (CC BY 4.0).
      </p>
    </>
  );
}
