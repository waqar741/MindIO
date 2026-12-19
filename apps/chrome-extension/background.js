chrome.action.onClicked.addListener((tab) => {
  if (Number.isInteger(tab.id)) {
    // Invoke synchronously while Chrome recognizes the toolbar gesture.
    chrome.sidePanel.open({tabId: tab.id}).catch(() => {});
  }
});
