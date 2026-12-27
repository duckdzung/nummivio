# Nummivio UI/UX audit

Audit date: 27 December 2026. Source: commit `3a2108c`. Sections 1 to 11 describe that commit and are unchanged. The work done since is recorded in [section 12](#12-implementation-status).

**How to read the evidence.** The app was exercised as a web build of the same React Native source, because no iOS or Android simulator was available. Each finding states how it was checked:

| Status | Meaning |
| --- | --- |
| **Verified (web build)** | Reproduced by running the app's own code in Chromium. Live-account states used a mocked API whose error text was copied from the backend source. |
| **Verified (computed)** | Contrast ratio calculated from the theme values. |
| **Source only** | Read in code, not reproduced. |
| **Needs device** | Must be confirmed on iOS or Android. |

Screenshots are named relative to `/tmp/nummivio-ux-audit/evidence/`. They are kept outside Git as `AGENTS.md` requires. That folder is temporary, so each finding also has reproduction steps or a source reference.

**Severity.** P0: blocks the core job, or corrupts or exposes data. P1: loses user input, or leaves a user stuck or misinformed in a main journey. P2: clear friction, an accessibility failure, or misleading behavior with a workaround. P3: polish or consistency.

**Effort.** S: a local change in one or two files. M: a shared component or several screens. L: a new flow, or coordinated mobile and backend work.

---

## 1. Executive summary

Nummivio has a sound base: a calm visual identity, quick entry for returning users, exact money handling, consistent sheets and confirmations, and a coherent dark mode. An ordinary expense takes **six taps** from the ledger, including the save. No P0 issue was found, and no runtime exception occurred in the walkthrough of 64 states at eight configurations.

The weaknesses are concentrated where something is missing or goes wrong:

1. **The entry form does not say why it cannot be saved.** The code computes the reason and never shows it (NUM-01). Choosing a category group looks complete but still blocks saving (NUM-02). A new account hits the same wall because it has no wallet (NUM-03).
2. **Drafts can be lost.** With app lock on, leaving the app discards an unsaved transaction (NUM-04). An expired session does the same and gives no explanation (NUM-05).
3. **Raw English server messages reach Vietnamese users**, including on a wrong password (NUM-06).
4. **With enlarged text, the new-expense form is titled "Điều chỉnh số dư"** (Adjust balance), which describes a different operation (NUM-07).

These seven P1 findings should be fixed first. All are small or medium changes, and none needs a visual redesign.

**Overall score: 67/100.** The happy path is good; error, first-use and recovery states hold the score down.

---

## 2. Page inventory

There is no router. `mobile/App.tsx` holds navigation state for four tabs, with overlays for settings, transaction detail and the editor. There are no user roles or role-restricted pages. Variants are: signed out, demo, live account, locked, and Android production build with the updater.

| Area | Screens and layers | Source | Reviewed |
| --- | --- | --- | --- |
| Signed out | Login, register, invite registration, reset request, reset code | `mobile/src/screens/Core.tsx:25` | Yes, development and production bundles |
| Ledger (Sổ) | List, calendar, month picker, filter, category filter, search, search period | `mobile/src/screens/Core.tsx:222` | Yes |
| Transaction | Detail, delete confirmation, edit | `mobile/src/TransactionDetail.tsx`, `mobile/src/TransactionEditor.tsx` | Yes |
| New entry | Expense, income, transfer, category sheet, wallet sheet, date, discard confirmation | `mobile/src/TransactionEditor.tsx` | Yes |
| Wallets (Ví) | List, detail, menu, create, edit, type, icon, adjust, archive | `mobile/src/screens/Core.tsx:330`, `mobile/src/WalletEditor.tsx` | Yes; archive confirmed in source only |
| Reports (Báo cáo) | By category, wallet and day; month/year; wallet filter; child category; transactions | `mobile/src/screens/Features.tsx:341` | Yes |
| Plan (Kế hoạch) | Budgets, budget detail and transactions, budget form; goals, goal detail, contribution, goal form, icon picker | `mobile/src/screens/Features.tsx:155` | Yes |
| Settings | Account, profile, categories, category form, recurring list, detail and form | `mobile/src/screens/Features.tsx:440` | Yes |
| Data | CSV menu, CSV import, JSON backup menu | `mobile/src/screens/Features.tsx:612` | Menus and CSV header error; file pickers and sharing not possible here |
| App lock | Toggle, locked screen, unlock | `mobile/src/AppLock.tsx` | Yes, with simulated biometric success |
| App update | Android update prompt | `mobile/src/AppUpdate.tsx` | Source only |
| Global states | Boot, first load, load failure, stale-data banner, toast, demo sheet, exit confirmation | `mobile/App.tsx:60` | Yes |

---

## 3. User journey analysis

| Journey | Result | Main friction |
| --- | --- | --- |
| Try the demo | Works, clearly labelled as temporary | None significant |
| Register | Works when input is valid | Password rule hidden (NUM-08); English errors (NUM-06) |
| First expense on a new account | **Stalls** | No wallet, no explanation, and the ledger says "Chạm + để ghi khoản" (NUM-03) |
| Record a routine expense | Works in six taps using a recent category | Quick categories change after a tap (NUM-28) |
| Record with a manual category | **Can stall** | Group selection looks finished (NUM-02) |
| Check another app mid-entry | **Draft lost** if app lock is on | NUM-04 |
| Session expires while saving | **Draft lost**, unexplained return to login | NUM-05 |
| Save while offline | Works well: Vietnamese message, draft kept, retry succeeds | Server-side rejections appear in English (NUM-06) |
| Transfer between wallets | Works; correctly says it is not income or expense | None significant |
| Adjust a wallet balance | Works | Current and resulting balance not shown (NUM-12) |
| Review one wallet and add an entry to it | Must leave the wallet first | No add action in wallet detail (NUM-11) |
| Find a past transaction | Works, ignores Vietnamese accents | Ledger filter carries into search (NUM-24) |
| Understand the month | Partly | Reports omit the difference between income and expense (NUM-22) |
| Set a budget | Works; missing fields are explained | None significant |
| Create a goal | Works | Deadline defaults to today (NUM-14) |
| Correct a goal contribution | Only by deleting and re-adding | Tapping a row asks to delete it (NUM-13) |
| Import transactions | Works only for Nummivio-format files | Requires internal column names and UUIDs (NUM-16) |
| Delete account | Works; clear warning and confirmation | None significant |

### Heuristic summary

| Nielsen heuristic | Assessment |
| --- | --- |
| Visibility of system status | Good for save progress, offline and stale data. Weak for disabled Save and session expiry. |
| Match with the real world | Good Vietnamese finance vocabulary. Broken by English errors, UUIDs and time zone codes. |
| User control and freedom | Discard confirmation is good. Draft loss is the main failure. |
| Consistency and standards | Mostly good. A forward chevron that deletes breaks the convention. |
| Error prevention | Strong on money and duplicate submission. Weak on group selection and goal dates. |
| Recognition over recall | Icon-only navigation combined with untitled Reports and Plan screens weakens orientation. |
| Flexibility and efficiency | Recent categories, the calculator and calendar backdating are useful. |
| Minimalist design | Strong. Some necessary explanations were removed along with the redundant ones. |
| Error recovery | Weak outside network failures. |
| Help | Little is needed; an inline reason at the point of failure matters more than help pages. |

---

## 4. Overall score

# 67 / 100

Expert judgement weighted by importance to a daily money tracker. It is not a usability-test result.

## 5. Category scores

| Category | Weight | Score | Rationale |
| --- | ---: | ---: | --- |
| Visual design | 15 | 78 | Clear identity, strong balance hierarchy, coherent dark mode. Loses points for the donut overlap and repeated day cards. |
| Usability and journeys | 25 | 68 | Fast core entry and good confirmations. First use, category groups and draft loss are serious gaps. |
| States and error handling | 15 | 55 | Loading, empty, offline and stale states exist. Reasons are hidden and errors are often untranslated. |
| Accessibility | 15 | 66 | Named controls, reduced motion, alerts and adequate text contrast. Weak borders, missing headings, English labels and a wrong title at large text. |
| Responsive behavior | 10 | 72 | No horizontal overflow from 320 to 1920. Large widths simply stretch. |
| Design system | 10 | 58 | Good color tokens. No spacing, radius or type tokens, and many duplicated components. |
| UX performance | 10 | 68 | No layout shift recorded in the tested loads. Every save downloads the full history again. |

---

## 6. Detailed findings

### 6.1 Transaction entry

#### NUM-01: Save is disabled without a reason
- **Affected:** New and edit transaction
- **Source:** `mobile/src/TransactionEditor.tsx:69`, `:70`, `:115`
- **Evidence:** `j-B-disabled-no-reason.png`, `j-D-calc-pending.png`. Tap +, enter 5.000, close the keypad.
- **Current:** The code builds messages such as "Chọn danh mục để lưu." but uses them only to disable Save. The user sees a faded tick. An unfinished calculation is also blocked silently.
- **Expected:** The single next requirement is visible. `docs/ux-feedback-v0.1.3.md:65` already asks for this.
- **Impact:** Users must guess what is wrong in the most-used flow.
- **Solution:** Show `missing` as one short line near the amount once an amount has been entered. Better still, keep Save pressable and have it open or focus the missing field.
- **Severity:** P1. **Effort:** S. **Status:** Verified (web build)

#### NUM-02: Choosing a category group looks finished but cannot be saved
- **Affected:** Category sheet in the transaction editor
- **Source:** `mobile/src/CategorySheet.tsx:25`; `mobile/src/TransactionEditor.tsx:69`, `:132`
- **Evidence:** `j-C-group-selected-disabled.png`. Enter an amount, open the category row, tap "Ăn uống".
- **Current:** The sheet closes and "Ăn uống" is highlighted as chosen, but Save stays disabled until a child chip is tapped.
- **Expected:** A group is either a valid choice or clearly an intermediate step.
- **Impact:** A false sense of completion, made worse by NUM-01.
- **Solution:** Keep the sheet open and expand the group to its children, as the sheet already does without `onGroupSelect`. This keeps the rule that only child categories are recorded.
- **Severity:** P1. **Effort:** S. **Status:** Verified (web build)

#### NUM-04: App lock discards an unsaved transaction
- **Affected:** Any open form when app lock is enabled
- **Source:** `mobile/src/AppLock.tsx:35`, `:51`, `:55`
- **Evidence:** `live-40-locked.png`, `live-40-after-unlock.png`. Enable the lock, enter 75.000 from the Ví tab, background the app, return and unlock.
- **Current:** The locked screen replaces the whole app, which unmounts it. After unlocking, the editor is closed, the amount is gone and the user is back on Sổ.
- **Expected:** The locked screen hides the content, and unlocking restores the same place and draft.
- **Impact:** Switching to a banking app to check an amount is a natural action during entry, and it destroys the input.
- **Solution:** Keep the app mounted behind an opaque lock layer that is hidden from touch and assistive technology, and close or cover open modals. Check that nothing private is visible in the app switcher.
- **Severity:** P1. **Effort:** M. **Status:** Verified (web build, simulated background event and biometric success). Needs device.

#### NUM-05: Session expiry loses the draft and gives no explanation
- **Affected:** Any authenticated action
- **Source:** `mobile/src/api.ts:133` (`request`, session renewal); `mobile/App.tsx:97`–`:99`
- **Evidence:** `live-18-session-expired.png`. Fill in an expense, then have both the request and the token refresh return 401.
- **Current:** The app switches to a blank login form. The message "Phiên đăng nhập đã hết hạn." is thrown to a screen that no longer exists.
- **Expected:** Login explains what happened, and the draft can be recovered.
- **Impact:** It looks like a crash, and the user cannot tell whether the expense was saved.
- **Solution:** Pass an expiry reason to `sessionMessage`, which Auth already displays. Then keep the draft in memory for the same user ID and restore it after login. Reuse its `clientRequestId` to prevent a duplicate.
- **Severity:** P1. **Effort:** S for the message, M for draft recovery. **Status:** Verified (web build, mocked API)

#### NUM-07: Wrong title on new transactions with enlarged text
- **Affected:** New expense, income and transfer
- **Source:** `mobile/src/TransactionEditor.tsx:24`, `:116`, `:118`
- **Evidence:** `text1.3-04-editor.png`, `text2-04-editor.png`. Set the font scale to 1.3 or higher and tap +. Dividing screen width by font scale to get less than 300 triggers it too.
- **Current:** The stacked header shows "Điều chỉnh số dư" for every new transaction, above the Chi/Thu/Chuyển control.
- **Expected:** "Ghi khoản" for normal entries, and "Điều chỉnh số dư" only for adjustments.
- **Impact:** People who need larger text are told they are performing a different financial operation.
- **Solution:** Choose the title from `kind`, not from the layout. Add a test at font scale 1.3.
- **Severity:** P1. **Effort:** S. **Status:** Verified (web build, simulated font scale). Needs device.

#### NUM-28: Quick categories are replaced after one tap
- **Affected:** Quick category chips
- **Source:** `mobile/src/TransactionEditor.tsx:63`
- **Evidence:** `j-E-chips-after.png`. Tap "Gửi xe".
- **Current:** Cà phê, Gửi xe, Ăn ngoài and Đi chợ become Gửi xe and Xăng xe.
- **Expected:** Recent choices stay in place while the user corrects a tap.
- **Impact:** A mistaken tap requires the full category sheet to undo.
- **Solution:** Keep the recent chips when the choice came from them. Show sibling categories only after a choice from the sheet.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-29: Unreachable options panel in the editor
- **Affected:** Transaction editor
- **Source:** `mobile/src/TransactionEditor.tsx:97`–`:100`, `:136`–`:138`
- **Evidence:** No code calls `show("options")`. Deletion happens in Transaction detail.
- **Current:** A second, unused delete flow is maintained.
- **Expected:** One delete flow.
- **Impact:** None for users today, but the two flows can drift apart.
- **Solution:** Remove it after confirming that no test depends on it.
- **Severity:** P3. **Effort:** S. **Status:** Source only

### 6.2 Sign-in and first use

#### NUM-03: A new account is directed into a form it cannot save
- **Affected:** Empty ledger and editor on a new live account
- **Source:** `mobile/src/screens/Core.tsx:317` (empty state); `mobile/src/TransactionEditor.tsx:69`; `backend/src/main/java/com/nummivio/infrastructure/JdbcAccounts.java:59` (creates categories only)
- **Evidence:** `live-12-new-ledger.png`, `live-31-new-editor-cat.png`, `live-31-new-wallet-pick.png`
- **Current:** The ledger says "Chạm + để ghi khoản." The form opens with "Chọn ví", but no wallet exists and Save is disabled without a reason. The wallet sheet does offer "Tạo ví mới".
- **Expected:** The first step is to create a wallet, or one is ready to use.
- **Impact:** The first attempt at the app's main job stalls.
- **Solution:** With no wallets, use the existing empty-state pattern: "Tạo ví để bắt đầu ghi khoản" with a "Tạo ví" button. After creation, continue to the entry form. Creating a default "Tiền mặt" wallet at registration is an alternative, but that is a product and backend decision.
- **Severity:** P1. **Effort:** S. **Status:** Verified (web build, mocked empty account)

#### NUM-06: Raw English server errors are shown to users
- **Affected:** Login, register, password reset, transaction save and delete, wallet and category forms, wallet archive, first load, reports, plan
- **Source:** Bypass the translator: `mobile/src/screens/Core.tsx:57`, `:128`, `:335`; `mobile/src/TransactionEditor.tsx:95`, `:99`; `mobile/src/TransactionDetail.tsx:20`; `mobile/src/WalletEditor.tsx:44`; `mobile/src/CategoryEditor.tsx:40`; `mobile/App.tsx:31`. Incomplete translator: `mobile/src/secondary.tsx:47`–`:64`. Origin: `backend/src/main/java/com/nummivio/delivery/Errors.java:16`
- **Evidence:** `live-01-login-wrong.png`, `live-04-register-duplicate.png`, `live-05-recovery-bad.png`, `live-15-save-400.png`, `live-32-reports-403.png`
- **Current:** Users see "Invalid credentials", "Invalid input", "Conflicting or invalid record", "Invalid or expired reset code", "Forbidden" and "Too many requests".
- **Expected:** Short Vietnamese text with a next step, for example "Email hoặc mật khẩu không đúng."
- **Impact:** The messages appear exactly when users need help. A duplicate email is unidentifiable.
- **Solution:** Route all errors through one translator with context, such as login or register. Never show an unknown server string; use a Vietnamese fallback. Stable backend error codes would be a sturdier second step.
- **Severity:** P1. **Effort:** M. **Status:** Verified (web build, mocked responses using backend text)

#### NUM-08: Password rules are hidden and the password cannot be checked
- **Affected:** Register and password reset
- **Source:** `mobile/src/screens/Core.tsx:87`, `:151`, `:158`; `backend/src/main/java/com/nummivio/delivery/AccountApi.java:25`; `backend/src/main/java/com/nummivio/delivery/RecoveryApi.java:22`
- **Evidence:** `live-04-register-short.png`. Register with the password "123".
- **Current:** The server requires at least 8 characters. The form neither says so nor checks, and it returns "Invalid input". There is no show-password control. The invite code is masked as well.
- **Expected:** The rule is visible before submission and any error names the password field.
- **Impact:** Avoidable failure during registration and reset.
- **Solution:** Add "Ít nhất 8 ký tự" beneath the field, validate locally, and add a labelled show/hide button. Show the invite code as plain text unless there is a specific reason to mask it.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build, mocked response)

