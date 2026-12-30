# TradeLog: trading journal (React + Node/Express + MongoDB)

Opens straight to your dashboard (no login page). Pages: Today, Add trade (General + Psychology tabs), Trades, Insights, Nifty OI, Profile.
Your 7 rules are built in: the Exit Track, the rule check on every trade, the day-stop after 2 losing trades, and the next-expiry hint.

## A. Run it on your PC
1. Install Node.js 20 or newer (LTS) from nodejs.org.
2. Open a terminal in this folder and run: `npm run install:all`
3. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`
   (Atlas -> your cluster -> Connect -> Drivers -> copy the string, put your real DB password in
   place of <db_password>, and add `/trading_journal` right before the `?`).
   If the password has symbols like @ # / :, URL-encode them.
4. Atlas -> Network Access -> make sure your current IP is in the list.
5. Start: `npm run build` then `npm start`, open http://localhost:5000
   (while editing code, use two terminals: `npm run dev:server` and `npm run dev:client`, open http://localhost:5173).

## B. Put it online (Render + Atlas)
1. Create a GitHub repo and push this folder (`.env` is ignored, so your password is not uploaded).
2. render.com -> New -> Web Service -> pick the repo. Region: Singapore. Settings:
   Build command: `npm run build`   Start command: `npm start`
3. Environment variables: `MONGODB_URI` (same string), `APP_KEY` (any long secret; the app asks for it once per device).
4. Atlas -> Network Access -> Add IP -> 0.0.0.0/0 (Render's free IPs change). Use a strong DB password.
5. Open the Render URL. Free plans sleep after idle time; the first load can take about a minute.

## C. Install as an app / shortcut
- Android Chrome: menu (three dots) -> Install app.
- iPhone Safari: Share -> Add to Home Screen.
- Windows/Mac Chrome or Edge: install icon in the address bar, or menu -> Save and share -> Install.
The Profile page also shows an "Install app" button when your browser allows it.

## D. About the live Nifty OI
- Source: the same JSON the nseindia.com option-chain page uses (server/services/nse.js). It is not an official API.
- The OI request is made by the backend host. Render's Singapore instance is timing out against NSE, so opening the Render site on your PC does not make the NSE request come from your PC.
- No-cost workaround: run the app locally while trading. Set `server/.env` to the same Atlas `MONGODB_URI` and `APP_KEY` as Render, allow your PC's public IP in Atlas Network Access if needed, then run `npm run build` and `npm start` from the project root and open `http://localhost:5000`. The app still reads and writes the same Atlas database; only the backend/NSE request runs on your PC.
- NSE can still block individual networks or change its endpoint. If the local OI page also times out, the free NSE route is unavailable from that connection.
- An optional Angel One SmartAPI quote source is available for that case. Confirm in Angel One that market-data API access is available to your account at no extra cost before enabling it. Set `OI_PROVIDER=angelone`, `ANGELONE_API_KEY`, and `ANGELONE_ACCESS_TOKEN` in `server/.env`, then restart the server. Create the API key and access token through Angel One's SmartAPI portal; access tokens expire and need renewal. The app only calls market-data APIs and never places orders.
- Keep the API key and access token in the ignored `server/.env` file or your host's private environment settings. Never commit or share credentials, PINs, TOTP secrets, or tokens. Angel One quote data provides current OI; daily OI change and IV are not available in this view, and its PCR is calculated near ATM.
- Data refreshes every 30 s in market hours. It is context for your 5 min confirmation, not a trade signal.

## E. Latest TradeLog update
- The Add Trade rule panel now offers entry confirmation choices: after 5-minute confirmation, after 1-minute confirmation, or late entry. A late entry is recorded but does not count as a successful confirmation rule.
- The rule list now uses “Exited with minimum loss”, removes the support/resistance tick, and shortens the profit-rule label.
- Planner quick-add includes “Avoid late entries”. A saved note for the current date is also shown on the dashboard.
- The interface uses a restrained glass effect with readable translucent panels and an updated TradeLog mark. Dark/light themes remain available.
- Older trades that stored confirmation as a boolean are read compatibly: `true` is treated as 5-minute confirmation. New values are stored as `1m`, `5m`, or `late`.
- On the Trades page, Import SBI PDF accepts SBI Order Book and Trade Book PDFs and logs matched BUY/SELL executions. Some Trade Book reports omit option type, strike, and expiry; those pairs are inferred chronologically and should be checked against the broker report.

## F. Nifty OI troubleshooting
- The default OI feed uses NSE's public option-chain web endpoint; it is not an official supported API. `OI_PROVIDER=angelone` selects the optional Angel One SmartAPI quote source.
- The cookie handling has been made more tolerant of Node fetch runtimes. This cannot prevent NSE from rate-limiting or blocking a Render server IP.
- If `/api/nifty/oi` reports 401/403, session/cookie, timeout, or unavailable errors, check which provider is selected and its network/API configuration. Do not treat missing or stale OI as live data.
- Check the endpoint directly at `https://YOUR-RENDER-URL/api/nifty/oi` and check server logs for the underlying NSE response.

## G. Files
server/index.js (API + serves the site), server/models (Trade, Profile, Day), server/routes, server/services/nse.js
client/src/rules.js (your rules as code), client/src/pages/* (screens), client/src/styles.css


## H. NIFTY-only free option-chain and Greeks
- The default provider is `OI_PROVIDER=nse`; the NIFTY page does not request Angel One credentials when this provider is selected.
- NSE option-chain JSON includes current OI, change in OI, LTP and implied volatility when NSE supplies those fields. NSE's website endpoint is not a supported public developer API; it may rate-limit, block hosting networks or change without notice. Do not treat a failed or stale response as live.
- Option Greeks (Delta, Gamma, Theta and Vega) are calculated on the server with Black–Scholes using NSE IV, NIFTY spot, strike and time to expiry. They are estimates, not exchange-published Greeks. The default annual risk-free rate is 6.5%; override it with `OI_RISK_FREE_RATE` in the server environment if you have a suitable rate assumption. Theta is displayed per calendar day and Vega per one volatility point.
- For the free no-static-IP approach, run the Node.js backend locally during market hours and keep using the same MongoDB database. This makes the NSE request originate from your own internet connection rather than Render's Singapore region. NSE may still block or limit requests.
- Never expose SmartAPI credentials or `.env` files in the frontend or a public repository.
