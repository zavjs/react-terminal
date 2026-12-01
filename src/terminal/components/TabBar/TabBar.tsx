import type { Tab } from '../../split/types';
import type { DndTabProps } from '../../split/useTabDnd';
import { GearIcon } from '../../icons/GearIcon';
import styles from './TabBar.module.css';

type Props = {
  tabList: Tab[];
  activeId: string;
  tabProps: (id: string) => DndTabProps;
  activateTab: (id: string) => void;
  closeTab: (id: string) => void;
  addTab: () => void;
  hasSettings: boolean;
  onOpenSettings: () => void;
};

export const TabBar = ({
  tabList,
  activeId,
  tabProps,
  activateTab,
  closeTab,
  addTab,
  hasSettings,
  onOpenSettings,
}: Props) => (
  <div className={styles.tabBar}>
    <div className={styles.dots}>
      <span className={`${styles.barOption} ${styles.red}`} />
      <span className={`${styles.barOption} ${styles.blue}`} />
      <span className={`${styles.barOption} ${styles.green}`} />
    </div>
    <div className={styles.tabStrip}>
      {tabList.map(tab => (
        <div
          key={tab.id}
          className={`${styles.tab} ${tab.id === activeId ? styles.activeTab : ''}`}
          {...tabProps(tab.id)}
          onClick={() => activateTab(tab.id)}
        >
          <span className={styles.tabLabel}>
            {tab.unread && <span className={styles.unreadDot}>•</span>}
            {tab.label}
          </span>
          {tabList.length > 1 && (
            <button
              className={styles.closeBtn}
              onClick={e => { e.stopPropagation(); closeTab(tab.id); }}
            >×</button>
          )}
        </div>
      ))}
    </div>
    <button className={styles.addBtn} onClick={addTab} title="New tab">+</button>
    {hasSettings && (
      <button
        className={styles.settingsBtn}
        onClick={() => onOpenSettings()}
        title="Settings (⌘,)"
      >
        <GearIcon />
      </button>
    )}
  </div>
);