### 6.3 Ledger and search

#### NUM-24: Search inherits the ledger filter
- **Affected:** Ledger search
- **Source:** `mobile/src/screens/Core.tsx:244`
- **Evidence:** `j-Q-search-inherits-filter.png`. Filter the ledger by income, open search, type "cà phê".
- **Current:** Zero results, although matching expenses exist. A removable "Khoản thu" chip and the hint to clear filters are shown.
- **Expected:** A new search across "Tất cả thời gian" starts unfiltered, or offers to search without the filter.
- **Impact:** Users may conclude that a transaction is missing.
- **Solution:** Start with blank filters, or add a "Bỏ bộ lọc" button to the empty result.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-25: Saving scrolls the balance partly out of view
- **Affected:** Ledger after a new entry
- **Source:** `mobile/src/screens/Core.tsx:261`–`:268`
- **Evidence:** `j-A-saved-toast.png`, `j-T-planned-ledger.png`
- **Current:** The list always scrolls to the saved row, even when it was already visible. This cuts through the large balance.
- **Expected:** The balance stays whole when the new row is already on screen.
- **Impact:** The updated balance, a key confirmation, is clipped.
- **Solution:** Scroll only if the row is outside the visible area.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build). Needs device.

#### NUM-26: Each day is a separate card
- **Affected:** Ledger and wallet detail
- **Source:** `mobile/src/TransactionRows.tsx:14`, `:29`–`:33`
- **Evidence:** `390-light-04-ledger.png`. About five transactions fit on a 390×844 screen.
- **Current:** Every day has its own filled, rounded container and a gap, even for a single row.
- **Expected:** The flat, scannable list described in `docs/ux-redesign-v2.md`.
- **Impact:** Less history is visible and the page is visually busier.
- **Solution:** Use a day heading, plain rows and a thin divider. Test with real users' data before changing, as this is partly a preference.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

