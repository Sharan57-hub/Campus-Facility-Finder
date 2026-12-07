# Campus Facility Finder — Figma Design Audit

## Scope and method

- Audited the Figma file **Campus Facility Finder**, page **Page 1**.
- Enumerated all top-level frames from the page metadata (78 total), including IDs, names, dimensions, and section/layer names.
- Reviewed the page overview and detailed design contexts for the landing page, campus map, student and admin dashboards, facility management, visitor search, mobile landing, and the shared UI-components frame.
- Queried the page and selected frames for assets. Page-level variable extraction did not return token data because the Figma MCP variable tool requires a selected layer.
- No Figma designs were changed and no application code was generated.

The workspace currently has only a README and the MCP configuration; there is no existing React source tree to map to. React page names and folder structure below are recommendations, not existing project paths.

## Executive summary

- **78 top-level frames:** 37 desktop screens, 40 mobile frames, and one shared-components frame.
- **37 desktop screens have mobile counterparts.** The three mobile-only frames are Public menu, Campus menu, and Admin menu. The shared-components frame is not a screen.
- Desktop frames are 1440 px wide; mobile frames are 390 px wide. Heights vary by content and are recorded below.
- The visual system uses Inter, navy/blue branding, pale gray-blue surfaces and borders, green/amber/red status chips, a campus-map illustration, and a consistent card-and-form language.
- The existing “Campus UI components” frame explicitly contains five reusable symbols: two actions and three status badges. Other repeated controls appear in screen designs but are not listed as symbols on that frame.
- No dedicated Platform Super Administrator screen or role is present in the inspected frame inventory.

## 1. Complete frame inventory

Each row with a desktop and mobile entry accounts for two Figma frames. Together, the 37 pairs, three mobile-only menus, and the component sheet account for all 78 frames.

### Public Website

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Landing page (`4:2`; 1440 × 1929) | Landing page · Mobile (`4:34820`; 390 × 3193) | Public navigation; hero and campus illustration; popular-destination cards; category tiles; wayfinding steps; feature section; footer |
| About campus (`4:11`; 1440 × 900) | About campus · Mobile (`4:35773`; 390 × 929) | Public navigation; campus introduction; visitor, student/faculty, and mobility highlights |
| Contact (`4:14`; 1440 × 900) | Contact · Mobile (`4:35827`; 390 × 908) | Public navigation; campus support/visitor desk; contact information; message form |

### Authentication

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Login (`4:5`; 1440 × 900) | Login · Mobile (`4:35114`; 390 × 1074) | Public navigation; campus introduction; role selector; university email and password inputs; forgot-password and account-creation links; sign-in action |

### Student Dashboard

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Student dashboard (`4:17`; 1440 × 1033) | Student dashboard · Mobile (`4:35883`; 390 × 1467) | App shell; campus finder; quick facility categories; campus essentials; recently viewed |
| Search facilities (`4:20`; 1440 × 900) | Search facilities · Mobile (`4:36506`; 390 × 1974) | Search and filters; results count/sort; facility result cards |
| Building details (`4:23`; 1440 × 955) | Building details · Mobile (`4:36704`; 390 × 1403.841796875) | Building overview; floor directory |
| Directions (`4:26`; 1440 × 900) | Directions · Mobile (`4:36918`; 390 × 1091) | Route planner; campus map and route |
| Favourites (`4:29`; 1440 × 900) | Favourites · Mobile (`4:37516`; 390 × 1224) | Favourite views; saved facilities; recently visited |
| Feedback (`4:32`; 1440 × 900) | Feedback · Mobile (`4:37667`; 390 × 1122) | Feedback form; feedback history |
| Profile (`4:35`; 1440 × 900) | Profile · Mobile (`4:37783`; 390 × 844) | Account details; routing preferences |

### Faculty Dashboard

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Faculty dashboard (`4:38`; 1440 × 1033) | Faculty dashboard · Mobile (`4:37887`; 390 × 1449) | Faculty app shell; campus finder; quick facility categories; campus essentials; recently viewed |

### Visitor Interface

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Search facilities · Visitor (`4:42179`; 1440 × 909) | Search facilities · Visitor mobile (`4:42370`; 390 × 1974) | Public navigation; search and filters; result count/sort; facility result cards |
| Building details · Visitor (`4:42484`; 1440 × 964) | Building details · Visitor mobile (`4:42707`; 390 × 1403.841796875) | Public navigation; building overview; floor directory |
| Directions · Visitor (`4:42853`; 1440 × 900) | Directions · Visitor mobile (`4:43468`; 390 × 1091) | Public navigation; route planner; map and route |

