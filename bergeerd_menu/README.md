# bergeerd_menu — public website

`bergeerd.ir/`. See the root [README](../README.md) for the full picture.

```
src/
  App.tsx          the page, or "not found" for any other address
  core/            design-independent code
    menu.ts        API loading and offline fallback (useMenu)
    fallback.ts    static copy of the menu
    types.ts       Menu, MenuItem, MenuSectionData, Contact
    format.ts      Persian digits, tel:/Instagram links
  themes/ember/    the design
  seasonal/        the Christmas layer and its switch (season.ts)
  assets/          original photos and logos; web/ holds the ones the site loads
```

```bash
cp .env.example .env    # VITE_API_URL=http://localhost:8080/api
npm ci
npm run dev             # http://localhost:3000
npm run typecheck && npm run lint && npm run build
```

`DEPLOYMENT.md` records the original (retired) server setup; current
deployment is `deploy/deploy.sh menu` (root README, "Production").
