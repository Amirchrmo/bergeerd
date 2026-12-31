# Bergeerd — menu website, admin panel & API

The public menu site (bergeerd.ir), its admin panel and the REST API behind
them.

| URL | Shows |
| --- | --- |
| `bergeerd.ir/` | the website: what the printed QR codes open |
| `bergeerd.ir/admin/` | admin panel |
| `bergeerd.ir/api/…` | REST API |

```
 bergeerd_menu (React)            bergeerd_admin (React)
 /                                /admin/
   │ GET /api/branches/default/menu  │ /api/admin/* (JWT)
   └──────────────┬──────────────────┘
                  ▼
           bergeerd_api (Go, Gin)
             │            │
         MongoDB        MinIO (photos)
       db: bergeerd     bucket: bergeerd
```

## Repository layout

| Folder | What it is |
| --- | --- |
| `bergeerd_api/` | Go (Gin) REST API: menu, categories, auth, image upload |
| `bergeerd_admin/` | Admin panel (React + Vite + Tailwind) |
| `bergeerd_menu/` | Public website (React + Vite + Tailwind) |
| `deploy/` | Deploy/rollback scripts and copies of the server's compose and nginx config |

## Website

The page is in `bergeerd_menu/src/themes/ember/`; `src/core/` loads the menu
and holds the offline copy (`fallback.ts`). The site renders that copy at once
while the API loads and keeps showing it if the API is unreachable, so a
scanned QR code always opens a menu. Its prices are only as recent as the file.

Cards show the item's photo. If the item has animation layers, a click or tap
takes it apart into them, and another one puts it back together; scrolling never
does either (`MenuCard.tsx`). The layers are stored with the item (`layers`, top
to bottom) and chosen in the admin panel; the description has no influence on
them, and an item without layers is just a photo.

## Admin panel

`bergeerd_admin/`, in Persian, made for phones first.

- **Order.** Items and categories are put in order by dragging their handle
  (`components/Sortable.tsx`). The API numbers them 1, 2, 3… itself: a new or
  moved item goes last in its category, and the gap it leaves is closed. Nobody
  types these numbers.
- **Layers.** The editor (`components/LayerEditor.tsx`) takes the pictures and
  the way they stack from the website's own `burger/layers.ts`, so its preview is
  what visitors get. The panel therefore only builds with `bergeerd_menu/` next
  to it, and both must be deployed after a layer is added. `lib/layers.ts` has
  each layer's name and group; the build fails if one is missing there.
- **Data.** `menu.tsx` holds the whole menu for all pages and every change to it.

There is one menu. The contact details on the site (address, phone, hours,
map, Instagram) are fields of the only record in `branches`, a collection from
when the site had several locations.

### Christmas theme

`main` is the website itself, without Christmas. The branch `christmas` is
`main` plus one layer: snow and string lights in the hero, snow caps, and the
mascot in a Santa hat. **Until the season is over, the live site is deployed from
`christmas`**; a `deploy.sh menu` from `main` takes the theme off.

Make every other change on `main`, then bring it to the live site:

```bash
git switch christmas && git merge main && git push && deploy/deploy.sh menu && git switch main
```

**When Christmas is over**, put the base site live, look at it on a phone and a
desktop width, and only then delete the branch:

```bash
git switch main && git pull && deploy/deploy.sh menu
git branch -D christmas && git push origin --delete christmas
```

**Reference copy of the original.** The site as it was before Christmas is kept
twice, to compare with: the git tag `pre-christmas-2026` (commit `1106fa2`,
source and original assets) and `/opt/bergeerd/pre-christmas-2026/` on the
server (the build that was live; deploys never delete it). Do not put it back
as it is: its burger cards open while scrolling, and it is much slower.

### Images and speed

Most visitors open the site on a phone, so keep downloads small.

- The intro is plain HTML and CSS in `index.html`, so it is on screen before the
  JavaScript has arrived; `src/lib/intro.ts` lifts it when the page is ready. The
  build moves the stylesheet below it (`vite.config.ts`) so that it does not wait
  for that either.
- The waving mascot (`LOGO_ANIMATED`) is 121 KB: white only, 8 levels of
  transparency, lossless. The hero shows its first frame (`LOGO_STILL`, 4 KB)
  until it has arrived. If the animation changes, export its first frame again.
- The CDN sends the JavaScript before the images. So the intro's logo is built
  into the page and `LOGO_STILL` into the script; keep both under 10 KB.
- The logos are flat colours: reduced to 8 colours and 8 levels of transparency,
  lossless WebP is a third of the size and looks the same.
- Menu photos wait for that animation, or for the first scroll
  (`src/lib/photoHold.ts`).
- When nothing moves, nothing may be drawn. Anything endless belongs in a section
  that pauses it off the screen (`useIdle`), and stays small: one moving layer
  the size of the screen keeps a laptop's graphics chip 40% busy.
- Animate `transform` and `opacity` only, with CSS or with Motion's `transform`
  string, and never from the scroll position. The browser then moves pictures it
  already has instead of drawing them again.
- Only the navigation bar blurs what is behind it (`.glass-blur`), and only on
  desktops.
- The burger layers are pictures (`src/assets/web/layers/`), fetched after
  the card's photo, or first of all once it is tapped. `scripts/burger-layers.py`
  made them and says how to make more.
- `src/assets/web/` holds what the site loads: photos as WebP (1200 px, quality
  85), logos as lossless WebP, the font as WOFF2. `src/assets/` keeps the
  originals. Both seed an empty database: `web/{toppings,drinks,sauces}/`, and
  the originals for everything else.