### 6.4 Wallets

#### NUM-11: No way to add a transaction from wallet detail
- **Affected:** Wallet detail
- **Source:** `mobile/App.tsx:27`, `:79`, `:81`
- **Evidence:** `390-light-27-wallet-detail.png`. Open "Tiền mặt".
- **Current:** The bottom bar is hidden, so there is no + button. The code that would preselect this wallet can never run from here. The menu offers only transfer and adjustment.
- **Expected:** Adding an entry to the wallet being viewed is available in place.
- **Impact:** Extra navigation, plus the wallet must be chosen again.
- **Solution:** Add a "Ghi khoản" action to wallet detail and pass the wallet ID.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

#### NUM-12: Balance adjustment does not show the balance
- **Affected:** Điều chỉnh số dư
- **Source:** `mobile/src/TransactionEditor.tsx:114`–`:127`
- **Evidence:** `390-light-30-wallet-adjust.png`
- **Current:** The form asks for an increase or decrease but shows neither the current nor the resulting balance.
- **Expected:** Both are visible, while keeping the approved "chênh lệch +/−" model.
- **Impact:** Users must remember the balance and subtract mentally. A mistake changes their wallet.
- **Solution:** Add one line: "Hiện có 458.000 ₫ → Sau điều chỉnh 508.000 ₫".
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

