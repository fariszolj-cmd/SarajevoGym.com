# Progress

## Current status
- Project initialized in the root of the requested GitHub repository path and linked to the GitHub remote: https://github.com/fariszolj-cmd/SarajevoGym.com
- The Vite React + TypeScript foundation is installed and the long-term SarajevoGym feature structure is in place.
- Core app pages, route structure, gym discovery flow, map integration, and i18n-driven layout have been implemented.
- Admin gym management and persistence have been added with local data storage, validation via Zod, and list/detail integration.
- The UI has been modernized to a more polished, editorial, dark-and-warm style with clearer hierarchy and better spacing.
- Authentication-ready architecture has been added with an auth context, login flow, and admin-only route guard for future Supabase integration.
- Favorites now have a saved-list page, and the home page has responsive quick filters and a 10-BAM price selector capped at 150 BAM.
- A Supabase Postgres/PostGIS initial schema and row-level security policies have been prepared, with environment configuration and setup guidance.
- Gym and favorites UI now use asynchronous repository contracts and TanStack Query, with validated localStorage adapters selected centrally in `src/features/gyms/repositories.ts`.
- The owner reports that Google sign-in works and the owner account has the admin role. The current checkout does not contain ignored `.env.local`, so local development currently uses localStorage until the Supabase public URL and anon key are configured.
- Gym and favorites now select Supabase-backed repositories when project configuration is present; localStorage remains the fallback when it is absent.
- Admin gym saves use a security-invoker database function in `20261104010000_atomic_gym_upsert.sql` so the gym and its related price/amenity/photo data update atomically under existing RLS rules.
- Admin role assignment is restricted to the owner through the database; the admin UI and RPC for promoting accounts have been removed, with migration `20261104030000_database_only_admin_roles.sql`.
- The owner confirmed the original three Supabase migrations have been applied to the hosted project; the database-only role migration is pending, and real admin CRUD and normal-user RLS flows remain to be verified.
- Anonymous browser verification confirms public gym reads succeed, the Admin navigation link is hidden, and direct `/admin` access is denied. Anonymous Supabase profile reads return no rows, and an anonymous gym insert is denied with HTTP 401 / PostgreSQL code `42501`.
- Earlier anonymous browser verification preceded the owner's confirmation that the remaining migrations were applied; do not treat it as verification of the authenticated save or promotion flows.
- Privacy and prototype-use pages, translated route metadata, a branded favicon, and install metadata are in place. These pages describe the current demo and are not legal advice.
- Admin now has explicit Edit/Delete actions with hover feedback and deletion confirmation. Gym URLs are generated from names, editor notes appear only when editing, and the 1200x630 favicon-branded Open Graph/Twitter share image and metadata are in place; live preview behavior still depends on the domain serving the new image.
- Admin gym features now use bilingual checklists for facilities/classes and training focus; discovery filters support selecting multiple options and require all selections to match.
- Gym cover photos are stored independently from gallery photos. Apply `20261208020000_gym_cover_photo.sql` after the photo-storage migration to add the column and atomic save RPC.
- Discovery filters render outside their controls; gym cards/details now link to phone calls and maps, and a 2–3 gym comparison view covers prices, verification date, features, hours, and distance. Listing and price surfaces show the gym-level verification date.
- Gym reads now default a missing `cover_photo` column to null, and saves without a main photo fall back to the existing `save_gym` RPC until the cover migration is applied; covered-photo saves explain the required migration.
- Language selection uses a single large toggle. Admins can add up to six optimized gym photos to Supabase Storage; the ordered public URLs are saved in `gym_photos` and shown on discovery, saved, and detail views. Apply `20261208010000_gym_photo_storage.sql` to enable hosted uploads.
- Editor notes have been removed from the gym model, validation, admin form, seed data, detail page, and Supabase mapper. Migration `20261208000000_remove_editor_notes.sql` drops the database column and updates the save function; apply it to the hosted project before using the latest admin UI there.
- Privacy and terms summaries now describe SarajevoGym as a live Cloudflare-hosted project with Supabase-backed production data and basic Google profile sign-in; legal review remains outstanding.
- Privacy and SEO copy now explicitly describes SarajevoGym as a fully functioning application, not a prototype; admin metadata no longer identifies the production admin surface as a demo.
- CI is configured to run lint, tests, and a production build. Repository tests cover the local gym and favorites adapters.
- The discovery page now pairs a sticky map with a single-column results panel on wide screens, stacks them on mobile, and uses locally generated abstract card artwork without adding gym facts or image services.
- Keyboard, focus, form, contrast, and live-status improvements have been applied across the main flows. A 320px browser check confirmed no horizontal overflow.
- If a visitor denies or cannot provide location, gym discovery continues to show all matching listings; distance sorting is disabled, the sort falls back to recommendations, distance labels are hidden, and an accessible localized status explains the limitation. Browser checks verified this with mocked listings and verified distance sorting/labels still work when location is available.
- Google OAuth sign-in is wired through Supabase Auth, with profile-backed roles, safe user-role defaults for new accounts, and bilingual setup/error messaging. The owner has confirmed successful Google sign-in and admin access.
- The profile page shows account details and saved gyms, with profile, switch-account, and sign-out actions in navigation. Age confirmation is optional after sign-in; only the timestamp is stored through `confirm_account_age()`. Apply `20261210000000_age_confirmation.sql` to enable it in Supabase.
- Login now detects Supabase ban-related OAuth callback errors and shows a localized blocking warning; rejected accounts remain unauthenticated.
- Added a profile page showing account details and saved gyms, plus signed-in profile/switch-account/sign-out navigation. Google sign-in now requires a birth-year confirmation; only the confirmation timestamp is stored through a restricted RPC. Apply `20261210000000_age_confirmation.sql` before production sign-in.
- The current lint, all 7 tests, and TypeScript/Vite production build checks pass.
- Secondary pages are lazy-loaded by route so the admin page code is not part of the visitor route bundle. A translated route-loading status is provided, and programmatic route focus has a visible outline.
- GitHub Pages deployment workflow is added for the public `SarajevoGym.com` repository, including project-site routing, React Router fallback, and build-time Supabase variables; repository settings and variables still need configuring.
- Gyms can be saved as hidden drafts. Drafts need only a name and location; publishing still requires address, phone, descriptions, a price and a verification date. Visitor pages show only published gyms, the admin list shows drafts first with a badge, and draft detail pages show an admin-only notice. Apply `20261215000000_gym_draft_status.sql` to enable draft saves in Supabase; until then only published manual gyms can be saved.
- Admin can import Sarajevo gyms from OpenStreetMap (Overpass API, with a mirror fallback) as hidden drafts. Re-imports skip gyms with the same OSM id or an existing gym with the same name. Imported gyms show the required © OpenStreetMap contributors attribution on their detail page. A dry run against live data on 2026-12-15 produced 7 valid drafts (OSM coverage of Sarajevo gyms is thin; most have no address, phone or prices).
- Admin quick add: a "Find location from address" button fills latitude/longitude via Nominatim (bounded to Sarajevo, cached, at most 1 request per second, lazy-loaded). Combined with drafts, a gym can be saved with just a name and address and completed later.
- The home page starts with a click-only Gym Finder (`src/features/finder/`): 4–5 questions (goal, level, budget, distance when location is shared, must-have extras) and a ranked top 3 with match percentages and "why it matches" reasons. Scoring uses only admin-entered amenities, best-for tags, monthly price, distance and the recommended flag; gyms within budget always rank above over-budget ones, which are labeled. Unit tests cover the ranking. Not yet checked in a real browser at 360px and 1280px.