### Campus Administrator

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Admin dashboard (`4:41`; 1440 × 900) | Admin dashboard · Mobile (`4:38510`; 390 × 1327) | Admin shell; campus administration summary; key metrics; campus activity and feedback |
| Map management (`4:44`; 1440 × 900) | Map management · Mobile (`4:38713`; 390 × 1248) | Map editor toolbar; map canvas; inspector |
| Building management (`4:47`; 1440 × 964) | Building management · Mobile (`4:39334`; 390 × 1975) | Campus buildings list/table |
| Floor management (`4:50`; 1440 × 900) | Floor management · Mobile (`4:39633`; 390 × 1374.39208984375) | Building/floor controls; level tabs; floor plan and management controls |
| User management (`4:59`; 1440 × 1040) | User management · Mobile (`4:40286`; 390 × 1917) | University accounts; account detail preview |
| Feedback management (`4:62`; 1440 × 900) | Feedback management · Mobile (`4:40543`; 390 × 1396) | Feedback inbox |
| QR code management (`4:65`; 1440 × 965) | QR code management · Mobile (`4:40769`; 390 × 1395) | QR creation and preview; generated QR-code list |
| Reports and analytics (`4:68`; 1440 × 1113) | Reports and analytics · Mobile (`4:40922`; 390 × 1740.62158203125) | Reporting range; key metrics; search analytics; feedback and popular-building charts |
| Campus settings (`4:71`; 1440 × 900) | Campus settings · Mobile (`4:41192`; 390 × 844) | Campus identity settings |
| Admin settings (`4:74`; 1440 × 900) | Admin settings · Mobile (`4:41311`; 390 × 844) | Administrator preferences |
| Add building (`4:86`; 1440 × 900) | Add building · Mobile (`4:41708`; 390 × 854) | Modal backdrop; add-building form |
| Edit building (`4:45897`; 1440 × 900) | Edit building · Mobile (`4:46018`; 390 × 901) | Modal backdrop; edit-building form |
| Review feedback (`4:92`; 1440 × 900) | Review feedback · Mobile (`4:41965`; 390 × 844) | Modal backdrop; feedback-review form/actions |

### Campus Map and Navigation

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Explore campus map (`4:8`; 1440 × 955) | Explore campus map · Mobile (`4:35179`; 390 × 1269) | Public navigation; map heading; search and category filters; map with selected-location details; legend |
| Explore campus map · Zoomed (`4:44536`; 1440 × 955) | Explore campus map · Mobile zoomed (`4:45167`; 390 × 1269) | Same map/search/details/legend structure, shown in a zoomed map state |
| Loading map (`4:80`; 1440 × 900) | Loading map · Mobile (`4:41531`; 390 × 844) | App shell; loading campus-map state |
| Map unavailable (`4:83`; 1440 × 900) | Map unavailable · Mobile (`4:41618`; 390 × 844) | App shell; campus-map unavailable state |

### Facility Management

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Facility management (`4:53`; 1440 × 900) | Facility management · Mobile (`4:39801`; 390 × 1562) | Facility search/category controls; facilities table; status badges; row actions and pagination |
| Room management (`4:56`; 1440 × 900) | Room management · Mobile (`4:40058`; 390 × 1378) | Campus rooms management list/table |
| Edit facility (`4:89`; 1440 × 1077) | Edit facility · Mobile (`4:41831`; 390 × 1132) | Modal backdrop; edit-facility form |
| Add facility (`4:46064`; 1440 × 1077) | Add facility · Mobile (`4:46194`; 390 × 1067) | Modal backdrop; add-facility form |

### Other Screens

| Desktop frame (ID; px) | Mobile frame (ID; px) | Main UI sections/components |
|---|---|---|
| Empty results (`4:77`; 1440 × 900) | Empty results · Mobile (`4:41427`; 390 × 844) | Search/filter shell; no-facilities-found state |
| — | Public menu · Mobile (`4:42085`; 390 × 844) | Mobile public navigation links: landing, map, about, contact, login |
| — | Campus menu · Mobile (`4:42103`; 390 × 844) | Mobile campus navigation links: student/faculty dashboards, discovery, directions, favourites, feedback, profile, logout |
| — | Admin menu · Mobile (`4:42136`; 390 × 844) | Mobile admin navigation links: dashboard, map/building/floor/facility/room/user/feedback/QR/report/settings, logout |
| Campus UI components (`4:18627`; 520 × 365) | — | Shared component sample: Get directions, View on map, Open now, Pending, Closed |