### 6.5 Reports

#### NUM-09: The donut total touches and overlaps the ring
- **Affected:** Reports by category and wallet
- **Source:** `mobile/src/ReportVisualization.tsx:57`–`:60`
- **Evidence:** `j-M-donut.png`, `390-light-41-report-income.png`
- **Current:** At 390 px, "12.500.000 ₫" measures 108.5 px inside a 105.6 px opening. The text limit is 72% of the chart, while the opening is only 58%.
- **Expected:** The total fits with clear space around it.
- **Impact:** The report's most important number is harder to read, and larger sums are worse.
- **Solution:** Put the total above the chart, or limit the text to about 50% of the chart width and thin the ring. Placing it above is safer with large text.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build). Native text shrinking respects the same 72% limit, so check on a device.

#### NUM-10: Reports and Plan have no page title
- **Affected:** Báo cáo and Kế hoạch root screens
- **Source:** `mobile/src/secondary.tsx:179`; `mobile/src/screens/Features.tsx:181`, `:366`
- **Evidence:** `390-light-34-reports.png`, `390-light-42-plan-budget.png`. No heading is exposed on either screen, nor in the new-entry form.
- **Current:** A custom header replaces the supplied title, and the bottom navigation has icons only.
- **Expected:** Each root screen is identified. `docs/ux-clarity-02.md:18` requires page titles to explain the destination.
- **Impact:** Weak orientation for new users and no heading for screen-reader navigation.
- **Solution:** Add a compact title row like the one in Ví. The icon-only navigation can stay.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

#### NUM-22: Reports omit the income and expense difference
- **Affected:** Báo cáo
- **Source:** `mobile/src/screens/Features.tsx:352`, `:366`–`:370`; unused `Cashflow` in `mobile/src/ReportVisualization.tsx:40`
- **Evidence:** `390-light-34-reports.png`
- **Current:** Users see income or expense, never both or the difference. The ledger shows both but not the difference either.
- **Expected:** `docs/ux-clarity-02.md:30` specifies income, expense and difference.
- **Impact:** "Did I spend more than I earned?" needs mental arithmetic.
- **Solution:** Confirm whether the omission is intentional. If not, add one compact line for the period above the breakdown.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-23: One failure produces two errors and two retry buttons
- **Affected:** Reports and Plan after a failed refresh
- **Source:** `mobile/App.tsx:78`; `mobile/src/screens/Features.tsx:182`, `:367`
- **Evidence:** `live-17-reports-failed.png`
- **Current:** The page and the global banner each show an error and "Thử lại".
- **Expected:** One message and one retry that reloads everything needed.
- **Impact:** It is unclear which button solves the problem.
- **Solution:** Hide the global banner when the active page shows its own load error, and make that retry refresh both.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build, mocked failure)

### 6.6 Budgets and goals

#### NUM-13: Tapping a contribution asks to delete it
- **Affected:** Goal detail, contribution history
- **Source:** `mobile/src/screens/Features.tsx:224`–`:225`
- **Evidence:** `j-H-contribution-tap.png`. Open "Chuyến đi Đà Lạt" and tap the 09/12/2026 row.
- **Current:** The row has a forward chevron, like rows that open details, but opens "Xóa khoản góp 650.000 ₫?". Contributions cannot be edited.
- **Expected:** A chevron leads to details; deletion is an explicit action.
- **Impact:** Surprising, and correcting a typo requires deleting the record. The confirmation prevents immediate loss.
- **Solution:** Replace the chevron with a labelled trash button. Add editing later if the API supports it.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

#### NUM-14: New goals are due today by default
- **Affected:** New goal form
- **Source:** `mobile/src/screens/Features.tsx:285`
- **Evidence:** `j-G-goal-due-today.png`
- **Current:** A 5.000.000 ₫ goal can be saved with today's date without the user ever choosing one.
- **Expected:** The deadline is chosen deliberately.
- **Impact:** Goals are created already due, and the plan data is misleading.
- **Solution:** Leave the date empty and require a choice, using the reason line this form already has.
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

#### NUM-15: Goal icons have English labels, and the choice is not shown in the list
- **Affected:** Goal icon picker and goal list
- **Source:** `mobile/src/screens/Features.tsx:187`, `:320`
- **Evidence:** `j-W-goal-icons.png`
- **Current:** Accessible names are "Biểu tượng travel", "Biểu tượng housing" and so on. The list always shows the default goal icon.
- **Expected:** Vietnamese names, and the chosen icon appears in the list.
- **Impact:** Mixed-language speech for screen-reader users; the setting appears to do nothing.
- **Solution:** Add a Vietnamese label map and pass `g.icon` to the row.
- **Severity:** P2. **Effort:** S. **Status:** Labels verified (web build); list behavior source only

### 6.7 Settings and data

#### NUM-16: CSV import only accepts Nummivio's internal format
- **Affected:** Nhập giao dịch CSV
- **Source:** `mobile/src/screens/Features.tsx:588`, `:595`, `:603`, `:648`
- **Evidence:** `live-41-csv-error.png`. Paste a file with the columns Ngày, Danh mục, Số tiền.
- **Current:** The file is rejected with a list of technical columns. Rows need UUIDs for the transaction, wallet and category.
- **Expected:** Either the feature is described as re-importing a Nummivio export, or it accepts ordinary spreadsheets.
- **Impact:** People moving from a bank export or spreadsheet cannot use it.
- **Solution:** First, rename it "Nhập lại tệp Nummivio" and offer a sample. Later, consider column mapping with wallet and category names.
- **Severity:** P2. **Effort:** S for wording, L for mapping. **Status:** Verified (web build, pasted text)

#### NUM-17: Time zone is typed by hand, and its error appears far away
- **Affected:** Sửa hồ sơ
- **Source:** `mobile/src/screens/Features.tsx:453`–`:459`
- **Evidence:** `j-P-timezone.png`. Enter "Hà Nội" and save.
- **Current:** Users must know a code such as `Asia/Ho_Chi_Minh`. The error appears beside Save, not the field.
- **Expected:** A selectable list, or detection from the device.
- **Impact:** Technical input that most users cannot verify.
- **Solution:** Use the existing selection sheet with a few common zones and "Dùng múi giờ thiết bị".
- **Severity:** P2. **Effort:** S. **Status:** Verified (web build)

