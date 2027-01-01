# Care layout preview

Enable **Settings → Appearance → New layout preview** on the device you want to
try it on. Turn the same switch off to return to the classic screens. The switch
is browser/installation storage, not a room setting. It does not migrate,
duplicate, or reset room data.

## What the audit found

| Job                                                 | Friction in the classic UI                                                                                                                                               | Preview decision                                                                                                                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Log care on a phone                                 | The Feeding and Diaper links disappear as you switch children, moving the other links. A color/initial is the only persistent clue about who is selected.                | Keep the five destinations in order. Show the child's name, put the last feed and diaper change just above the logging controls, and keep the existing quick actions and URLs. Stay on a destination when a child doesn't track it; name the siblings you can log for there. |
| Log for the other child, or fix a wrong-child entry | The browse profile is also the implicit write target.                                                                                                                    | Show the entry's recipient inside the form and again at Save. A draft can change child without changing whose history you're browsing. When editing, start from the saved recipient; keep live timers bound to their recipient. Pumping is household activity.               |
| Get an answer from statistics                       | One long scroll puts daily patterns, lifetime records, cost estimates and growth under the same range control.                                                           | Keep a short child overview on the existing Statistics tab. Link to detailed charts and records both there and from the gear menu. Give household diaper costs their own space and date labels.                                                                              |
| Log a purchase or correct a typo                    | Starting with a product means leaving the purchase workflow to make one. Repair is hidden in per-product history, and archive and visibility solve overlapping problems. | Start from purchases. Search or create a product without leaving the purchase form. Edit the receipt's product without moving existing diaper changes. Keep one archive control rather than adding a second hide setting.                                                    |

## Prior work and design review

- The local Pi history records why reusable break-even is all-time and why the
  classic estimate used disposable prices within ±7 days around each use. It
  also documents an earlier request for less explanatory text in the statistics
  view.
- The local Claude history and
  [#1634](https://github.com/clentfort/adameter/pull/1634) explain weighted
  per-product averages and the estimated purchases generated from old manual
  prices. The household view uses those estimated rows as price evidence, not as
  cash receipts.
- [#1745](https://github.com/clentfort/adameter/pull/1745) correctly identified
  the household scope and missing-price problem. It proposed a schema migration,
  per-child product visibility and four statistics tabs. This preview does not
  take that migration or visibility model. It separates destinations by purpose
  instead of placing all four under one tab strip.
- [#1750](https://github.com/clentfort/adameter/pull/1750) supplies the
  completed-day presets and record exclusions. The preview keeps those
  semantics.
- Two short adversarial rounds with Claude Opus and GPT-6.2 Astra drove the
  named recipient at Save, no new home-screen detour, explicit cash/estimate
  labels, and narrow-screen and mixed-mode checks.

## What the money figures mean

- **Purchases** are receipts in the chosen period, using their recorded local
  dates. Rows synthesized from earlier manual prices are not receipts.
- **Usage** is an estimate based on logged changes and the known unit cost of
  the product that was used. Missing prices aren't treated as free.
- **Cloth diapers** use all-time household usage. A stash is counted once by
  product ID; both siblings can log against that same stash. Separate IDs are
  separate records, even for the same display name, so existing duplicates are
  not silently combined. The disposable comparison is weighted by diaper count
  over known household purchase prices. Potty hits are not credited toward cloth
  payback.

The preview writes to the existing tables with the existing row shape. Product
and purchase ownership fields are preserved. A sibling using the same reusable
stash writes the ordinary diaper-change product reference, not a shared-product
record. Archive removes a product from new selection, not from historical
accounting. Retargeting a receipt can change the estimated unit prices of both
products, but it doesn't move diaper changes or change the household receipt
total.

Preview screens load on demand. A device that hasn't downloaded a preview screen
and opens it offline can still use the cached classic screen.