## 2. Screen classification

The inventory uses one primary category per screen. Some screens naturally support more than one product area—for example, directions are part of both student and visitor journeys.

1. **Public Website:** Landing page, About campus, Contact.
2. **Authentication:** Login.
3. **Student Dashboard:** Student dashboard, Search facilities, Building details, Directions, Favourites, Feedback, Profile.
4. **Faculty Dashboard:** Faculty dashboard. Only a dashboard is distinctively named for faculty; its section structure resembles the student dashboard.
5. **Visitor Interface:** Visitor Search facilities, Visitor Building details, Visitor Directions.
6. **Campus Administrator:** Admin dashboard, Map management, Building management, Floor management, User management, Feedback management, QR code management, Reports and analytics, Campus settings, Admin settings, Add building, Edit building, Review feedback.
7. **Platform Super Administrator:** No dedicated frame or distinct platform-super-admin role was found.
8. **Campus Map and Navigation:** Explore campus map, Explore campus map · Zoomed, Loading map, Map unavailable. Route planning is present in the Student and Visitor Directions screens.
9. **Facility Management:** Facility management, Room management, Edit facility, Add facility.
10. **Other Screens:** Empty results, three mobile navigation menus, and the Campus UI components sheet.

## 3. Design system audit

### Observed visual foundations

These are values observed in the returned design-context output and rendered frames, not a confirmed export of named Figma variables.

| Role | Observed values |
|---|---|
| Primary action/link blue | `#2563EB` |
| Primary navy/heading | `#172554`; app contexts also use `#17213C` |
| Supporting text | `#53627B`; secondary navy `#243864` |
| Surface/background | White `#FFFFFF`; app canvas `#F8FAFC` |
| Border/divider | `#E3E9F2`; pale blue-gray fills include `#EDF2FA`, `#EAF1FF`, `#E9F2FF`, `#D5E3F9` |
| Map palette | Pale green `#EEF4EA` with light blue accent `#7DD3FC` |
| Status — open | Background `#DCF7E9`, text `#116044` |
| Status — pending | Background `#FFF1D7`, text `#84470A` |
| Status — closed | Background `#FBE8EA`, text `#9A2635` |

Other accents appear in category and map markers, including purple, rust/orange, slate, and pink. Keep them semantic/category-specific rather than promoting every observed marker color to a brand token.

### Typography, spacing, and shape

- **Typeface:** Inter. Observed styles are Regular, Medium, Semi Bold, and Bold.
- **Observed type-size range:** 9–58 px in inspected contexts. Common body/control sizes are 12–16 px; section/card headings are around 20–26 px; page headings around 32–36 px; the landing hero includes a large display size.
- **Spacing:** A compact repeated rhythm is visible around 4, 8, 12, 16, 20, 24, and 32 px. The designs also use one-off spacing values; 24 px padding and 20 px gaps appear on the component sheet.
- **Radii:** Repeated values cluster around 8–10 px for controls/cards and 14–16 px for larger cards. Status pills use 20 px. The shared action components use 9 px.
- **Shadows:** No explicit shadow token or shadow utility appeared in the inspected generated styles. Cards are primarily separated with thin `#E3E9F2` borders and surface contrast; verify any subtle effects in the design editor before implementation.
- **Variables:** The variable-definition endpoint returned “nothing selected,” so named Figma variable collections/modes could not be verified. Treat the color/type/spacing values above as observed styles, not a complete token export.

### Buttons, fields, cards, and navigation

- **Explicit reusable Figma symbols (five):** `Campus / Get directions`, `Campus / View on map`, and `Campus / Open now`, `Campus / Pending`, `Campus / Closed`.
- **Primary button:** Blue fill, white 14 px semibold label, approximately 16 × 10 px horizontal/vertical padding, 9 px radius.
- **Secondary button:** White fill, 1 px pale border, navy 14 px semibold label, same padding/radius as the primary action.
- **Status badges:** 12 px semibold labels, 10 × 5 px padding, 20 px pill radius; green/amber/red semantic treatments as above.
- **Inputs/search:** White, thin light border, rounded corners; search glyph and placeholder; filters presented as compact bordered buttons/chips. Login and contact forms add explicit labels and role/input controls.
- **Cards:** White or pale-surface panels, light border, rounded corners; used for destinations, facilities, dashboards, tables, and map detail panels.
- **Navigation:** Public horizontal header on desktop; role-specific left sidebar/app shell on dashboard pages; compact menu-button patterns on mobile with three distinct menu screens; breadcrumb and profile/admin actions in desktop workspace headers.
- **Icons:** Small blue/navy outline or simple filled SVG-style glyphs, usually in pale-blue icon containers. Category/map markers add distinct semantic colors.

