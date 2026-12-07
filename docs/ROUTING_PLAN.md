# Routing Plan

## Route conventions

- Desktop and mobile frames for the same screen use one responsive React route.
- `:campusId` is a UUID from the selected campus; it is not an institution slug.
- Public campus routes are visitor-safe; workspace routes require an active matching membership. Database RLS remains authoritative.
- Loading, unavailable, empty, and zoomed states are states of an existing route, not separate routes.

## Runtime route map

| Route | Screen / access |
|---|---|
| `/` | Public landing |
| `/about`, `/contact` | Public pages |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth pages; the latter three extend beyond the audited frames |
| `/map`, `/facilities` | Public campus chooser; preserves search/category query into a selected campus |
| `/campus/:campusId/map` | Visitor published map |
| `/campus/:campusId/facilities` | Visitor public facility search |
| `/campus/:campusId/buildings/:buildingId` | Visitor building/floor directory |
| `/campus/:campusId/directions` | Visitor directions |
| `/campus/:campusId/announcements` | Public announcements |
| `/app` | Redirect to first active membership workspace |
| `/app/:campusId/student` | Student dashboard |
| `/app/:campusId/student/map`, `/facilities`, `/buildings`, `/buildings/:buildingId`, `/directions`, `/favourites`, `/feedback`, `/profile`, `/announcements` | Student workspace |
| `/app/:campusId/faculty` | Faculty dashboard |
| `/app/:campusId/faculty/map`, `/facilities`, `/buildings`, `/buildings/:buildingId`, `/directions`, `/favourites`, `/feedback`, `/profile`, `/announcements` | Faculty namespace reuses campus discovery pages |
| `/admin/:campusId` | Campus administrator dashboard |
| `/admin/:campusId/map`, `/buildings`, `/floors`, `/facilities`, `/rooms`, `/users`, `/feedback`, `/qr`, `/reports`, `/campus-settings`, `/settings` | Campus administrator |
| `/qr/:token` | Public QR landing; only active QR codes for publicly accessible locations resolve |
| `*` | Not-found page |

## All 78 Figma frames mapped

Each desktop/mobile pair below shares one page/route and responsive layout. The single component sheet and three mobile-only menu frames are not standalone routes.

| Figma frames | React route/page | Reusable page structure |
|---|---|---|
| Landing `4:2` / mobile `4:34820` | `/` — `HomePage` | `PublicLayout`, search, local campus art, directory tiles, steps |
| About `4:11` / mobile `4:35773` | `/about` — `AboutPage` | Public layout and feature cards |
| Contact `4:14` / mobile `4:35827` | `/contact` — `ContactPage` | Public layout, form fields, campus feedback insert |
| Login `4:5` / mobile `4:35114` | `/login` — `LoginPage` | Public layout, auth form |
| Student dashboard `4:17` / mobile `4:35883` | `/app/:campusId/student` | `WorkspaceLayout`, dashboard panels |
| Student search `4:20` / mobile `4:36506` | `/app/:campusId/student/facilities` | Search/filter/results/cards |
| Student building `4:23` / mobile `4:36704` | `/app/:campusId/student/buildings/:buildingId` | Building summary/floor directory |
| Student directions `4:26` / mobile `4:36918` | `/app/:campusId/student/directions` | Route planner/map/path |
| Favourites `4:29` / mobile `4:37516` | `/app/:campusId/student/favourites` | Saved-location list |
| Student feedback `4:32` / mobile `4:37667` | `/app/:campusId/student/feedback` | Form/history |
| Profile `4:35` / mobile `4:37783` | `/app/:campusId/student/profile` | Account/preferences form |
| Faculty dashboard `4:38` / mobile `4:37887` | `/app/:campusId/faculty` | Faculty workspace dashboard |
| Visitor search `4:42179` / mobile `4:42370` | `/campus/:campusId/facilities` | Public search/results |
| Visitor building `4:42484` / mobile `4:42707` | `/campus/:campusId/buildings/:buildingId` | Public building/floor details |
| Visitor directions `4:42853` / mobile `4:43468` | `/campus/:campusId/directions` | Public route planner |
| Admin dashboard `4:41` / mobile `4:38510` | `/admin/:campusId` | Metrics/recent feedback |
| Map management `4:44` / mobile `4:38713` | `/admin/:campusId/map` | Map upload/publish/marker/route editor |
| Building management `4:47` / mobile `4:39334` | `/admin/:campusId/buildings` | Data table and record dialog |
| Floor management `4:50` / mobile `4:39633` | `/admin/:campusId/floors` | Floor CRUD; floor map is managed on map page |
| User management `4:59` / mobile `4:40286` | `/admin/:campusId/users` | Membership list/editor |
| Feedback management `4:62` / mobile `4:40543` | `/admin/:campusId/feedback` | Feedback inbox/status |
| QR management `4:65` / mobile `4:40769` | `/admin/:campusId/qr` | QR target form/list |
| Reports `4:68` / mobile `4:40922` | `/admin/:campusId/reports` | Facility and feedback summary charts |
| Campus settings `4:71` / mobile `4:41192` | `/admin/:campusId/campus-settings` | Campus identity/public visibility |
| Admin settings `4:74` / mobile `4:41311` | `/admin/:campusId/settings` | Current administrator details |
| Add building `4:86` / mobile `4:41708` | Buildings route, add dialog | Shared record dialog |
| Edit building `4:45897` / mobile `4:46018` | Buildings route, edit dialog | Shared record dialog |
| Review feedback `4:92` / mobile `4:41965` | Feedback route, review action | Feedback status workflow |
| Explore map `4:8` / mobile `4:35179` | Campus map route | Map/search/legend |
| Zoomed map `4:44536` / mobile `4:45167` | Same campus map route | User-controlled zoom state |
| Loading map `4:80` / mobile `4:41531` | Same campus map route | Loading state |
| Map unavailable `4:83` / mobile `4:41618` | Same campus map route | Empty/unavailable state |
| Facility management `4:53` / mobile `4:39801` | `/admin/:campusId/facilities` | Facility CRUD table |
| Room management `4:56` / mobile `4:40058` | `/admin/:campusId/rooms` | Room CRUD table |
| Edit facility `4:89` / mobile `4:41831` | Facilities route, edit dialog | Shared record dialog |
| Add facility `4:46064` / mobile `4:46194` | Facilities route, add dialog | Shared record dialog |
| Empty results `4:77` / mobile `4:41427` | Search route, empty state | Shared search and `EmptyState` |
| Public menu mobile-only `4:42085` | Public layout mobile drawer | `PublicLayout` |
| Campus menu mobile-only `4:42103` | Student/faculty mobile drawer | `WorkspaceLayout` |
| Admin menu mobile-only `4:42136` | Admin mobile drawer | `WorkspaceLayout` |
| Campus UI components `4:18627` | No route | Shared button and status components |

## Mapping caveats

- The Figma sheet shows visible design states, not verified links or validation behavior.
- There is no Platform Super Administrator frame or route.
- Registration, password reset, and QR routes exist in code but are not paired with dedicated audited frames.
- Some Figma-specific destination labels are illustrative; runtime content is sourced from the configured campus database rather than hard-coded sample campus records.
