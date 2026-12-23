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

Burger and sandwich cards show their layers from the start. Only a click or tap
closes one (and opens it again); scrolling never does. This is part of the
site, not of the Christmas theme (`MenuCard.tsx`).

There is one menu. The contact details on the site (address, phone, hours,
map, Instagram) are fields of the only record in `branches`, a collection from
when the site had several locations.

### Christmas theme, and removing it

A temporary layer on the original colours: snow, string lights, snow caps, the
mascot in a Santa hat, and no floating ingredients in the hero. It is on while
`<html>` in `bergeerd_menu/index.html` has `data-season="christmas"`. Its code
and images are all in `bergeerd_menu/src/seasonal/`, used from five places.

**To remove it completely** (rehearsed on 2026-12-23: builds, nothing left over,
same pixels as the original design):

1. `git tag christmas-2026 && git push origin christmas-2026`, to be able to
   reuse the theme next year.
2. In `bergeerd_menu/`:
   - delete `src/seasonal/`
   - `index.html`: remove ` data-season="christmas"`, the comment above it and
     the `[data-season="christmas"] .intro-logo` rule
   - `src/main.tsx`: remove the `christmas.css` import
   - `src/assets/brand.ts`: export the `web/` images only: `mascot-small.webp`
     as `LOGO`, `mascot.webp` as `LOGO_LARGE`, `mascot-animated.webp` as
     `LOGO_ANIMATED` and `mascot-still.webp` as `LOGO_STILL`; remove the hat
     and `isChristmas`
   - `src/themes/ember/components/Hero.tsx`: remove the `isChristmas` import and
     the `!isChristmas &&` in front of `FLOATERS.map`
3. `npm run typecheck && npm run build`, then
   `grep -rniE 'christmas|seasonal|data-season|xmas' src index.html dist` must
   find nothing.
4. Remove this section, commit, push to `main`, run `deploy/deploy.sh menu`.
5. Check the live site on a phone and a desktop width: no snow, lights, hills,
   snow caps or hat; six floating ingredients in the hero (four on phones); all
   burger cards still open by default.

To only switch it off on the live site, at once:

```bash
ssh arisan@109.122.254.194 "sed -i 's/ data-season=\"christmas\">/>/' /opt/bergeerd/web/index.html"
```

**Reference copy of the original.** The site as it was before Christmas is kept
twice, to compare with: the git tag `pre-christmas-2026` (commit `1106fa2`,
source and original assets) and `/opt/bergeerd/pre-christmas-2026/` on the
server (the build that was live; deploys never delete it). Do not put it back
as it is: its burger cards only open while scrolling, and it is much slower.

### Images and speed

Most visitors open the site on a phone, so keep downloads small.

- The intro is plain HTML and CSS in `index.html`, so it is on screen before the
  JavaScript has arrived; `src/lib/intro.ts` lifts it when the page is ready. The
  build moves the stylesheet below it (`vite.config.ts`) so that it does not wait
  for that either.
- The waving mascot (`LOGO_ANIMATED`) is 255 KB and does not get smaller by
  encoding it again. The hero shows its first frame (`LOGO_STILL`, 8 KB) until it
  has arrived. If the animation changes, export its first frame again.
- The CDN sends the JavaScript before the images. So the intro's logo is built
  into the page and `LOGO_STILL` into the script; keep both under 10 KB.
- The logos are flat colours: reduced to 8 colours and 8 levels of transparency,
  lossless WebP is a third of the size and looks the same.
- Menu photos wait for that animation, or for the first scroll
  (`src/lib/photoHold.ts`).
- Phones get no glass blur and one layer of snow instead of two. The snow made
  the browser redraw every blur on every frame.

- `src/assets/web/` holds what the site loads: photos as WebP (1200 px, quality
  85), logos as lossless WebP, the font as WOFF2. `src/assets/` keeps the
  originals, which also seed an empty database.
- The admin panel resizes a photo in the browser before uploading it
  (`bergeerd_admin/src/lib/shrinkPhoto.ts`).
- Photos uploaded before that are over 1 MB. On the server, nginx serves
  `/opt/bergeerd/web/photos/<file>.webp` in their place when it exists; the
  originals stay in MinIO. Deleting `web/photos/` only makes the site slower.
- Glass (`backdrop-filter`) and large blurred shadows are expensive on phones:
  see the comments in `MenuCard.tsx` and `MenuBackdrop.tsx` before changing them.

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
| GET, PUT, DELETE | `/api/admin/menu/:id` | |
| GET, POST | `/api/admin/categories` | |
| GET, PUT, DELETE | `/api/admin/categories/:id` | |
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
