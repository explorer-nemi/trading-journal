# TradeLog update notes

## Changes included
- Replaced separate 5-minute confirmation / support-resistance ticks with one entry-timing selector:
  - After 5-minute confirmation
  - After 1-minute confirmation
  - Late entry
- Late entry is stored distinctly and does not pass the confirmation discipline check.
- Renamed the max-loss rule to “Exited with minimum loss” (existing ₹120 evaluation threshold is retained).
- Removed the support/resistance rule.
- Changed profit-rule label to “Followed the profit rule”.
- Added “Avoid late entries” to Planner quick-add.
- Displays today's saved Planner note on the dashboard.
- Added a polished TradeLog brand mark and subtle glass-style translucent UI treatment.
- Improved NSE session-cookie handling for NIFTY OI. NSE may still block cloud-hosted requests; see README section F.

## Compatibility
- Existing trade records and MongoDB data are not deleted.
- Existing boolean `checks.confirm5m: true` is interpreted as 5-minute confirmation when editing.
- New confirmation selections are stored as strings: `5m`, `1m`, or `late`.
