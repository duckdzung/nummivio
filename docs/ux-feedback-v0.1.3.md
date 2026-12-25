# Nummivio v0.1.3 — owner feedback and interaction acceptance

**Status: v0.1.3 test release authorized by the owner on 25/12/2026.** The owner reviewed the local previews and explicitly requested the APK build after the final icon refinements. Historical sections below record earlier iterations; the most recent decisions supersede them. The earlier v0.1.2 APK is a separate previous iteration.

## Owner feedback

- A less cluttered, less AI-generated-looking app: sparse meaningful hierarchy, no oversized repeated cards, clear amounts and Vietnamese labels, visible notes and date.
- Selected icon system: Phosphor regular for actions/navigation, duotone with restrained category accents, coherent light/dark palettes. New wallet icons are user-selectable independently of wallet type. Existing valid explicit icons remain honored. Keep the approved Nummivio logo.
- Bottom bar: four destinations (Sổ, Ví, Báo cáo, Kế hoạch) and a centered **Ghi khoản** action. No FAB or extra add dock; the latter was explicitly rejected.
- Primary tabs support intentional horizontal swipes without stealing vertical scrolling, calendar month gestures, inputs, nested flows, or edge system Back.
- Tap a transaction to read its detail; explicit Sửa to edit. Keep origin/context on return. Destructive Xóa is a secondary overflow action with an app-owned confirmation, not a prominent bottom form row.
- Calendar/date picker modeled on established library behavior: selected date distinct from browsed month, month swipe/arrows, header jump to year/month, today distinct, Monday-first locale, explicit confirm/cancel, preserve source context and constrain bounds. Ledger calendar selects days immediately; add inherits selected date.
- Built-in money keypad reused for all VND monetary values (transaction, adjustment, wallet opening balance, recurring, budget, goal, contribution), explicit amount activation only; editing and viewing do not automatically open keypad; closing it restores fields; text inputs retain OS IME.
- All app-authored dialogs shared and themed. Only required OS biometric/file/share/permission interactions remain native. Reduce Motion respected; accordions, modal layers and tab transitions preserve state. Success feedback after actual mutation only, transient and accessible; errors remain actionable.
- Removed tags from the user-facing app, including settings, transaction rows/details/editor and filters. Keep old persisted tag associations, CSV and JSON compatibility; never delete historical data solely because feature UI is removed.
- Budget supports a nonempty set of categories with **one shared limit**. Parent scope includes descendants and historical direct entries exactly once; transfers excluded. Exact category duplicates in a month cannot be allocated twice; existing parent/child budgets may intentionally overlap but aggregate headline must not mislead. Edit membership without changing budget identity or losing history.
- Reports prioritize explicit period, net income less expense, paired bars on a common zero baseline, ranked category bars with exact VND and share; show root only per comparison rather than adding parents and children twice, offer meaningful detail on tap. No decorative made-up charts.

## References (behavior and visualization, not visual copying)