## 4. Responsive design

- **37/37 screen pairs are present:** every desktop screen in the inventory has a corresponding mobile frame.
- **Mobile-only:** Public menu, Campus menu, and Admin menu (390 × 844 each).
- **Desktop-only screen designs:** none found. The 520 × 365 component sheet is a design reference rather than a responsive screen.
- **Viewports:** 1440 px desktop width; 390 px mobile width. Content is generally taller on mobile and is arranged in a long vertical flow. Desktop dashboards use a persistent side navigation; mobile variants replace it with a menu entry.
- **Pairing:** Exact desktop/mobile IDs and dimensions are listed in the inventory, making the responsive correspondence explicit.

## 5. Asset inventory

- **Branding:** Campus route-mark/monogram and “Campus Facility Finder / Westbridge University” wordmark lockup.
- **Illustrations:** Isometric campus/building hero artwork.
- **Map graphics:** Campus grounds/base, roads and walking paths, cartographic grid, building footprints, sports field, trees, furniture, entrance, location pins, category markers, and selected-location highlights.
- **Icon families:** Route, pin, search, map, grid, building, layers, settings, users, heart/favourites, chat/feedback, QR, chart, logout, chevron, menu, and category glyphs for academic/library/dining/sports/health/parking.
- **Data/visual assets:** QR-code preview and analytics charts appear in the relevant admin screens.
- **Formats and limits:** The page-level export returned a composite PNG but no raw uploaded images or SVG list. The Landing page and Explore campus map node exports reported no raw raster uploads and more than 20 SVG assets each (the MCP export caps each response at 20). Design-context output likewise surfaces SVG references for the icons and map illustrations. Thus the inspected artwork is predominantly vector; a complete unique-file count/deduplicated asset manifest was not exposed by the capped exports.

## 6. Implementation mapping

The “React Page” names below are proposed route/page modules. Shared components are recommendations based on repeated visual patterns; only the five symbols listed above are explicitly named reusable symbols in the component sheet.

