# Mind IO · Chrome companion preview

**Looking for the supervised agent?** See [agent/README.md](agent/README.md) and load `agent/dist`. The instructions below cover the older pilot.

This Manifest V3 extension and the dashboard are components of one product. They run separately: Chrome loads this folder as an unpacked **desktop** extension; Vercel hosts the web dashboard. This first slice does not connect to the dashboard, worker service, or Ollama.

## Try it in desktop Chrome 116+

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select the folder containing `manifest.json`.
3. Open a normal HTTPS or localhost fixture. Pin **Mind IO** in the extensions menu, then click its toolbar icon on the tab you want to inspect. The click grants temporary access to that tab and opens the side panel.
4. Use **Inspect tab** to count visible controls or **Highlight controls** to give up to 30 of them temporary numbered outlines. Click **Clear highlights** to remove them immediately. They also clear after about 10 seconds, on scroll/resize, or when Escape is pressed in the page.

Only the current page viewport and main document are inspected. Chrome's internal and store pages or tabs without a current permission grant are not supported. No persistent host permission, debugger, file access, model access, captured webpage text/links, network calls, or automatic clicks. The scanner does not read field values. This is not a device pairing or remote browser-control implementation.

Checks: `node --test tests/*.test.mjs`. Chrome toolbar grant and real side panel UI still require a desktop smoke test unless noted in a dated verification report.

References: [Chrome side panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) and [activeTab permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).
