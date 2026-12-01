import { GearIcon } from '../../icons/GearIcon';
import styles from './MenuBar.module.css';

type Props = {
  hasSettings: boolean;
  onOpenSettings: () => void;
};

export const MenuBar = ({ hasSettings, onOpenSettings }: Props) => (
  <div className={styles.menuBar}>
    <span className={`${styles.barOption} ${styles.red}`} />
    <span className={`${styles.barOption} ${styles.blue}`} />
    <span className={`${styles.barOption} ${styles.green}`} />
    <div className={styles.spacer} />
    {hasSettings && (
      <button
        className={styles.settingsBtn}
        onClick={e => { e.stopPropagation(); onOpenSettings(); }}
        title="Settings (⌘,)"
      >
        <GearIcon />
      </button>
    )}
  </div>
);