- The admin panel resizes a photo in the browser before uploading it
  (`bergeerd_admin/src/lib/shrinkPhoto.ts`).
- Photos uploaded before that are over 1 MB. On the server, nginx serves
  `/opt/bergeerd/web/photos/<file>.webp` in their place when it exists; the
  originals stay in MinIO. Deleting `web/photos/` only makes the site slower.
- Large blurred shadows are expensive on phones: see the comment in
  `MenuBackdrop.tsx` before changing them.

## API

Public (no auth, never cached):

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/health` | `{"status":"ok"}` |
| GET | `/api/branches/default/menu` | `{"data":{"branch":{contact details…},"sections":[…]}}`. Keep this path: copies of the site that are still open or cached use it, and fall back to old prices without it |
| GET | `/api/menu` | the `sections` alone |

A section is `{ "category", "title", "order", "items": [ … ] }`: active
categories in order, each with its active items in order.

Admin (`Authorization: Bearer <jwt>` from `POST /api/auth/login`):

| Method | Path | Notes |
| --- | --- | --- |
| GET, POST | `/api/admin/menu` | |
| GET, PUT, DELETE | `/api/admin/menu/:id` | `layers`: `[{ "kind", "label" }]`, top to bottom, at most 14 |
| PUT | `/api/admin/menu/order` | `{ "category", "ids": […] }`: the items of a category, first to last; returns the whole menu |
| GET, POST | `/api/admin/categories` | |
| GET, PUT, DELETE | `/api/admin/categories/:id` | |
| PUT | `/api/admin/categories/order` | `{ "ids": […] }`, first to last; returns the categories |
| POST | `/api/admin/upload` | multipart field `image`, max 10 MB, returns `{url,…}` |

Invalid input returns `400 {"error":"validation failed","fields":{…}}`.

## Local development

Prerequisites: Go 1.22+, Node 18+, and MongoDB + MinIO on `localhost:27017` /
`localhost:9000` (`dev-up.sh` expects the Docker containers `sansyar-mongo`
and `sansyar-minio`).

```bash
cp bergeerd_api/.env.example bergeerd_api/.env       # set JWT_SECRET (openssl rand -base64 48)
cp bergeerd_admin/.env.example bergeerd_admin/.env
cp bergeerd_menu/.env.example bergeerd_menu/.env
(cd bergeerd_admin && npm ci) && (cd bergeerd_menu && npm ci)
./dev-up.sh      # API :8080, admin :5173, website :3000 (./dev-down.sh stops them)
```

On an empty database the API seeds the contact details, the categories, an
admin user (`ADMIN_USERNAME` / `ADMIN_PASSWORD`) and, with `SEED_MENU=true`,
the menu (photos uploaded from `SEED_IMAGES_DIR`, which `dev-up.sh` points at
`bergeerd_menu/src/assets`).

Checks:

```bash
cd bergeerd_api && go vet ./... && go test ./...
#   integration tests (throwaway database):
#   BERGEERD_TEST_MONGO_URI=mongodb://localhost:27017 go test ./...
cd bergeerd_admin && npm run build
cd bergeerd_menu && npm run typecheck && npm run lint && npm run build
```

## Production

Server: Arisan-Srv (`arisan@109.122.254.194`), stack in `/opt/bergeerd`
(`deploy/docker-compose.yml`): `bergeerd-api` and `bergeerd-nginx`, on the
shared `data-net` (MongoDB `mongo`, MinIO `minio` from `/opt/infra`) and
`proxy-net` (the `edge` proxy, behind the ParsPack CDN). `bergeerd-nginx`
(`deploy/nginx/default.conf`) serves the website from `web/`, the admin panel
from `web/admin/`, proxies `/api/` and serves the photos at `/bergeerd-minio/`.

```bash
deploy/deploy.sh api      # 1st: DB backup → backups/, Go binary → /opt/bergeerd/api, restart, health check
deploy/deploy.sh admin    # 2nd: admin panel → web/admin/
deploy/deploy.sh menu     # 3rd: website → web/ (snapshots the live site first)
deploy/rollback.sh        # restore the previous website snapshot (--list to choose)
```

To change the nginx config, write into the existing file (it is bind-mounted,
so replacing it has no effect), then test and reload:

```bash
ssh arisan@109.122.254.194 'cd /opt/bergeerd/nginx && cp default.conf default.conf.bak-$(date +%Y%m%d-%H%M%S) && cat > default.conf \
  && docker exec bergeerd-nginx nginx -t && docker exec bergeerd-nginx nginx -s reload' < deploy/nginx/default.conf
```

To roll back the API: `cp bergeerd-api.prev bergeerd-api && docker compose up -d
--build api` (in `/opt/bergeerd/api`, compose from `/opt/bergeerd`).

Production API environment (`/opt/bergeerd/api.env`): `APP_ENV=production`,
`JWT_SECRET`, `ADMIN_USERNAME`/`ADMIN_PASSWORD`, `SEED_MENU=false`,
`MONGO_URI=mongodb://mongo:27017`, `MONGO_DATABASE=bergeerd`,
`MINIO_ENDPOINT=minio:9000`, MinIO credentials, `MINIO_BUCKET=bergeerd`,
`MINIO_PUBLIC_URL=https://bergeerd.ir/bergeerd-minio`,
`CORS_ORIGINS=https://bergeerd.ir,https://www.bergeerd.ir`.

## Security notes

- Use a strong `JWT_SECRET` and change the default admin password.
- MongoDB runs without auth and is reachable only on the internal `data-net`.
- The MinIO bucket allows anonymous reads (the website loads photos directly);
  writes need the credentials in `/opt/infra/.env`.
