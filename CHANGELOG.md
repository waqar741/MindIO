# Changelog

Versions are those of the Chrome extension in `apps/chrome-extension/agent`.

## 0.9.3, 24 December 2026

- Tykdo knows the page beside it. Press **Allow** once and there is nothing to attach: it follows the tab from site to site. You can still allow one page at a time, and take everything back under Settings, Pages.
- It reads a page only when you ask about it. Before page text first goes to an online service, it asks once for that service.
- On Chrome's own pages, such as `chrome://extensions`, it says that no extension can work there. Before, it asked for access that Chrome never gives.
- “Summarize” and “What is this about?” now mean the open page, or the chat if you are in one.
- Smaller panel with floating frosted glass, icons and one-word labels. Hold the pointer on a button for its full name.
- Settings have six sections and use the full width of the panel.

## 0.9.2, 24 December 2026

- Tykdo tells you when a newer version is out, with a button to get it. Once a day it reads the latest version number from tykdo.vercel.app. Your chats, details and pages are not sent.
- Settings show your version, a Check now button and a switch to turn this off.
- If you have 0.9.1 or older, update once by hand. From then on Tykdo tells you.

## 0.9.1, 23 December 2026

- Questions about a page are answered from one look at it. They no longer get stuck with a small local model, and a summary takes about a third of the time.
- If the page does not hold the answer, Tykdo says so. Numbers that are not on the page are pointed out. On a long page it reads the parts that fit the question and says how much.
- “Which fields are required?” is answered from the page itself, without a model.
- SEO drafts no longer fail because the model adds words of praise that the page does not use.

## 0.9.0, 23 December 2026

- New name, **Tykdo**, with a new logo, icons and colours. Conversations, automations, schedules, keys and settings from Mind IO stay, as long as you update in the same folder.
- First start asks where the thinking should happen, checks Ollama and says what to do for each problem.
- Six starting points: fill a form, enter a spreadsheet, improve SEO, repeat a job, read a page, write something.
- If the panel fails, it says that your work is safe and reopens.
- Website, privacy policy, terms, store text, automatic checks and a release package.

## 0.8.0

- Saved automations run on a timer: hourly, daily, Monday to Friday or weekly.
- Hidden tabs work about three times faster.

## 0.7.0

- Autopilot: one approval for a whole job, with a list of things that always ask.
- Free online services with automatic change when a limit is reached.
- SEO checks and SEO fields, recorded automations, forms from a CSV, Ask another AI, memory limits.

## 0.6.0

- Fills forms from your own details only. A model can pair a field with a detail but cannot write a value.