#### NUM-27: An extra sheet sits before editing categories and recurring rules
- **Affected:** Danh mục and Giao dịch định kỳ
- **Source:** `mobile/src/screens/Features.tsx:488`, `:504`
- **Evidence:** `390-light-56-category-detail.png`, `390-light-59-recurring-detail.png`
- **Current:** A row opens a summary sheet whose only action is Edit.
- **Expected:** A row opens the form directly unless the sheet adds real value.
- **Impact:** One extra tap on each edit.
- **Solution:** Open the category form directly. For recurring rules, keep the sheet only if it gains a direct pause/resume action.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

### 6.8 Shared components

#### NUM-18: Input borders are too faint
- **Affected:** Text fields and bordered controls
- **Source:** `mobile/src/theme.tsx:14`; `mobile/src/components.tsx:65`–`:67`
- **Evidence:** Border against background: **1.37:1** in light and **2.33:1** in dark. `live-01-login.png`
- **Current:** The border is the only visible edge of an empty input.
- **Expected:** At least 3:1 (WCAG 1.4.11).
- **Impact:** People with low vision may not find the fields.
- **Solution:** Add a separate `controlBorder` token at 3:1 or more. Keep the current soft color for decorative dividers.
- **Severity:** P2. **Effort:** S. **Status:** Verified (computed)

#### NUM-19: Chart colors do not adapt to the theme
- **Affected:** Donut chart and legend markers
- **Source:** `mobile/src/ReportVisualization.tsx:55`, `:59`, `:61`; also `:30`
- **Evidence:** The first and usually largest color is **2.68:1** on the dark background; `#B08E79` is **2.85:1** on light. Neighboring colors differ by only 1.02 to 1.98:1.
- **Current:** One hardcoded palette is used in both themes.
- **Expected:** Meaningful chart parts reach 3:1 against the background and are distinguishable.
- **Impact:** Segments are hard to match to rows. Names, amounts and percentages in the list reduce the impact.
- **Solution:** Define light and dark chart tokens within the brand hues. Keep the gaps between segments and the text list.
- **Severity:** P2. **Effort:** S. **Status:** Verified (computed)

#### NUM-20: No recovery screen after a rendering error
- **Affected:** Whole app
- **Source:** `mobile/App.tsx:96`–`:100`. No error boundary exists in `mobile/src` or `mobile/App.tsx`.
- **Evidence:** Source search. No rendering error occurred during testing.
- **Current:** An unexpected rendering error would probably leave a blank screen or close the app.
- **Expected:** A Vietnamese message with a retry action.
- **Impact:** Rare but severe, and users may fear their data is gone.
- **Solution:** Add one boundary around the signed-in app and reuse the existing error illustration. Do not log financial content.
- **Severity:** P2. **Effort:** S. **Status:** Source only

#### NUM-21: Every save downloads the full history again
- **Affected:** App start and all saves
- **Source:** `mobile/App.tsx:23` (all tabs mounted), `:29`–`:32`; `mobile/src/screens/Features.tsx:347`
- **Evidence:** One save triggered nine GET requests. With about 3,000 synthetic transactions they returned **925 KB** uncompressed. Categories were fetched three times.
- **Current:** The ledger, Reports and Plan all reload after any change, including tabs that are not visible.
- **Expected:** A save updates local data and refreshes only what changed.
- **Impact:** The payload grows with every year of use. The delay on real mobile networks was not measured.
- **Solution:** Insert the returned transaction locally, share one category and wallet source, and refresh hidden tabs when they are opened. Paginate history later.
- **Severity:** P2. **Effort:** M; L with pagination. **Status:** Request count and size verified (web build, mocked API); real-world delay needs device

#### NUM-30: Wide screens stretch the phone layout
- **Affected:** All screens from 768 px
- **Source:** `mobile/src/secondary.tsx:186`; `mobile/src/components.tsx:15`; `mobile/src/screens/Core.tsx:320`, `:348`
- **Evidence:** `768-light-42-plan-budget.png`, `1440-light-34-reports.png`
- **Current:** Rows, buttons and keypad span the full width. Labels and amounts sit far apart.
- **Expected:** Content has a readable maximum width.
- **Impact:** Limited: iPad support is off and the app is portrait. It matters mainly on Android tablets and foldables.
- **Solution:** Center content at a maximum of about 640 px. A separate desktop layout is not justified.
- **Severity:** P3. **Effort:** M. **Status:** Verified (web build)

#### NUM-31: Some controls miss the project's 48 px target
- **Affected:** Note button, keypad on short screens, calendar days on narrow screens, error retry
- **Source:** `mobile/src/TransactionEditor.tsx:124`; `mobile/src/MoneyInput.tsx:23`; `mobile/src/Calendar.tsx:38`; `mobile/App.tsx:78`
- **Evidence:** Note button 36×36; keypad keys 44 high below 700 px; calendar days about 42 wide at 320; "Thử lại" 45×44
- **Current:** Below the project's own size, but above WCAG 2.2's 24 px minimum.
- **Expected:** 48 px where space allows.
- **Impact:** Slightly more mis-taps.
- **Solution:** Remove the redundant note button from the focus order, or enlarge it, since the adjacent field does the same job. Enlarge retry. Accept narrow calendar cells at 320 px.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-32: Very small text in charts and the calendar
- **Affected:** Calendar daily amounts and day-chart labels
- **Source:** `mobile/src/Calendar.tsx:42`; `mobile/src/ReportVisualization.tsx:63`
- **Evidence:** `390-light-06-ledger-calendar.png`, `390-light-36-report-day.png`
- **Current:** Financial values are set at 10 px, and calendar amounts may shrink further to fit.
- **Expected:** At least 11–12 px, or the value is shown elsewhere.
- **Impact:** Hard to read at a glance.
- **Solution:** Use 11 px with shorter amounts, and label fewer chart days. The selected day already shows exact amounts below the calendar.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-33: Wallet selection sheets have no visible close button
- **Affected:** Wallet picker in entry and Reports
- **Source:** `mobile/src/TransactionEditor.tsx:133`; `mobile/src/screens/Features.tsx:372`
- **Evidence:** `390-light-23-add-wallet.png`, `390-light-37-report-wallet-filter.png`
- **Current:** These sheets close by choosing an item, tapping outside or using Back. Other sheets have an X.
- **Expected:** Consistent dismissal.
- **Impact:** Minor uncertainty, greater for switch-control and screen-reader users.
- **Solution:** Show the standard close button.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-34: The same concept has different names
- **Affected:** Demo exit, discard dialogs, budgets
- **Source:** `mobile/App.tsx:86`–`:87`; `mobile/src/screens/Features.tsx:444`; `mobile/src/TransactionEditor.tsx:135`; `mobile/src/LedgerUI.tsx:53`
- **Evidence:** `390-light-63-demo-sheet.png`, `390-light-53-account.png`, `390-light-25-add-discard.png`
- **Current:** "Thoát demo" and "Thoát dùng thử"; "Hủy" and "Tiếp tục sửa"; "ngân sách" and "hạn mức".
- **Expected:** One term per concept.
- **Impact:** "Hủy" is ambiguous in a dialog about discarding changes.
- **Solution:** Use "Thoát dùng thử" and "Tiếp tục sửa" throughout. Use "Ngân sách" for the section and "Hạn mức" for the amount.
- **Severity:** P3. **Effort:** S. **Status:** Verified (web build)

