import { requestExpandedMode } from '@devvit/web/client';

const handleLaunch = (e: Event) => {
  requestExpandedMode(e as MouseEvent & TouchEvent, 'game');
};

document.addEventListener('DOMContentLoaded', () => {
  document.body.addEventListener('click', handleLaunch);
  document.body.addEventListener('touchstart', handleLaunch, { passive: true });
});
