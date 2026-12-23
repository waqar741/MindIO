# Finished images go here

1. Open `../image-prompts.csv` in Excel or Google Sheets. Start with the rows marked **Yes**.
2. Paste one prompt at a time into ChatGPT, all in the **same chat**. From the second picture on, add: "Keep exactly the same material, light and camera as the first picture."
3. Check it: no text, same brass, same blue, nothing cut off, and a really transparent background for the square ones. If not, say what is wrong and ask again.
4. Download the original (PNG or WebP) and give it the name from the CSV, for example `fill-forms.png`.
5. Put it in this folder, or send it in the chat.

Then `npm install` once and `npm run images` in `apps/website` cuts and shrinks each one and puts it in its place. No other change is needed.