| Figma frames | Suggested React page/route | Reusable components | Required functionality represented |
|---|---|---|---|
| Landing page (`4:2`, `4:34820`) | `LandingPage` — `/` | `PublicLayout`, `PublicHeader`, `CampusIllustration`, `DestinationCard`, `CategoryTile`, `Steps`, `Footer` | Search entry point, browse categories/destinations, navigate to map/about/contact/login |
| About campus (`4:11`, `4:35773`) | `AboutPage` — `/about` | `PublicLayout`, `PublicHeader`, `FeatureCard` | Explain campus finder and audiences; link to campus map |
| Contact (`4:14`, `4:35827`) | `ContactPage` — `/contact` | `PublicLayout`, `ContactForm`, `FormField`, `Button` | Display visitor support details and submit a message |
| Login (`4:5`, `4:35114`) | `LoginPage` — `/login` | `AuthLayout`, `RoleSelector`, `TextField`, `PasswordField`, `Button` | Select role and authenticate; links to password recovery/account creation |
| Explore campus map + zoomed (`4:8`, `4:44536`, `4:35179`, `4:45167`) | `CampusMapPage` — `/map` | `MapCanvas`, `MapMarker`, `MapControls`, `MapSearch`, `CategoryFilter`, `LocationPanel`, `MapLegend` | Search/filter places, select location, zoom/pan, open details, start directions |
| Student dashboard (`4:17`, `4:35883`) | `StudentDashboardPage` — `/student` | `AppShell`, `WorkspaceHeader`, `CampusFinder`, `CategoryGrid`, `CampusEssentials`, `RecentlyViewed` | Personalized campus discovery and resume recent activity |
| Student Search facilities (`4:20`, `4:36506`) + Empty results (`4:77`, `4:41427`) | `FacilitySearchPage` — `/facilities` | `SearchFilters`, `SortMenu`, `FacilityCard`, `EmptyState` | Search/filter/sort facilities; show results or no-results state |
| Student Building details (`4:23`, `4:36704`) | `BuildingDetailsPage` — `/buildings/:id` | `BuildingSummary`, `FloorDirectory`, `StatusBadge`, `ActionButtons` | Show building/floor information and link to map/directions |
| Student Directions (`4:26`, `4:36918`) | `DirectionsPage` — `/directions` | `RoutePlanner`, `MapCanvas`, `RouteSummary`, `AccessibleRouteOption` | Select route endpoints and view a walking route |
| Favourites (`4:29`, `4:37516`) | `FavouritesPage` — `/favourites` | `SavedPlaceCard`, `RecentList`, `Tabs` | View/manage saved and recently visited places |
| Student Feedback (`4:32`, `4:37667`) | `FeedbackPage` — `/feedback` | `FeedbackForm`, `FeedbackHistory`, `FormField` | Submit feedback and review prior submissions |
| Student Profile (`4:35`, `4:37783`) | `ProfilePage` — `/profile` | `ProfileForm`, `PreferenceToggle`, `FormField` | Update account and route/accessibility preferences |
| Faculty dashboard (`4:38`, `4:37887`) | `FacultyDashboardPage` — `/faculty` | `AppShell`, `CampusFinder`, `CategoryGrid`, `CampusEssentials`, `RecentlyViewed` | Faculty-facing campus discovery; no distinct additional faculty workflow is evident in the frame |
| Visitor Search (`4:42179`, `4:42370`), Building details (`4:42484`, `4:42707`), Directions (`4:42853`, `4:43468`) | `VisitorSearchPage`, `VisitorBuildingDetailsPage`, `VisitorDirectionsPage` under `/visitor/*` (or public routes) | `PublicLayout`, shared search/detail/map/route components | Allow unauthenticated discovery, building lookup, and directions |
| Admin dashboard (`4:41`, `4:38510`) | `AdminDashboardPage` — `/admin` | `AdminShell`, `MetricCard`, `ActivityList`, `FeedbackSummary` | View campus status, counts, recent activity, and feedback |
| Map management (`4:44`, `4:38713`) | `MapManagementPage` — `/admin/map` | `AdminShell`, `MapEditorToolbar`, `MapCanvas`, `MapInspector` | Edit/publish the campus map and map entities |
| Building management (`4:47`, `4:39334`) + Add/Edit building (`4:86`, `4:41708`, `4:45897`, `4:46018`) | `BuildingManagementPage` — `/admin/buildings` | `DataTable`, `SearchField`, `Dialog`, `BuildingForm`, `RowActions` | List/search buildings and create/edit a building |
| Floor management (`4:50`, `4:39633`) | `FloorManagementPage` — `/admin/floors` | `BuildingSelector`, `FloorTabs`, `FloorPlan`, `DataTable` | Select a building/floor and maintain floor-plan information |
| Facility management (`4:53`, `4:39801`) + Add/Edit facility (`4:46064`, `4:46194`, `4:89`, `4:41831`) | `FacilityManagementPage` — `/admin/facilities` | `DataTable`, `StatusBadge`, `FacilityForm`, `Dialog`, `SearchFilters` | Search/manage facilities and create/edit facility records |
| Room management (`4:56`, `4:40058`) | `RoomManagementPage` — `/admin/rooms` | `DataTable`, `SearchFilters`, `RowActions` | Manage rooms and their building/floor associations |
| User management (`4:59`, `4:40286`) | `UserManagementPage` — `/admin/users` | `DataTable`, `AccountDetails`, `RoleBadge`, `RowActions` | Inspect and administer university accounts |
| Feedback management (`4:62`, `4:40543`) + Review feedback (`4:92`, `4:41965`) | `FeedbackManagementPage` — `/admin/feedback` | `FeedbackInbox`, `FeedbackDetails`, `ReviewDialog`, `StatusBadge` | Triage and review submitted feedback |
| QR code management (`4:65`, `4:40769`) | `QrCodeManagementPage` — `/admin/qr-codes` | `QrCodeForm`, `QrPreview`, `QrCodeList` | Generate, preview, and manage location QR codes |
| Reports and analytics (`4:68`, `4:40922`) | `ReportsPage` — `/admin/reports` | `DateRangeFilter`, `MetricCard`, `LineChart`, `BarChart` | Filter and inspect usage, feedback, and popular-location analytics |
| Campus settings (`4:71`, `4:41192`) | `CampusSettingsPage` — `/admin/campus-settings` | `SettingsForm`, `FormField`, `Button` | Maintain campus identity details |
| Admin settings (`4:74`, `4:41311`) | `AdminSettingsPage` — `/admin/settings` | `SettingsForm`, `PreferenceControl`, `FormField` | Update administrator preferences |
| Loading map (`4:80`, `4:41531`) + Map unavailable (`4:83`, `4:41618`) | Map states within `CampusMapPage` | `MapLoadingState`, `MapErrorState`, `RetryAction` | Communicate map loading/failure and offer recovery |
| Public/Campus/Admin menu (`4:42085`, `4:42103`, `4:42136`) | `MobileNavigation` variants | `MobileMenu`, `MenuItem`, `AppShell`/`PublicLayout` | Open role-appropriate mobile navigation and route to each screen |
| Campus UI components (`4:18627`) | Shared component library (not a page route) | `GetDirectionsButton`, `ViewOnMapButton`, `StatusBadge` variants | Reuse the explicitly named controls consistently |

