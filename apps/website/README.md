# Tykdo website

Static pages made by one Node script. No framework, no cookies, no analytics, no outside requests.

```bash
node build.mjs      # writes dist/
node serve.mjs      # shows it at http://localhost:4180 with the live headers
node check.mjs      # links, titles, headings, structured data, wording
node tests.mjs      # every page at 12 widths, the panel, keyboard, phone (needs Playwright)
```

## Live address

https://tykdo.vercel.app is the Vercel project `tykdo` in the team `itdax`, first published on 24 December 2026 from commit `dfe82f6`. The privacy address for the Chrome Web Store is https://tykdo.vercel.app/privacy/.

## Before each release

The newest ZIP in `public/downloads` sets the version on the pages and in `/version.json`. Tykdo reads that file once a day and tells people, so publish a ZIP only when it is ready for everyone.

1. Fill in `site.json`: publisher, email and country. Write `none` for the email if there is no public address, and `Everywhere` for the country if no single law is chosen. Until then Privacy and Terms show a marked gap.
2. Set `SITE_URL`, for example `https://tykdo.com`. Without it the pages tell search engines not to list them. On Vercel the project's production address is used if `SITE_URL` is missing.
3. Add the pictures, see below.
4. Run `LIVE=1 SITE_URL=... node build.mjs && LIVE=1 node check.mjs`. It fails while a gap is left.

On Vercel, choose `apps/website` as the root directory. `vercel.json` has the build and the security headers.

## Pictures

`src/art.mjs` lists each picture with its prompt. `node csv.mjs` writes them to `brand/image-prompts.csv`. Put the finished files into `brand/finished-images`, then run `npm install` once and `npm run images`. It checks size and transparency, makes small WebP files and puts each one in its place. Missing pictures show as dashed frames in a test build and are left out of a live build.

## New version of the extension

Copy the new ZIP to `public/downloads`, delete the old one and build. Version, size and checksum on the install page follow from the file. Copy new panel screens to `public/screens`.
