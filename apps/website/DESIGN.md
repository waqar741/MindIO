# Design

**The idea:** the site looks like a Chrome window with Tykdo open. The page is on the left, the panel is docked on the right. While you read, the panel does each job on the page beside it, with the pointer that the extension also uses. On a phone each panel state stands below its section.

It follows the CrewKnot rules for quality and does not repeat the CrewKnot website: no rope or line running through the page, no dark opening picture, no floating bar.

| Name | Colour | Used for |
| --- | --- | --- |
| Frost | `#e9eef7` | The page |
| Sheet | `#f8fafd` | Forms, tables, every second part |
| Steel | `#15234a` | The panel |
| Deep steel | `#0d1733` | The dark part. The footer uses `#0f1726`, the paper of its picture |
| Brass | `#e0ac4c` | What was done, the main button, one full part |
| Ember | `#cf3f22` | Only where a person is needed |

- Headings: Besley, a sturdy letter known from forms and receipts. Text: Hanken Grotesk.
- Brass means done. Ember means yours. Neither is decoration.
- Every example on the page works in the browser and sends nothing. The SEO check is real.
- Pictures come from ChatGPT with the prompts in `brand/image-prompts.csv`. Wide pictures carry no text.

## Each part has its own form

| Part | Form | What moves |
| --- | --- | --- |
| Navigation | The tabs of a browser. The open page is the tab in front | The tab slides to the next page, a soft tab follows the pointer, a brass line fills with the scroll |
| Menu | Unrolls out of its tab when you point at it, with a large picture and the sentence to write for that job | Lines arrive one by one, picture and sentence change with the job, the page behind dims. It rolls up the same way |
| Panel | A list that is ticked as you read. It is also the way through the page | Ticks draw themselves |
| Question | The approval card of the extension, never a browser popup | Grows out of the button that was pressed. On a phone it is a sheet at the bottom |
| Fill | A form with a Send button that stays yours | Fields fill, the sheet settles |
| Spreadsheet | A sheet, and one paper form for each row | Each row is dealt out as its form |
| SEO | A ruler of 90 letters under the title | Number, ruler and colour follow each letter |
| Repeat | A clock face in type and a week of stations | The clock rolls to 8:45, then the days are ticked |
| Read | A notice with a folded corner | A bar goes from fact to fact |
| AI | Three doors, one open | The doors share out the width. On a phone they open downwards |
| Safety | A gate and eight keys | The gate opens, or shakes and stays shut |
| Install | A ticket with four stubs | It tears along its lines with the scroll |
| Questions | A conversation, as in the panel | The answer opens and the mark is written |
| End of the page | A belt: empty forms go behind the brass gate and come out done | It runs while it is on the screen, counts, and can be made faster or stopped |
| Footer links | An open filing drawer. Every link is a folder with its own tab, the brass tick is on the front | Folders rise out of the drawer, the touched one is pulled up in brass, one hops when a form comes off the belt, and the drawer shuts on the way back to the top |

- One curve, `--ease`, for what arrives, and `--back` for what leaves. Leaving is quicker.
- Motion that follows the scroll is plain CSS. A browser without it, or a person who wants less motion, sees the finished state.
- A job starts when the part that moves can be seen.
- Phones: nothing is shown twice, a row is one line, and the home page stays under 7,600 px at 390 px width. `tests.mjs` checks this.
