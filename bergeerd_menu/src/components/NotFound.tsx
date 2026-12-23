import { LOGO } from "@/assets/brand";

/** Full-page message for an address that is not part of the site. */
const NotFound = () => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center text-foreground">
    <img src={LOGO} alt="برگرد" className="h-20 w-20 rounded-full object-cover" />
    <h1 className="font-display text-3xl">این صفحه پیدا نشد</h1>
    <p className="max-w-xs font-body text-sm leading-7 text-muted-foreground">
      آدرس رو دوباره بررسی کن، یا منوی برگرد رو ببین.
    </p>
    <a
      href="/"
      className="rounded-full bg-primary px-6 py-2.5 font-body text-sm text-primary-foreground"
    >
      منوی برگرد
    </a>
  </main>
);

export default NotFound;
