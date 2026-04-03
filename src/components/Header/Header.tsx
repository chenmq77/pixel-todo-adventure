import type { PlayerState } from '../../types';
import { getLevelProgress, getThreshold } from '../../utils/levelSystem';
import styles from './Header.module.css';

interface HeaderProps {
  player: PlayerState;
}

export function Header({ player }: HeaderProps) {
  const progress = getLevelProgress(player);
  const threshold = getThreshold(player.level);

  return (
    <header className={styles.header}>
      <div className={styles.avatar}>
        <img
          src={`/pixelarticons/svg/user.svg`}
          alt="avatar"
          className="pixel-icon"
        />
      </div>

      <div className={styles.level}>
        <span className="pixel-text-sm">Lv.{player.level}</span>
      </div>

      <div className={styles.xpBar}>
        <div className="pixel-progress">
          <div
            className="pixel-progress__fill"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <span className={styles.xpText}>
          {player.currentExp}/{threshold} XP
        </span>
      </div>

      <div className={styles.stats}>
        <span className="pixel-text-sm">Done: {player.questsCompleted}</span>
      </div>
    </header>
  );
}
