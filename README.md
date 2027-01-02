# Hisaab

**[Open the live app](https://expense-splitter-alpha-ten.vercel.app/)**

A group expense splitter. Add shared expenses, see who owes whom, and settle up in few payments.
Built with React, TypeScript and Vite. No backend: data stays in the browser's localStorage.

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

## Limits
UPI links only start a payment. The app cannot confirm it, so payments are marked as paid by hand. Some UPI apps refuse
links opened from a website to a personal ID; scanning the QR code or copying the ID are the fallbacks.

Data lives in one browser and is not shared between people or devices. Clearing browser data deletes it,
so download a backup now and then.

## Author
Designed and built by Abhishek Singh: [GitHub](https://github.com/AbhiSingh05), [LinkedIn](https://www.linkedin.com/in/abhishek-singh005/).
