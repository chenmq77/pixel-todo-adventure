import styles from './Navigation.module.css';

export type TabId = 'tasks' | 'space' | 'storage';

interface NavigationProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onSearchClick: () => void;
}

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'tasks', label: 'Tasks', icon: 'sword' },
  { id: 'space', label: 'Space', icon: 'map' },
  { id: 'storage', label: 'Store', icon: 'archive' },
];

export function Navigation({ activeTab, onTabChange, onSearchClick }: NavigationProps) {
  return (
    <nav className={styles.nav}>
      {TABS.map(tab => (
        <button
          key={tab.id}
          className={`${styles.tab} ${activeTab === tab.id ? styles.active : ''}`}
          onClick={() => onTabChange(tab.id)}
        >
          <img
            src={`/pixelarticons/svg/${tab.icon}.svg`}
            alt={tab.label}
            className="pixel-icon--sm"
            style={{ filter: activeTab === tab.id ? 'none' : 'brightness(0.6)' }}
          />
          <span className="pixel-text-sm">{tab.label}</span>
        </button>
      ))}
      <button className={styles.searchBtn} onClick={onSearchClick}>
        <img
          src="/pixelarticons/svg/search.svg"
          alt="Search"
          className="pixel-icon--sm"
        />
      </button>
    </nav>
  );
}
