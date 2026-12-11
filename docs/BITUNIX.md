# Bitunix synchronization

Daybook reads private REST endpoints with an API key and secret. Create keys with read permissions only. Supply them in the **local Settings screen**. A UID alone cannot authorize private requests. No code path in either adapter places, cancels or modifies an exchange order. Keep a separate workspace for each Futures account.

| Area | Data and boundaries |
| --- | --- |
| Futures account | Current USDT account snapshot, margin and reported P&L fields. The open-position query covers the connected account. Separate subaccounts and other collateral are outside this connector. [Account API](https://www.bitunix.com/api-docs/futures/account/get_single_account.html) |
| Futures positions | Open and closed rows, stable position IDs, recorded fees and funding. The history date filter uses creation time. A disappeared open position is reconciled by ID and can remain unconfirmed until matching history arrives. [Position history](https://www.bitunix.com/api-docs/futures/position/get_history_positions.html) |
| Futures orders and fills | Pending orders, order history, fill IDs, pending and historical TP/SL. The exchange documents 90 days for orders and three days for canceled orders. Locally archived records remain available. A stop cannot be reconstructed if it was never observed and the exchange no longer returns evidence. [Order history](https://www.bitunix.com/api-docs/futures/trade/get_history_orders.html) · [Fills](https://www.bitunix.com/api-docs/futures/trade/get_history_trades.html) · [TP/SL](https://www.bitunix.com/api-docs/futures/tp_sl/get_history_tp_sl_order.html) |
| Spot balances | Available data is shown per coin with its locked balance. Units of different coins are never added together to infer an account value. [Spot user API](https://www.bitunix.com/api-docs/spots/en_us/user/) |
| Spot orders and fills | Set the exact exchange pairs in Spot settings. Pending orders, order history and per-order executions are requested for those pairs. Add previously traded pairs to backfill them. [Spot order API](https://www.bitunix.com/api-docs/spots/en_us/order/) |
| Account ledger | The paginated tax ledger can include several account types and subaccounts. Exchange amounts, assets, fees and references are preserved. These entries are shown separately from the manual Spot position journal to avoid manufacturing a realized P&L or counting a transfer twice. [Tax ledger](https://www.bitunix.com/api-docs/spots/en_us/tax-filing/) |

## Timing and verification

- Sync is periodic REST polling while the server is running, with a manual refresh. It is not a continuous WebSocket stream. Data can change on the exchange between polls.
- Futures offers an all-available backfill and stores a per-key checkpoint. Spot has a configurable lookback and separate source results. Partial responses are reported. Do not treat unavailable sources as zero balances or evidence that no trades occurred.
- After connecting, compare the account type, asset, position IDs, fill IDs and timestamps for a known period against your exchange export. Review source warnings and allow for exchange retention and settlement. Historical net results depend on fee and funding conventions. Manual journal sizing and cost-basis estimates are not exchange balances.
- Keys are never needed in chat, issue reports, screenshots or a repository. Test fixtures generate synthetic data. Passing them verifies adapter behavior on those cases. It cannot certify a particular user's keys, permissions, history, or balances.

[Official API index](https://www.bitunix.com/api-docs/) · [Futures introduction](https://www.bitunix.com/api-docs/futures/common/introduction.html) · [Spot signatures](https://www.bitunix.com/api-docs/spots/en_us/sign/)

