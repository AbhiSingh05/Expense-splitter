# Hisaab

**[Open the live app](https://expense-splitter-alpha-ten.vercel.app/)**

A group expense splitter. Add shared expenses, see who owes whom, and settle up in few payments.
Built with React, TypeScript, Vite and Firebase. It works without an account, with data in the browser. Signing in with Google
syncs groups across devices and lets friends share them.

## Features
- Several groups, each with its own people
- Split equally, by exact amounts, by percent or by shares
- Split a restaurant bill by item, with tax, tip and discount shared in proportion
- Balance chart, settle-up list, partial payments, category totals
- Pay by UPI: a QR code with the amount filled in, and a link that opens a UPI app on phones,
  then a receipt with the transaction number once you confirm the payment
- Share the settle-up on WhatsApp as a picture with a UPI QR code, plus the text
- Backup to a JSON file and restore it, by adding groups or replacing everything
- Category and day charts that filter the expense list when tapped
- Search, edit, undo, copy a summary or open it in WhatsApp
- Motion that explains changes: bars grow from zero, rows slide to their new place, numbers roll.
  All of it is off when the device asks for reduced motion
- On phones: bottom navigation, group switcher, two-step form, swipe left to delete
- Installs to the home screen and opens offline once it is hosted over HTTPS (`public/sw.js`)
- Works from 320px phones to wide screens, with light and dark themes

## Run it
```bash
npm install
npm run dev
```

`npm test` runs the tests, and `npm run build` writes the site to `dist/`.

## How it works
- **Money is stored as whole paise**, so decimal rounding errors cannot creep in.
- **Uneven splits never lose a paisa.** ₹100 between three people becomes 33.34 + 33.33 + 33.33
  (largest-remainder method, `allocate` in `src/lib/money.ts`).
- **Item bills** share each item among the people who had it, then spread the final total over those subtotals
  (`billShares` in `src/lib/bill.ts`), so tax, tip and discount need no separate rounding.
- **Settling up** pairs equal and opposite balances, then repeatedly matches the largest debtor with the
  largest creditor (`settle` in `src/lib/ledger.ts`). For n people it needs at most n - 1 payments. Finding the
  true minimum is NP-hard, so this is a fast approximation.

## Accounts and sync
- **One document per group.** Each expense sits under its own key, so two people can add at the same time without a clash.
- **Edits travel as small changes** (`src/lib/changes.ts`), not as copies of the whole group. Undo uses the same changes, so it
  never removes what a friend added meanwhile.
- **Offline first.** Firestore keeps a local copy and sends edits when the connection returns.
- **People change only what they added.** Records are stored per author (`expenses.<uid>.<id>`), which lets the rules check it
  without reading the record. Someone who joined also controls their own name and UPI ID.
- **Only the receiver can confirm a payment.** "I have paid" waits for their yes (`src/lib/claims.ts`). Each phone decides this
  from who wrote the record, which the rules guarantee.
- **Anyone can object to an expense,** with a reason that everyone sees. It never changes the balances by itself, so it cannot
  be used to dodge a debt.
- **History cannot be rewritten.** Every change goes out in the same write as a line of history, and the rules refuse a changed
  expense without one (`keepsHistory` in `firestore.rules`). Lines can be added but never edited or removed.
- **Access is enforced on the server** by `firestore.rules`. Only members can read a group, and joining needs the token of an
  invite that a member made and can turn off.
- **Firebase loads only for people who sign in**, so everyone else downloads about a third of the code.

To try it locally, run `npm run emulators` (needs Java) and `npm run dev:cloud`. To use a real project, put its web config in
`src/lib/cloudConfig.ts` and publish `firestore.rules`.

## Reading a bill from a photo
- Gemini, called through Firebase AI Logic, returns the lines of the bill in a fixed structure (`src/lib/scan.ts`).
- **Its answer is never trusted.** `src/lib/receipt.ts` checks every value, notices tax that is already inside the prices, and compares
  the sum with the printed total while the person edits. Nothing is saved until they press save.
- The picture is shrunk first, which also removes its location data. App Check keeps other sites from using the quota.
- It needs Firebase AI Logic switched on and a reCAPTCHA Enterprise site key in `src/lib/cloudConfig.ts`. Without one, scanning stays hidden.

## Limits
UPI links only start a payment. The app cannot confirm it, so payments are marked as paid by hand. Some UPI apps refuse
links opened from a website to a personal ID; scanning the QR code or copying the ID are the fallbacks.

Without an account, data lives in one browser. Clearing browser data deletes it,
so download a backup now and then.

## Author
Designed and built by Abhishek Singh: [GitHub](https://github.com/AbhiSingh05), [LinkedIn](https://www.linkedin.com/in/abhishek-singh005/).