#### NUM-35: Deletion cannot be undone
- **Affected:** Transactions, contributions, budgets and goals
- **Source:** `mobile/src/TransactionDetail.tsx:20`; `mobile/App.tsx:70`–`:76`
- **Evidence:** `390-light-15-tx-delete.png`
- **Current:** A clear confirmation appears, then deletion is permanent.
- **Expected:** For a single transaction, a short undo period is more forgiving.
- **Impact:** Low, because confirmation already exists.
- **Solution:** Consider "Hoàn tác" in the existing toast after the higher priorities. It needs a safe restore rule that keeps the original identity.
- **Severity:** P3. **Effort:** L. **Status:** Verified (web build)

---

## 7. Accessibility findings

### Confirmed against WCAG 2.2 AA

| Finding | Criterion | Result |
| --- | --- | --- |
| NUM-18 input borders | 1.4.11 Non-text Contrast | Fails: 1.37:1 light, 2.33:1 dark |
| NUM-19 chart colors | 1.4.11 Non-text Contrast | Below 3:1 for one color per theme. The adjacent text list may satisfy the need, so treat as a risk. |
| NUM-06, NUM-08 form errors | 3.3.1 Error Identification, 3.3.3 Error Suggestion | Fails: "Invalid input" names neither the field nor the fix |
| NUM-08 password rule | 3.3.2 Labels or Instructions | Fails: a required format is not stated |
| NUM-15 icon names | 2.4.6 Headings and Labels | Fails in practice: English words inside Vietnamese labels |
| NUM-07 wrong title at large text | 2.4.6 Headings and Labels | Fails: the title describes another task |
| NUM-10 missing headings | 1.3.1, 2.4.6 | No heading exposed. Best-practice gap rather than a certain failure, as there is no visible title to mark up. |

### Checks that passed in the web build

- All normal text tokens exceed 4.5:1. The lowest measured is 5.50:1, muted text on a light surface.
- Low-contrast text was limited to disabled buttons and adjacent-month dates, which WCAG exempts.
- No unnamed controls were detected.
- All flagged targets exceed the 24 px minimum in WCAG 2.5.8.
- The filter sheet kept keyboard focus inside, closed with Escape and returned focus to its trigger.
- Errors use an alert role, and progress bars expose values.
- Reduced motion is supported in the motion components.

### Needs manual testing

- VoiceOver and TalkBack reading order, tab and switch states, sheet focus and toast announcements
- Native text scaling at 130% and 200%. The simulation kept content reachable, but some large amounts were truncated because the web build lacks native text shrinking.
- Bold Text, Increase Contrast, Switch Control and Voice Control
- Hardware keyboard focus on Android
- Whether a 3.3-second toast on iOS is long enough, since only Android uses the system's recommended duration

---

## 8. Responsive findings

| Width | Coverage | Result |
| --- | --- | --- |
| 320 | 64 states, light | No horizontal overflow. The filter wraps to a second line; the keypad covers part of the form, which scrolls. Calendar cells are about 42 px wide. |
| 375 | 64 states, dark | No layout failure found |
| 390 | 64 states, light and dark | Main reference size. The donut overlap is visible (NUM-09). |
| 768 | 64 states, light | Usable but stretched (NUM-30) |
| 1024 | 64 states, light | Automated checks only: no overflow |
| 1440 | 64 states, light | Long gaps between labels and amounts (NUM-30) |
| 1920 | 64 states, light | Automated checks only: no overflow |

A 90-character wallet name and a balance of 999.000.000.000 ₫ wrapped without breaking the list, though the wallet name took six lines (`j-R-long-wallet-list.png`). Wallet names should be limited to two lines in lists and shown in full in detail.

Phone sizes should remain the priority. Widths of 1024 and above are not current product targets, so only a maximum content width is recommended.

---

## 9. Design system recommendations

### What exists

Color tokens and the light/dark structure in `mobile/src/theme.tsx` are a good base. Typography, spacing and radius are not tokenized.

| Area | Finding |
| --- | --- |
| Corner radius | 17 distinct literal values from 2 to 28 |
| Type size | More than 20 distinct sizes, including 12 and 12.5, and nearly every whole size from 13 to 26 |
| Spacing | Mostly one-off numbers in inline styles |
| Colors outside the theme | Chart palette and flow colors in `mobile/src/ReportVisualization.tsx:30`, `:55` |

### Duplicates to merge

| Keep one | Current duplicates |
| --- | --- |
| Button | `Btn` (14 px text) and `Action` (16 px text), with different disabled opacity |
| Icon button | `IconButton`, `IconAction` |
| Segmented control | `Segment`, `Segments` |
| Page heading | `Heading` in `LedgerUI.tsx` and in `secondary.tsx`, `Title` |
| Empty state | `Empty` in `Core.tsx`, `Empty` in `secondary.tsx`, `StateArt` |
| List row | `ActionRow`, `Line` |
| Search | `SearchBox` and the inline field at `Features.tsx:475` |
| Error message | `ErrorLine`, `Notice`, inline alert text |

Apparently unused: `SectionLabel`, `Choices`, `Money`, `IconBadge`, `walletIconChoices`, `Contours`, `amountPresets`, `localDate`, and the rendered use of `Cashflow`. Confirm against tests before removing them.

### Proposed system

It keeps Manrope, the current palette, the illustrations, icon-only navigation and the center + button.

| Token | Values |
| --- | --- |
| Type | 11 caption, 13 secondary, 16 body, 18 section, 24 page title, 40 balance, 52 entry amount |
| Spacing | 4, 8, 12, 16, 20, 24, 32 |
| Radius | 8 small, 12 control, 16 sheet or group, full for pills and circles |
| Control height | 48 standard, 54 key action, 60 list row |
| Color additions | `controlBorder`, `chart1`–`chart8` per theme, `income`, `expense` |
| Content width | 640 maximum |

Rules for shared components:

