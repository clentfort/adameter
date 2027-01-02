# Care layout preview

Enable **Settings → Appearance → New layout preview** on the device you want to
try it on. Turn the same switch off to return to the classic screens. The switch
is browser/installation storage, not a room setting. It does not migrate,
duplicate, or reset room data.

## What the audit found

| Job                                                 | Friction in the classic UI                                                                                                               | Preview decision                                                                                                                                                                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Log care on a phone                                 | The Feeding and Diaper tabs disappear as you switch children, moving the others. A small initial is the only clue about who is selected. | The primary tabs keep their positions across children. The top of the page is filled with the selected child's color and says how long ago the last feed and diaper were. A tab the child doesn't use offers the siblings who do.                  |
| Log for the other child, or fix a wrong-child entry | The browsed child is also the implicit write target.                                                                                     | The child stands next to the dialog's title, and Save names it in its color. Switching there doesn't change whose history you're browsing. Editing starts from the saved child; running timers stay with theirs. Pumping belongs to the household. |
| Recognize what happened                             | Entries look alike until read.                                                                                                           | One colored tile per entry: gold for urine, brown for stool, blue for the potty, L and R for the breasts, teal for a bottle. Tap a row to edit it.                                                                                                 |
| Explore statistics                                  | Everything is easy to find by scrolling, but care, records and money run into each other.                                                | Still one page with the same figures and charts, now in four colored sections. A bar below the tabs jumps to each from anywhere, and one period applies to activity and costs.                                                                     |
| Buy diapers, or fix a typo                          | A purchase needs a product first, and products belong to a child.                                                                        | Purchases and products belong to the household. Search or create the product while logging the purchase. A product that looks like it was entered twice can be merged in one tap, with undo.                                                       |

### After trying the first version

The first version removed too much: most color, and the single statistics page,
which had been split into an overview and a details page. It also still asked
which child a purchase was for. All three are reversed above.

### After testing on an Android phone

- Feeding and Pumping are separate main tabs. Pumping is shared; when nothing is
  running, its starts stay off Feeding. Left and right timers sit side by side
  where they fit, with the bottle below. A child who doesn't track feeding can
  switch to one who does without opening an entry form. The switch is a short
  list of other children's current or last feedings, with running feeds first.
- A mixed diaper/potty entry spells out what went where on separate lines.
  Potty-only entries use a blue tile without a redundant visible “Potty” label
  or the diaper product; the accessible label still names the potty.
- The profile header preserves yellow in both themes. Running household timers
  come first in a horizontal strip, followed by the selected child's usual
  recap. Tap a feed to go straight to that child, or a pump to open Pumping. The
  child's profile color identifies the timer. When nothing is running, the same
  strip shows just the recap, including today's urine and stool counts for
  children who track diapers but not feeding. Costs come after growth because
  they're household-wide.
- New events let you select several children directly, with the browsed child
  already selected. Each child gets an ordinary independent event. Editing an
  event, growth measurement or tooth entry uses the same quick child switch as
  feeding and diaper forms, without changing whose history you're browsing.

### What we took from Monzo

From Monzo's posts on its
[home screen](https://monzo.com/blog/the-new-and-improved-home-screen),
[Trends](https://monzo.com/blog/trends) and
[change aversion](https://monzo.com/blog/how-we-measured-change-aversion-with-our-new-home-screen):

- One saturated panel holds the figure that matters. Everything else is a plain
  white surface on a tinted page, one level deep.
- Each row starts with a solid colored icon, so the category is clear before
  anything is read.
- The statistics tab is one scrolling page: options, a large figure, a chart,
  then the breakdown.
- Established habits come first. In Monzo's experiment people took about two
  weeks to get used to a new layout, hence the fixed tab order and the switch
  back to the classic one.

## Diapers belong to the household

Nobody is asked whose diapers they are. When logging a diaper, a child's own
recent products are one tap away and the rest of the household's inventory is
behind "Other": leftovers, shared cloth, the next size. Whatever gets logged
joins that child's shortlist, so a size 1 child isn't offered size 6.

The stored rows keep their `profileId`, because the classic screens filter by
it. It is filled in silently: a purchase takes the one of its product, a new
product the selected child's.

Merging moves the purchases and diaper changes of one product to the other and
removes the first. Numbers in a name are never treated as typos, so "Pampers 1"
and "Pampers 6" stay apart.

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
  take that migration or visibility model, and keeps the statistics on one page.
- [#1750](https://github.com/clentfort/adameter/pull/1750) supplies the
  completed-day presets and record exclusions. The preview keeps those
  semantics.
- Two short adversarial rounds with Claude Opus and GPT-6.2 Astra drove the
  named recipient at Save, no new home-screen detour, explicit cash/estimate
  labels, and narrow-screen and mixed-mode checks.

## What the money figures mean

- **Paid** covers receipts in the chosen period, using their recorded local
  dates. Rows synthesized from earlier manual prices are not receipts.
- **Used** is an estimate based on logged changes and the known unit cost of the
  product that was used. Missing prices aren't treated as free.
- **Cloth diapers** use all-time household usage. A stash is counted once by
  product ID; both siblings can log against that same stash. Separate IDs are
  separate records, even for the same display name, so existing duplicates are
  not silently combined. The disposable comparison is weighted by diaper count
  over known household purchase prices. Potty hits are not credited toward cloth
  payback.

The preview writes to the existing tables with the existing row shape. Taking a
product out of use hides it from new entries, not from past costs. Moving a
purchase to another product changes the estimated price of both, but not what
was paid in total.

Preview screens load on demand. A device that hasn't downloaded a preview screen
and opens it offline can still use the cached classic screen.

## Reference phones

The primary phones are the Google Pixel 7a and Pixel 8a.
`tests/care-layout-pixel.spec.ts` checks both: the diaper dialog has to fit
below Chrome's address bar without scrolling, and the child and Save have to
stay in view while the keyboard is open. It also checks the yellow header in
dark mode, the split diaper icon, and the side-by-side pump timers. Also check
320 px with text at 130%.

In a fresh seeded preview, switch from Lotta to Emil to try the household
activity jump while Lotta's demo bottle is running. Stop it to see the last-feed
recap instead. The crowded case uses five simultaneous bottles in the Pixel
test.
