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
import FamilyPage from './pages/FamilyPage';
import SharePage from './pages/SharePage';
import { useFeed } from './lib/feed';
import WeekPage from './pages/WeekPage';
import FishAdminPage from './pages/FishAdminPage';

const NAV = [
  { path: 'spots', label: 'Spots', icon: '📍' },
  { path: 'log', label: 'Catches', icon: '🎣' },
  { path: 'family', label: 'Family', icon: '👪' },
  { path: 'stats', label: 'Stats', icon: '📊' },
  { path: 'tracker', label: 'Tracker', icon: '🏆' },
  { path: 'rules', label: 'Rules', icon: '📘' },
];

export default function App() {
  const route = useRoute();
  const [section = 'spots', a, b] = route;
  const { unseen } = useFeed();

  let page: JSX.Element;
  switch (section) {
    case 'spots':
      if (a === 'new') page = <SpotForm key="new" />;
      else if (a && b === 'edit') page = <SpotForm key={a} spotId={a} />;
      else if (a) page = <ConditionsPage spotId={a} />;
      else page = <SpotsPage />;
      break;
    case 'log':
      if (a === 'new') page = <CatchForm key="new" />;
      else if (a && b === 'edit') page = <CatchForm key={a} catchId={a} />;
      else page = <CatchLogPage />;
      break;
    case 'family':
      page = a === 'share' && b ? <SharePage catchId={b} /> : a === 'admin' ? <FishAdminPage /> : <FamilyPage />;
      break;
    case 'stats':
      page = <StatsPage view={a === 'records' ? 'records' : a === 'insights' ? 'insights' : 'overview'} />;
      break;
    case 'tracker':
      page = <TrackerPage />;
      break;
    case 'rules':
      page = <RulesPage />;
      break;
    case 'week':
      page = <WeekPage />;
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
          <a key={n.path} href={`#/${n.path}`} className={section === n.path || (n.path === 'spots' && section === 'week') ? 'active' : ''} aria-current={section === n.path ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden>
              {n.icon}
              {n.path === 'family' && unseen && <span className="nav-dot" />}
            </span>
            <span>{n.label}</span>
            {n.path === 'family' && unseen && <span className="sr-only">(new posts)</span>}
          </a>
        ))}
      </nav>
    </div>
  );
}