- **Button:** primary, secondary, quiet and danger; default, pressed, focused, disabled and busy.
- **Field:** label, optional help, error directly beneath, and a visible focus state.
- **Disabled primary action:** always accompanied by a visible reason.
- **List row:** a chevron means navigation only. Destructive actions need an explicit icon or label.
- **Screen:** always has a title, even when it also has a custom control.
- **Errors:** one translator, one component, and never raw server text.

Move screens over as they are changed for other reasons. A single large rewrite would add regression risk for little user benefit.

---

## 10. Prioritized roadmap

No code should change until this plan is approved.

### Phase 1: Prevent dead ends and lost input

| Order | Work | Findings | Effort |
| ---: | --- | --- | --- |
| 1 | Show why Save is unavailable; make groups lead to child categories | NUM-01, NUM-02 | S |
| 2 | Correct the title at large text | NUM-07 | S |
| 3 | Guide new accounts to create a wallet | NUM-03 | S |
| 4 | Explain session expiry | NUM-05, first part | S |
| 5 | Translate all errors; state the password rule | NUM-06, NUM-08 | M |
| 6 | Keep drafts through app lock, then through session expiry | NUM-04, NUM-05 | M |

**Done when:** a new account can record its first expense without guessing; no tested failure shows English; a draft survives locking; and existing retry protection still prevents duplicates.

### Phase 2: Improve clarity and accessibility

| Work | Findings | Effort |
| --- | --- | --- |
| Fix the donut, page titles, input borders and chart colors | NUM-09, 10, 18, 19 | S |
| Add entry from wallet detail; show balances during adjustment | NUM-11, 12 | S |
| Fix contribution rows, goal dates and goal icons | NUM-13, 14, 15 | S |
| Clarify CSV wording; replace typed time zones | NUM-16, 17 | S |
| Add an error boundary | NUM-20 | S |
| Reduce repeated downloads | NUM-21 | M |

### Phase 3: Consistency and polish

| Work | Findings | Effort |
| --- | --- | --- |
| Small interaction and wording fixes | NUM-23, 24, 25, 27, 28, 29, 31, 32, 33, 34 | S each |
| Introduce tokens and merge shared components gradually | Section 9 | L |
| Cap content width | NUM-30 | M |

### Product decisions needed

- Should Reports show the income and expense difference? (NUM-22)
- Should day groups become flat? (NUM-26)
- Should new accounts receive a default "Tiền mặt" wallet? (NUM-03)
- Is importing bank or spreadsheet files a goal? (NUM-16)
- Is undo worth the added data rules? (NUM-35)

---

## 11. Testing and coverage limitations

### What was run

| Check | Result |
| --- | --- |
| Demo walkthrough: 64 states at 8 configurations | Completed; no runtime errors, horizontal overflow or unnamed controls |
| Demo interaction checks: saving, planned entry, dead ends, long content, dates, search | Completed |
| Live-account checks with a mocked API: wrong password, offline, slow, 400, 401, 403, 409, 429, 500, new account, account deletion, app lock | Completed |
| Production-channel sign-in and invite registration screens | Displayed; no real server used |
| Theme contrast | Computed for both themes |
| Text enlargement at 1.3 and 2.0 | Simulated on eight states |
| Layout shift | None recorded in one slow start and one slow report load; not a native measurement |

Tools: React Native Web 0.21.2 and headless Chromium through Playwright 1.56, in a disposable copy at `/tmp/nummivio-ux-audit`. All data was synthetic. Yellow input outlines in some screenshots come from the browser, not the app.

The repository gates (`npm run verify` and `mvn -B verify -Dnummivio.mobileContract=true`) were **not run**, because no application code changed.

### Not verified

| Area | Reason |
| --- | --- |
| Native rendering, gestures, haptics, safe areas, status bar and Android Back | No iOS or Android simulator or device |
| VoiceOver and TalkBack | Same; web accessibility output is not proof of native behavior |
| Real biometric prompts and app-switcher privacy | Biometric success was simulated |
| System keyboard overlap and password autofill | Not available in the web build |
| File picker, sharing, CSV file import, JSON export and restore | Native file features; menus and pasted CSV were checked |
| Android in-app update | Requires a production Android build |
| Email delivery and the real backend | API responses were mocked |
| Recurring transactions being created on schedule | Backend job, not exercised |
| Startup time, scrolling smoothness, memory and battery | Need a release build on a device |
| Hover states | Not applicable to the touch app; no hover styling was assessed |
| Role-based permissions | The app has no roles; a 403 response was tested |
| Real user behavior | No usability sessions or analytics were available |

### Recommended device checks before release

1. Repeat NUM-04, NUM-05 and NUM-07 on one iPhone and one Android phone.
2. Record, edit and delete a transaction using VoiceOver and TalkBack.
3. Repeat entry at 200% text size.
4. Watch five new users create an account and record a first expense without help.

---

## 12. Implementation status

**Resolved** means the change was exercised in the web build with the check listed. **Resolved, device check open** means the same, but native behavior still has to be confirmed. Screenshots for this section use the prefix `b1-` to `b6-` in the same evidence folder.

### Batch 1: usability and accessibility

| Finding | Status | What changed | Check |
| --- | --- | --- | --- |
| NUM-01 | Resolved | One line under the amount states what is missing. Save stays pressable and opens the missing field. | `b1-01-reason.png`, `b1-04-calc.png`, `b1-05-transfer-320.png` |
| NUM-02 | Resolved | A group expands in the sheet. Only its children can be chosen. | `b1-02-group-open.png` |
| NUM-03 | Resolved | With no active wallet, the ledger and + lead to creating one, then continue to the entry form. | New mocked account recorded its first expense: `b1-06` to `b1-08` |
| NUM-04 | Resolved, device check open | The lock covers the app and any open modal instead of unmounting them. Nothing is mounted before the first unlock. | Draft, tab and an open wallet form survived locking; content was inert and painted over: `b1-09` to `b1-11` |
| NUM-05 | Resolved, device check open | Login explains the expiry. The entry is kept in memory for the same account and reuses its `clientRequestId`. | Saved once after signing in again; never shown to another account or the demo: `b1-12`, `b1-13` |
| NUM-06 | Resolved | All screens use `mobile/src/errors.ts`. Unknown server text becomes a Vietnamese fallback. | `tests/ui-state.test.cjs`; 400, 401, 403, 409, 429 and 500 in the web build |
| NUM-07 | Resolved, device check open | The title follows the transaction type. | `b1text1.3-04-editor.png`, `b1text2-04-editor.png` |
| NUM-08 | Resolved, device check open | Password rule, local check, show/hide control, readable invite code. | `b1-15`, `b1-16`, `b1-18`; a short password sent no request |
| NUM-10 | Resolved | Báo cáo and Kế hoạch have a title row. The entry form exposes a heading. | `b1-19`, `b1-20`; heading roles asserted |
| NUM-15 | Resolved | Vietnamese icon names; the list shows the chosen icon. | Names asserted; list icon source only |
| NUM-18 | Resolved | `controlBorder` token: 3.43:1 light and 4.17:1 dark on the page, 3.18:1 and 3.69:1 on surfaces. | Computed |
| NUM-19 | Resolved | Eight chart colors per theme, each at least 3.33:1. Neighbours differ by at least 1.68:1 light and 1.88:1 dark. | Computed; `b1-390-reports.png` |
| NUM-20 | Resolved | A boundary around the signed-in app offers reopening or signing out. It logs nothing. | Malformed response forced a crash and recovery: `b1-22-crash.png` |

