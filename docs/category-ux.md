# Category journeys

People should be able to identify the exact category before saving and find it again in history, even after moving or archiving it.

## Current behavior and research

This review uses the code, a disposable account on Expo web and published interaction patterns. It does not measure user preference or completion time.

| Journey | Observation | Decision |
| --- | --- | --- |
| Settings → Chi or Thu → add | Opening a group silently changes the header add button to child creation. A category with no children has no visible way to start a group from its own row. | Keep header creation independent of expansion. Put child creation next to its parent. Keep search and type visible. |
| Edit, move, archive, restore | The archive action can discard unsaved edits. A duplicate in the archive looks like an ordinary name conflict. A child needs an active parent to return. | Show the affected path, explain moves and blockers, and separate editing from archive actions. Keep archived items discoverable. |
| New entry, quick choice, draft, edit | The field displays the parent even when a child is selected. Search compares a literal breadcrumb. A group with only archived children has no way forward in the group. | Show the selected leaf and parent, search by words across both names and allow child creation in context. Retain unchanged historical links. |
| Recurring entry | A separate flat picker sends people back to settings if a category is missing. A paused rule can reference an unavailable category. | Share the entry picker, keep the draft and require a valid saved category before resuming. |
| Ledger, calendar, search, detail | Archived categories still match but look active. Equal names can occur in different groups or types. | Mark archived links, identify group scope and keep exact child paths. Transfers and adjustments have no category. |
| Budget scope | The selection count hides choices outside filtered results. Expansion buttons do nothing while searching. | Expose removable selections by path. Distinguish a whole group from an exact child and preserve existing reservations. |
| Reports | Direct historical entries on a group and child entries have different drill-downs. The next title loses the group context. | Retain the path and archived status. Count each transaction once. |
| Import, backup, connected tools | CSV references IDs. Restore remaps IDs. API tools use the same hierarchy. | Apply the same active leaf check to CSV. Preserve backup, API and tool formats. |

[Actual Budget](https://actualbudget.org/docs/budgeting/categories/) keeps hidden categories discoverable and separates expanding a group from modifying it. [Wallet](https://support.budgetbakers.com/hc/en-us/articles/7077082048146-All-about-Categories-and-Subcategories) exposes child creation from a parent. Nummivio retains two levels. Use the [W3C disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) for expandable rows and [Android touch target guidance](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) for separate controls.

## Behavior across screens

The [selection decision](decisions/003-category-selection.md) distinguishes exact posting categories from historical and budget scopes. Settings, entries and recurring schedules use the same order, tree and search terms. An explicit add action supplies the parent. A typed search can seed the name for creation. The user can change it before saving.

A category has its own save action. Closing an unsaved transaction, recurring rule or budget leaves previously saved categories available. Moving a child changes its grouping in reports and budgets, including past entries. Archive and restore preserve the original category ID.
