// What people use Tykdo for. Each starter is a real request the agent
// understands, so the first screen teaches by example.
export type Starter = {
  text: string;
  // Opens something in place of filling in the message box.
  open?: "automations" | "askai" | "file";
  hint?: string;
};
export type Purpose = {
  id: string;
  name: string;
  word: string;
  line: string;
  starters: Starter[];
};
export const purposes: Purpose[] = [
  {
    id: "forms",
    name: "Fill a form",
    word: "Forms",
    line: "Applications, registrations, sign-ups",
    starters: [
      { text: "Fill this form with my saved details." },
      {
        text: "Fill this form. Full name: , Email: , Phone: , City: ",
        hint: "Add your details after each colon.",
      },
      { text: "Which fields on this form are required?" },
    ],
  },
  {
    id: "rows",
    name: "Enter a spreadsheet",
    word: "Rows",
    line: "One form for each row of a CSV",
    starters: [
      {
        text: "Fill this form for every row and submit",
        open: "file",
        hint: "Choose a CSV with a heading row, up to 200 rows.",
      },
    ],
  },
  {
    id: "seo",
    name: "Improve SEO",
    word: "SEO",
    line: "Check pages, write titles, find broken links",
    starters: [
      { text: "Check the SEO of this page." },
      { text: "Check the SEO of the whole site." },
      { text: "Write the SEO title and description and fill them in." },
    ],
  },
  {
    id: "repeat",
    name: "Repeat a job",
    word: "Repeat",
    line: "Ad drafts, listings, reports, on a timer",
    starters: [
      {
        text: "Record a job or run a saved one",
        open: "automations",
        hint: "Do it once. No AI is needed to repeat it.",
      },
    ],
  },
  {
    id: "read",
    name: "Read a page",
    word: "Read",
    line: "Summaries, key facts, important links",
    starters: [
      { text: "Summarize this page in three points." },
      { text: "Read this page and list the prices, dates and names." },
      { text: "Read this page and find the most important links." },
    ],
  },
  {
    id: "write",
    name: "Write something",
    word: "Write",
    line: "Replies, answers, short posts",
    starters: [
      { text: "Draft a short, polite reply to this message: " },
      { text: "Turn these notes into clear points: " },
      {
        text: "Ask another AI",
        open: "askai",
        hint: "Use ChatGPT, Claude, Gemini or Grok and bring the answer back.",
      },
    ],
  },
];
