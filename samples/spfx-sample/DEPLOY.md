# Deploying the tracker to a new site

How to put the Project Tracker on a fresh SharePoint site with sample data, check it with real
accounts, and demo it. Allow about an hour, most of it the acceptance test.

You need a **SharePoint admin** for steps 1–2 (app catalog, API approval) and a **site owner**
for the rest. Every Admin-page step is safe to run again.

## 1. Build and deploy the package

```bash
cd samples/spfx-sample
npm install
npm run build      # production: tests, then sharepoint/solution/spfx-sample.sppkg with its scripts inside
```

This is the **production** package: it carries its own scripts. (The package a developer builds
for a test site with `heft package-solution` and no `--production` loads its scripts from
`https://localhost:4321` instead, and works only while `npm run dev` runs.)

Upload `sharepoint/solution/spfx-sample.sppkg` to the tenant app catalog and **Deploy** it. The
solution skips feature deployment, so its web parts are available on every site straight away.

## 2. Approve people search

The package asks for Microsoft Graph `User.ReadBasic.All`, which people pickers use to search
the directory (guests included). In the SharePoint admin center, **Advanced → API access**,
approve the pending request. Without it the app still works, but people pickers suggest no one.

## 3. Create the site and its pages

1. Create a site (a team site or a communication site). Put the team in its **Members** group
   and the site owners in **Owners**; leave Visitors empty unless people should read
   everything without editing.
2. If customers will sign in, the site's sharing must allow **existing guests** (SharePoint
   admin center → Sites → Active sites → the site → Sharing). Customers are invited to the tenant
   as guests outside the app.
3. In **Site Pages**, create and publish three pages, one web part each. The file names matter:
   customer access grants Read on the portal page by name, and links between the apps use them.

   | Page file               | Web part        |
   | ----------------------- | --------------- |
   | `AdminDashboard.aspx`   | Speel Admin     |
   | `ProjectDashboard.aspx` | Project Tracker |
   | `CustomerPortal.aspx`   | Customer Portal |

   A fourth page, `Lab.aspx` with the Speel Lab web part, is optional (speel's demos, part of
   the showcase).

## 4. Provision and seed (Admin page)

Open `AdminDashboard.aspx`:

1. **Migrations**: on the newest migration's row (the last one), choose **Apply**; it applies
   every pending migration up to it, creating every list the tracker uses. Each row should then
   read Applied.
2. **Ensure Report Managers group**: creates the group that may finalise monthly reports, with
   you in it. Add the other report managers in the site's group settings.
3. **Sample data**: open the browser's developer tools on this page and run
   `await window.pd.seed()` in the console. It creates programs, tags, three customers
   (Contoso, Fabrikam, Northwind), projects with tasks, milestones, risks and two months of
   statuses, and finalises the month before last. People fields are filled from the Members
   group, so fill that first.
4. **Customer access → Set up all**: gives each customer its group, folders and page access.
   Every customer should read **Set up**; anything else names what is wrong.
5. Run `await window.pd.seed()` **again**: it now adds each customer's own project ("Contoso
   rollout", …) inside that customer's folders.
6. Put each customer's people in its group, `<Customer> (customer)`, in **Site settings → People
   and groups**. (An editor for this on the Admin page is planned.)

The team now opens `ProjectDashboard.aspx`; customers open `CustomerPortal.aspx`.

## 5. Acceptance test

Run this with real accounts before showing it to anyone. You need:

| Account        | Is                                     |
| -------------- | -------------------------------------- |
| Owner          | a site owner                           |
| Team member    | in Members only                        |
| Report manager | in Members and Report Managers         |
| Customer A     | a guest, in `Contoso (customer)` only  |
| Customer B     | a guest, in `Fabrikam (customer)` only |

Use a separate browser profile (or a private window) per account. Each line is one check.

**Customers**

1. Customer A opens `CustomerPortal.aspx`: the portal renders and lists **Contoso rollout**
   only — no Fabrikam or Northwind project, no internal project.
2. Customer A opens the project: Overview, Milestones, Tasks, Files and Status show; nothing can
   be edited; no budget, repository, estimate, cost or billing appears; no task comments.
3. Customer A's Status tab shows only submitted or locked months, never a draft.
4. Customer A opens a file from Files: it opens.
5. Customer A saves a table view of their own, reloads: the view is still there.
6. Customer A opens `ProjectDashboard.aspx` and `AdminDashboard.aspx`: SharePoint refuses both.
7. Customer A opens the Risks list directly (`<site>/Lists/Risks`): SharePoint refuses it.
8. Customer B sees **Fabrikam rollout** only.

If the portal page is blank for a guest and the browser's network tab shows a script failing
to load from the app catalog site, guests cannot read where the package's scripts are served
from. Enabling the Microsoft 365 public CDN for the tenant, or giving guests Read on the app
catalog's `ClientSideAssets` library, are the usual fixes. Record which one you used.

**Drafts stay the team's**

9. Team member, on Contoso rollout's Status tab: **Start** this month's status.
   Customer A reloads the portal's Status tab: no new month.
10. Team member: **Submit** it (RAG and key update). Customer A reloads: the month appears.
11. Team member: **Back to draft**. Customer A reloads: it is gone again.
12. A status is made team-only just after it is created, so a customer reloading in that same
    second could in principle glimpse a new draft. Try steps 9–10 a few times reloading
    quickly; note if a draft ever shows.

**The team**

13. Team member: **New project** with customer Contoso. Customer A reloads: it appears; Customer
    B never sees it.
14. Team member: Edit project → Owner: typing a name suggests people (step 2's approval).
15. Team member, on Reports: **Finalise** is refused ("Only Report Managers can finalise").
    Report manager: Finalise and Reopen work.
16. Owner: add a customer in the Customers list, then **Set up access** for it. In the site's
    group settings, the new `(customer)` group's owner is the site's Owners group.
17. Owner: remove Customer A from `Contoso (customer)`. Customer A reloads the portal: no
    projects.

Note anything unexpected with the account, the page and the time.

## 6. A ten-minute demo

1. **Projects**: the portfolio — saved views, Group by, health, this month's status column,
   Export and Print.
2. **A project**: Overview; Tasks (drag a card on the board, open one, its comments);
   Milestones; Risks (open one, its mitigations); Files (upload one); Status (Start, fill in,
   Submit; the header's health follows).
3. **Risks** (the register) and **Reports**: Submissions, the live preview, **Print**, and
   Finalise as a report manager.
4. **Admin → Customer access**: every customer set up; what drift would look like.
5. **The Customer Portal** as Customer A, side by side with the team's view: only their
   project; submit a status as the team, reload the portal, it appears.
6. **Under the hood**: add `?showcase=1` to the tracker's URL — each feature names the speel
   capabilities it is built on; switch the skin between Fluent UI and shadcn/ui.
