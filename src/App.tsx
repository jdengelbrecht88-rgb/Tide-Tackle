import { useRoute } from './router';
import SpotsPage from './pages/SpotsPage';
import SpotForm from './pages/SpotForm';
import ConditionsPage from './pages/ConditionsPage';
import CatchLogPage from './pages/CatchLogPage';
import CatchForm from './pages/CatchForm';
import StatsPage from './pages/StatsPage';
import TrackerPage from './pages/TrackerPage';
import RulesPage from './pages/RulesPage';
import AppBanners from './components/AppBanners';
import BackupPage from './pages/BackupPage';

const NAV = [
  { path: 'spots', label: 'Spots', icon: '📍' },
  { path: 'log', label: 'Catches', icon: '🎣' },
  { path: 'stats', label: 'Stats', icon: '📊' },
  { path: 'tracker', label: 'Tracker', icon: '🏆' },
  { path: 'rules', label: 'Rules', icon: '📘' },
];

export default function App() {
  const route = useRoute();
  const [section = 'spots', a, b] = route;

  let page: JSX.Element;
  switch (section) {
    case 'spots':
      if (a === 'new') page = <SpotForm />;
      else if (a && b === 'edit') page = <SpotForm spotId={a} />;
      else if (a) page = <ConditionsPage spotId={a} />;
      else page = <SpotsPage />;
      break;
    case 'log':
      if (a === 'new') page = <CatchForm />;
      else if (a && b === 'edit') page = <CatchForm catchId={a} />;
      else page = <CatchLogPage />;
      break;
    case 'stats':
      page = <StatsPage />;
      break;
    case 'tracker':
      page = <TrackerPage />;
      break;
    case 'rules':
      page = <RulesPage />;
      break;
    case 'backup':
      page = <BackupPage />;
      break;
    default:
      page = <SpotsPage />;
  }

  return (
    <div className="app">
      <main className="content">
        <AppBanners showInstall={section === 'spots' && !a} />
        {page}
      </main>
      <nav className="bottom-nav" aria-label="Main">
        {NAV.map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={section === n.path ? 'active' : ''} aria-current={section === n.path ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden>{n.icon}</span>
            <span>{n.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