## Next step
- Check the Gym Finder in a browser at 360px and 1280px (keyboard, focus and screen reader flow included).
- Apply `20261215000000_gym_draft_status.sql` to the hosted Supabase project.
- Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as GitHub Actions repository variables; set GitHub Pages source to GitHub Actions; add the Pages `/login` URL to Supabase Auth's allowed redirects. Push the deployment configuration and verify the published site.
- Connect this checkout to Supabase by creating `.env.local` with the project URL and anon/public key, then verify Google sign-in and admin gym CRUD with the real admin account. Use and remove a clearly labeled temporary test gym rather than adding unverified listings.
- Apply `20261104030000_database_only_admin_roles.sql` to the hosted project so role assignment remains owner-only in the database.
- Do not seed or publish real gym facts; the owner will enter verified listings manually.
- Choose a hosting provider and complete its deployment configuration; the current app has not been deployed.
- Review the demo legal disclosures with appropriate counsel before treating them as production policies.
- Continue final form, error-state, and mobile interaction checks without introducing paid services or external gym-image dependencies.

## Decisions
- Gym data must not be scraped from Google Maps, Apple Maps or other sources whose terms forbid it. OpenStreetMap (ODbL, attribution required) is the only automated source; everything else is entered by the owner after verification.
- Draft gyms use the existing `gyms.status` column and RLS policy (visitors read only `published`). The `source` column records provenance: `manual` or `osm:<type>/<id>`.
- Stack selected: Vite + React + TypeScript + React Router + TanStack Query + Tailwind + Leaflet + Zod + i18next.
- Primary app direction: full long-term gym finder experience with a clean feature-based architecture.
- Default locale assumptions: Bosnian / English and BAM currency for Sarajevo-focused UX.
- Admin and public app surfaces are separated into explicit route modules to keep the structure scalable.
- Local storage-backed repositories remain available when Supabase is unconfigured.
- Auth is intentionally implemented behind a small role-based abstraction so the app can evolve cleanly toward Supabase or a custom backend without rewriting UI flows.
- Supabase schema setup is versioned in `supabase/migrations/`; the browser app must use only the anon/public key and rely on RLS.
- Hosting direction for the shareable public demo is GitHub Pages on the free public-repository plan; project-site routing uses `/SarajevoGym.com/`.
- Visual direction: flat, high-contrast, warm-neutral editorial design rather than generic blue gradients or template styling.
- Data integrity constraint: only publish verified gym information. Any temporary permission-test listing must be clearly labeled and removed after testing.