- [Wix React Native Calendars](https://wix.github.io/react-native-calendars/docs/Components/Calendar), [Paper Dates](https://web-ridge.github.io/react-native-paper-dates/guide/date-picker/single-date-picker), [React Native DateTimePicker](https://github.com/react-native-datetimepicker/datetimepicker).
- [React Native AccessibilityInfo](https://reactnative.dev/docs/accessibilityinfo), [Android Snackbar](https://developer.android.com/develop/ui/compose/components/snackbar).
- [Phosphor Core pinned revision](https://github.com/phosphor-icons/core/tree/2b75f3ad12b420c9504ef05df8d2564a28f8500e/assets), MIT licensed earlier visual trial; replaced by the Clarity Soft Ink runtime in the final candidate.
- [NN/g chart choice](https://www.nngroup.com/articles/choosing-chart-types/), [Apple HIG Charts](https://developer.apple.com/design/human-interface-guidelines/charts), [YNAB Spending Breakdown](https://support.ynab.com/en_us/spending-breakdown-H1H7YxmD0), [Monarch Cash Flow](https://help.monarch.com/hc/en-us/articles/20504904768020-Cash-Flow).
- FastMoni user recording: behavioral reference only; Nummivio's design identity stays original.

## Final visual refinement

After screenshot review the owner asked for a genuinely minimal visual style and no redundant visible descriptions on obvious icons. The navigation is icon-only with an accessible name and selected indicator; the center add action is visually distinct. Use one hero amount per relevant screen, lighter weights, fewer rules and metadata only when it adds meaning. Keep transaction notes, actual amounts, category names, wallet and dates. Budget overlap is indicated compactly with accessible explanation; report percentages do not repeat the section meaning. The demo badge replaces the repeated demo footer; transient snackbar is above persistent controls and does not reserve permanent blank space or resize the list.

## Restore approved Clarity 02 identity

The owner noted the original diverse asset kit was almost absent from the minimalist rebuild. Use the existing Clarity 02 geometry and palette rather than invent new art: original wordmark + onboarding vignette on comfortable authentication screens, small mark and clipped Contours on the Sổ balance, wallet-stack vignette on the populated wallet hero when room permits, Ledger motionless motif on report hero and Rings on goal progress. The original scene assets appear in real empty, loading, offline/error, security, privacy and milestone states; avoid artificial delays, decorative row noise and empty-state art over populated records. Keep Phosphor A icon choices, icon-only bottom navigation and the refined information hierarchy. Assets shrink or hide on constrained screen sizes/large type, never at the expense of data legibility or interaction.

## Device acceptance checklist

Verify ordinary-sized and small phones, larger text, Light/Dark, native keyboard and Back / gestures. In demo, use only synthetic data, no outbound network, no real persistence. A web surrogate and mounted component tests are useful regressions but are **not** Android/iOS physical device acceptance. Verify exact source snapshot before screenshot review, and do not call an APK production ready on the basis of a successful compilation or data tests.

## Editorial Ledger — visual direction approved 25/12/2026

- A shared editorial masthead: original Nummivio wordmark for the ledger, dual-arch mark and compact heading for the other primary destinations.
- Populated surfaces put financial values first. Remove small cropped contours, ledger and rings, and the wallet sticker. Home and reporting share a two-column cash-flow comparison with a common zero baseline and exact VND labels; current wallet balance remains distinct from period/filter totals.
- Section tabs use a visible ink underline, with accessible selection and 48 dp targets. Icon-only bottom navigation retains its ink selection indicator and central add action.
- Center the original Clarity 02 full illustrations on onboarding and genuinely empty or achieved states. Never shrink them into decorative status icons; compact screens/IME preserve field access. Keep the empty-plan action in the empty-state composition.
- Preserve all transaction, keypad, calendar, wallet and budget behaviors. Regression uses purely fictional data: a regrouped shared budget counts 35,000 + 25,000 = 60,000 VND once; editing the first to 45,000 yields 70,000, deleting it yields 25,000.
- Android and iOS native behavior still requires a device pass. This candidate remains local pending the owner's review of running web screenshots and explicit approval to publish an APK.

### Review follow-up
- Ledger filter is always available beside search, independent of search mode. The profile icon is distinct, active filters have a marked state and one clear action.
- Trial a stronger balance focal panel on the ledger only, using the original Clarity 02 pistachio and a larger amount. The new typeface is a web-only trial pending separate review (Plus Jakarta Sans by Tokotype, SIL OFL, verified Vietnamese glyphs and VND symbol). No native font or other primary screen is changed in this iteration.

### Manrope and full UI self-review (25/12/2026)
- Owner selected Manrope (sample 01). Bundle OFL static weights 400/500/600/700 through Expo Font; the shared typography wrappers cover Text and TextInput, including modal content and keypad. Keep system fallback if asset loading fails. The trial Jakarta font is not bundled.
- Remove the large green balance card; center the real balance as the clear visual focal point. Keep the original mark, palette, icon set and illustrations in meaningful contexts. No fake financial graph.
- Ledger filter in the header beside search. Monthly date selector and icon calendar/list toggle replace the separate text tabs. Calendar mode shows the calendar immediately, compact actual week count and dated transactions; Back and horizontal month swipe preserve browse/select semantics.
- Transaction rows show note + leaf category on the left, amount + wallet on the right; the full two-level path remains in detail, editing, search and accessibility labels. 
- Consistent anchored primary actions in budget/goal/profile/category/recurring forms, and prevent incomplete submissions. Wallet icon picker uses icon-only tiles with accessible labels; report percentage remains single-line at enlarged text. Clear stale toast when switching ledger view.
- Demo tests 19/19; TypeScript and web walkthroughs passed at light/dark 390×844, dark 360×690, and simulated 130% text. Native Android JS export bundles all four font assets; no installable build or physical device test yet. The owner requested screenshots before an APK or push.

### UX research follow-through (25/12/2026)
Source review used NN/g heuristic/form guidance, Apple toolbar/chart guidance, Material date picker, and documented FastMoni/Monefy/Money Manager workflows. The read-only demo audit reproduced hidden toolbar on scroll, a false-negative cross-month query, arbitrary past-date default, and undisclosed active filter selections. The local build now:
- Keeps only the ledger toolbar pinned; the data hero and list scroll. Search is its own compact state, queries all history by default, offers explicit all/month/year scopes, and preserves search state on detail return and ledger scroll/filter on exit.
- Shows active category/wallet/type chips with independent removal and clear-all; actual summary scope is labeled. Search keyword stays intact when clearing search filters.
- Starts generic new entry today even when browsing an older month. Only the calendar-selected date can prefill another day. Browsing a month without a selected day does not silently choose the latest transaction.
- Gives note a persistent label, puts category before wallet/date, and explains missing required inputs in a single short message. Save remains anchored; no extra inputs or new decorative assets.
- Checked 20/20 demo tests, explicit all/month/year matching, toolbar after scroll, scroll restoration, exact date examples, filter chips, and search clear-hit-target separation. Full UI flow and three viewports pass; native Android JS export only, no APK or physical device test.

## Final icon refinement — Clarity Soft Ink
- Refine the original Nummivio vector family into 105 consistent rounded line glyphs, same 24-unit grid and 1.65-unit optical stroke. Use only one family in the runtime, ink unless a UI state explicitly requires another color, no mixed duotone/emoji. Refined ledger, wallet, reports, plan, calendar, filter, profile, coffee, food, market, shopping, car, ticket, cash and e-wallet, and the number-pad backspace. Preserve stored icon IDs and accessible names.
- Original logo, illustrations, Manrope and all audited UX behavior remain. Owner explicitly requested the v0.1.3 APK build after this change. No claim of physical device verification.
