# Verified run
Linux cloud CPU environment. This is not a benchmark of your Windows laptop.
- 9 unit/integration tests passed.
- 10 Chromium fixture checks passed, including a real React controlled input, open nested shadow roots, same- and cross-origin loopback frames, stale node replacement, dropdown, date and infinite list.
- Four OCR fixtures, three runs per fixture and engine. Tesseract: median 151 ms, mean 23.4% character error, 37.1% word error, 3/6 labeled click target hits. RapidOCR PP-OCRv6: median 624 ms, mean 3.1% character error, 12.5% word error, 6/6 labeled click target hits. Both missed some text in the icon-only fixture; no click-coordinate score for that icon or the canvas.
- These numbers describe this run, not a production SLA or a general hardware ranking. Tesseract uses a fresh CLI process per image. RapidOCR separately reports Python-engine startup and then runs in one warm process.
- Browser and pure OCR bench results are real. No inference model scores were recorded: the local Ollama endpoint was unavailable on the runner. No winners have been selected for browser/coding/sidework.
- Not included yet: Windows validation, real authenticated sites, browser-native PDF viewport testing, Mirage/Ovis adapters, distributed daemon, extension, or dashboard.