`npm run verify` in `mobile` exited 0 after this batch.

### Batch 2: navigation and workflow

| Finding | Status | What changed | Check |
| --- | --- | --- | --- |
| NUM-11 | Resolved | An active wallet's page has a "Ghi khoản" button that starts the entry with that wallet. | `b2-06-wallet.png`; viewed at 320, 390 dark and 768 |
| NUM-12 | Resolved | An adjustment shows the current balance and the balance after saving. | Preview equalled the saved balance; future dates and edits in `tests/ui-state.test.cjs`; `b2-08-adjust.png`, `b2-320-adjust.png` |
| NUM-13 | Resolved | A contribution has its own labelled delete button. The row itself does nothing. | `b2-11`, `b2-12` |
| NUM-14 | Resolved | A new goal has no preset due date and cannot be saved without one. | `b2-10-goal-date.png` |
| NUM-16 | Resolved, wording only | The import is named "Nhập lại tệp Nummivio" and says which files work. Other CSV layouts are still not supported. | `b2-15-csv.png` |
| NUM-17 | Resolved | Time zones are chosen from a searchable list of places. | `b2-13`, `b2-14`; saved through the mocked API |
| NUM-22 | Resolved | Báo cáo shows "Thu − chi" for the period and wallet. | `b2-16-reports.png` |
| NUM-23 | Resolved | Báo cáo and Kế hoạch show one load error with one retry. | Exactly one alert on each, cleared by one retry: `b2-17`, `b2-17b` |
| NUM-24 | Resolved | Search starts without the ledger's filters. Empty results with filters offer "Bỏ bộ lọc". | Filtered the ledger, searched, cleared: `b2-26`, `b2-27` |
| NUM-27 | Resolved | Category and recurring rows open their form directly. | `b2-21`, `b2-23` |
| NUM-28 | Resolved | Quick categories stay in place after a tap. | Same chips before and after |
| NUM-33 | Resolved | Wallet pickers have the standard close button. | Entry picker: `b2-25`. The report picker uses the same component. |
| NUM-35 | Resolved, device check open | Deleting is immediate and the toast offers "Hoàn tác". If the wallet or category is archived, the app asks first instead. | Same balances after undo; a lost reply followed by a retry created one entry: `b2-02` to `b2-05` |

Undo posts the entry again, so the restored entry has a new ID and creation time.

`npm run verify` in `mobile` and `LiveContractIntegrationTest` in `backend` (2 tests) exited 0.

### Batch 3: responsive layout

| Finding | Status | What changed | Check |
| --- | --- | --- | --- |
| NUM-09 | Resolved | The total sits above a slimmer ring instead of inside it. | `b3-320-05`, `b3-390-05`; large text: `b3text2-07-reports.png` |
| NUM-30 | Resolved | Pages and sheets are centered at a maximum of 640 px. | Outermost controls measured at 768 and 1440 |
| NUM-31 | Resolved | Keypad keys and the error retry are at least 48 px. The note icon is no longer a separate control. | No entry control under 48 px at 320, 390, 768 or 1440. Calendar days stay 42 px wide at 320, as accepted in the audit. |
| NUM-32 | Resolved | Calendar amounts are 11 px and shorter; day-chart labels are 12 px and no longer cut off. | No visible text under 11 px in the calendar: `b3-320-03`, `b3-320-07` |

### Batch 4: design system

| Item | Status | What changed | Check |
| --- | --- | --- | --- |
| Tokens (section 9) | Partly done | Text sizes, spacing, radii and content width are defined in `mobile/src/theme.tsx` and used for text, gaps and corners. Padding values and icon sizes are still literal. | No literal text size, gap or corner radius left in the screens; main screens viewed at 320 and 390 dark |
| Duplicates (section 9) | Partly done | Merged `IconAction` into `IconButton`, `Segments` into `Segment`, the two `Empty` components, `Title`, and the category search field. `Btn`/`Action`, `ActionRow`/`Line`, the two `Heading` components and `ErrorLine`/`Notice` remain. | All earlier journeys rerun |
| NUM-29 | Resolved | The unreachable options and delete panel is gone. Eight unused exports and `Cashflow` were removed too. | Type check; no reference in tests |

At 320 px the ledger's month, calendar and filter controls now share one row.

### Batch 5: consistency and polish

| Finding | Status | What changed | Check |
| --- | --- | --- | --- |
| NUM-25 | Resolved | The list scrolls only when the saved entry is out of view. | Balance stayed at the same position; a distant entry was brought into view: `b5-01`, `b5-02` |
| NUM-26 | Resolved | Days are a heading, plain rows and a hairline. | `b5-390-ledger.png`, `b5-390d-ledger.png`. Still partly a preference; not tested with users. |
| NUM-34 | Resolved | "Thoát dùng thử", "Tiếp tục sửa", and "Hạn mức" for amounts. The "Demo" badge stays, as `docs/ux-clarity-02.md` requires. | `b5-03`, `b5-04`. The updated Maestro flow was not run. |

### Batch 6: perceived performance

| Finding | Status | What changed | Check |
| --- | --- | --- | --- |
| NUM-21 | Resolved, one part open | The ledger applies the server's reply at once and reloads only wallets. Báo cáo and Kế hoạch reload when opened. They still fetch their own categories and wallets, and history is not paginated. | One GET per save instead of nine, 827 bytes of responses with about 3,000 entries. An older overlapping load did not hide a new entry. |

No new animations were added.

### Final verification

| Check | Result |
| --- | --- |
| `npm run verify` in `mobile` | Exit 0: type check, 38 tests, Android and iOS exports |
| `mvn -B verify -Dnummivio.mobileContract=true` in `backend` | Exit 0: 36 tests |
| Browser journeys, final code | 152 checks passed, 0 failed |
| Lint | The project has no lint script |

### Still open

- **Needs a device:** real biometrics and backgrounding (NUM-04), VoiceOver and TalkBack, native large text, and the Maestro flow. This machine has no simulator, emulator or Maestro.
- **Large text:** at 200% the largest amounts are cut off in the web build, which cannot shrink text. Native builds use `adjustsFontSizeToFit`, so check this on a device.
- **Not re-scored:** the 67/100 score describes the original commit.
