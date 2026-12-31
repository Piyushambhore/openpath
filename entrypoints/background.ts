import { defineBackground } from 'wxt/sandbox';
import { pruneExpiredCheckpoints } from '@openpath/extension/storage';

export default defineBackground(() => {
  // Chrome's automatic panel toggle consumes the action without granting activeTab.
  // Explicitly undo the persisted v0.2.2 setting, including on extension upgrades.
  if (chrome.sidePanel?.open && chrome.action?.onClicked) {
    chrome.action.onClicked.addListener(({ windowId }) => {
      // No await before open: this call must run inside the toolbar user gesture.
      void chrome.sidePanel.open({ windowId }).catch(() => {
        console.warn('OpenPath could not open the side panel in this window.');
      });
    });
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {
      console.warn('OpenPath could not configure the toolbar action.');
    });
  }
  void pruneExpiredCheckpoints().catch(() => {});
});