## 7. Missing screens and interaction coverage

### No frame found for

- Platform Super Administrator dashboard, organization-wide administration, or platform-level settings.
- Dedicated sign-up, forgot-password/reset, verification, or authentication-error pages (the Login frame shows links, but not those destinations).
- Explicit success/error/validation states for Contact, Feedback, Profile, Login, or the admin forms.
- Add/edit flows for floors, rooms, users, and QR records (management/list screens exist, but no matching modal/form frame was identified).
- Empty favourites/feedback states, route-not-found/route-failure state, and map permission/location-denied state.
- A distinct faculty workflow beyond the dashboard frame.

These are gaps in the inspected frame inventory, not necessarily absent from the live prototype or product requirements.

### Interaction verification limits

The audit confirms visible controls and screens, not that prototype links, form validation, permissions, loading transitions, or data mutations work. The metadata and screenshots do not expose enough interaction wiring to verify those behaviors. Validate actual prototype transitions separately before implementation.

## 8. Recommended React folder structure

```text
src/
  app/
    App.tsx
    routes.tsx
  layouts/
    PublicLayout.tsx
    AuthLayout.tsx
    AppShell.tsx
    AdminShell.tsx
  pages/
    public/
      LandingPage.tsx
      AboutPage.tsx
      ContactPage.tsx
    auth/
      LoginPage.tsx
    map/
      CampusMapPage.tsx
      DirectionsPage.tsx
    student/
      StudentDashboardPage.tsx
      FacilitySearchPage.tsx
      BuildingDetailsPage.tsx
      FavouritesPage.tsx
      FeedbackPage.tsx
      ProfilePage.tsx
    faculty/
      FacultyDashboardPage.tsx
    visitor/
      VisitorSearchPage.tsx
      VisitorBuildingDetailsPage.tsx
      VisitorDirectionsPage.tsx
    admin/
      AdminDashboardPage.tsx
      MapManagementPage.tsx
      BuildingManagementPage.tsx
      FloorManagementPage.tsx
      FacilityManagementPage.tsx
      RoomManagementPage.tsx
      UserManagementPage.tsx
      FeedbackManagementPage.tsx
      QrCodeManagementPage.tsx
      ReportsPage.tsx
      CampusSettingsPage.tsx
      AdminSettingsPage.tsx
  components/
    ui/
      Button.tsx
      TextField.tsx
      Select.tsx
      StatusBadge.tsx
      Card.tsx
      DataTable.tsx
      Dialog.tsx
      EmptyState.tsx
    navigation/
      PublicHeader.tsx
      Sidebar.tsx
      MobileMenu.tsx
      Breadcrumbs.tsx
    map/
      MapCanvas.tsx
      MapMarker.tsx
      MapControls.tsx
      MapLegend.tsx
      RoutePlanner.tsx
    facilities/
      FacilityCard.tsx
      FacilityForm.tsx
      SearchFilters.tsx
  assets/
    brand/
    campus-map/
    icons/
  styles/
    tokens.css
```

## 9. Recommended implementation order

1. Establish verified color/type/spacing tokens and shared controls, including the five explicit Figma symbols.
2. Build the public/auth layouts and landing, about, contact, and login pages.
3. Implement campus-map rendering, markers, search/filter, selected-location detail, and loading/error states.
4. Build facility search, building details, and directions; reuse these for visitor mode and student mode.
5. Add student/faculty dashboard shell, favourites, feedback, and profile.
6. Implement admin shell and core CRUD in dependency order: buildings → floors → facilities → rooms.
7. Add feedback review, user management, QR generation, reports, and settings.
8. Apply the 390 px mobile layouts and role-specific mobile menus across every paired screen.
9. Verify prototype interactions, validation, authorization, empty/error states, keyboard access, and map behavior against the live Figma prototype.
