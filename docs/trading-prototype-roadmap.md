# BonusPips Trading: prototype and launch roadmap

## Current product

The practice terminal is a static, device-local simulation at `/trading/prototype/`.
It is a demonstration of the trading experience, not a licensed brokerage, investment account or live market feed.

Implemented:

- A $10,000 virtual USD account, synthetic EURUSD/GBPUSD/gold prices and an SVG line chart or candlesticks grouped by four or eight simulation steps.
- Buy/sell market orders with review before execution, required stops and optional targets.
- Buy and sell limits and stops. Pending orders reserve no margin. Existing positions settle first, then eligible orders are checked in placement order at the next executable ask (buy) or bid (sell). Rejected orders leave the queue and show a reason. Closing positions leaves pending orders in place.
- Editable stops and targets, including moving a stop to entry once spread is covered. Exit fills can still cross a stop. History displays win rate, mean realised result and largest percentage drop from a prior realised balance peak, excluding unrealised moves.
- Risk sizing, entry margin, free margin, equity and realised/unrealised P&L.
- Next-step and timed simulation; stop/target execution and simplified margin close-out.
- Positions, closed-trade history, CSV export, JSON backup/restore and reset confirmation.
- Device-local persistence with storage failure messages and cross-tab update handling.
- Responsive layouts, keyboard-operable tabs, labelled inputs and the existing global navigation/assistant panel.
- No credentials, deposits, payment provider, broker API or external price feed.

## Run and check

From the repository root:

```sh
node --test tests/practice-engine.test.mjs
python3 -m http.server 8765
```

In another terminal, with Playwright and its Chromium browser installed:

```sh
node tests/practice-browser.cjs
```

GitHub Actions runs the model and browser checks on relevant changes. Browser tests cover order cancellation/execution, persistence, closing, exports, backup restoration, malformed imports, tab synchronisation, keyboard navigation, assistant panel form preservation, storage failure, and widths from 320 to 1440 pixels. The assistant content is stubbed for that isolation test; its AI output quality is not tested here.

## Architecture and boundaries

`engine.mjs` is a pure synthetic account model. `app.mjs` handles the UI and storage. `terminal.css` is scoped to the new page. The existing market desk has a different storage namespace and is not migrated or reset.

Storage key: `bonuspips.practice.v1`. The v2 account includes pending orders. Loading a v1 backup adds an empty queue. Keep the original backup if returning to a previous build. Backups are untrusted input: import validates types, market names, bounds, IDs, margin calculations and balance/profit consistency, then copies allowed fields only. Nothing makes local results tamper-proof. Do not use this data for verified performance claims, trading competitions, rewards or eligibility decisions.

Model limitations are displayed in the terminal. Initial chart history and all later prices are synthetic. Execution is synchronous and local; no ticks occur while hidden/closed. No commissions, swaps, financing, taxes, real liquidity or negative-balance protection are modelled. Stops fill at the next synthetic executable quote and can overshoot. The 5% single-trade and 10% combined planned-risk limits are practice guardrails, not recommended risk levels. Caps: 20 open positions, 20 pending orders and 2,000 total trades.

## Next milestones and exit criteria

| Milestone | Work | Evidence needed before proceeding |
|---|---|---|
| Device validation | Test on a physical iPhone in Safari and the ChatGPT in-app browser: decimal keyboard, dialogs, file download/share and restoration | Recorded results; no lost form data or unexplained save failures |
| Usability pilot | Ask 5–10 adult testers to place and close a simulated order, explain margin and restore a backup | Observed task completion and a prioritised issue list; no claimed demand figures until measured |
| Product definition | Choose intended countries, customer types, target problem and initial partner model | A one-page proposition and documented customer interviews |
| Partner discovery | Approach suitable authorised firms with the brief below, only after owner instruction to send | Written entity/permission checks and at least one concrete proposal |
| Commercial and legal design | Confirm founder's permitted role, regulatory perimeter, entity, disclosures, ownership and marketing approval process | Qualified advice and written allocation of responsibilities |
| Funding | Price onboarding, recurring costs, support, compliance, technology and required capital | Signed funding commitments and a downside budget; no reliance on customer deposits |
| Partner sandbox | Build a separate server-backed environment using the selected partner's approved APIs | Authentication, server-authoritative ledger, audit logs, reconciliation, incident handling and integration tests |
| Live launch | Complete partner/legal approvals and operational readiness checks | Effective permissions, signed agreements, funded obligations and verified customer protections |

The prototype cannot be converted into a live broker by simply enabling a deposit button. Production trading, payments and identity handling need a separately designed and reviewed server-side system. Partner selection and funding determine the commercial launch date.

## Suggested pilot questions

1. Can you tell immediately whether this uses real money or real prices?
2. Can you explain the difference between balance, equity and free margin after a trade?
3. Can you place, cancel and close an order without help?
4. Does the spread cost and stop-loss preview make sense?
5. Can you save and restore a backup on your usual phone?
6. What useful task would bring you back?

No outreach, financial promotion campaign, paid service purchase, regulatory application or investor solicitation has been initiated by this development work.
