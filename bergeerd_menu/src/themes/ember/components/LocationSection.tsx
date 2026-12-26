import { useEffect, useState } from "react";
import { Clock, MapPin, Navigation, Phone } from "lucide-react";
import { telHref } from "@/core/format";
import type { Contact } from "@/core/types";

/**
 * Whether the map's server can be reached from this browser. A blocked or
 * offline iframe shows the browser's own error page and reports nothing, so the
 * server is asked first; until it answers, the section shows its local card.
 */
const useReachable = (url: string) => {
  const [reachable, setReachable] = useState(false);
  useEffect(() => {
    setReachable(false);
    if (!url) return;
    let current = true;
    const check = async () => {
      try {
        await fetch(new URL("/favicon.ico", url), { mode: "no-cors", cache: "no-store" });
        if (current) setReachable(true);
      } catch {
        // Offline, blocked, or not an address: the local card stays.
      }
    };
    check();
    window.addEventListener("online", check);
    return () => {
      current = false;
      window.removeEventListener("online", check);
    };
  }, [url]);
  return reachable;
};

/**
 * "Visit us" section: the map embed and contact cards. Parts without details
 * are left out.
 */
const LocationSection = ({ contact }: { contact: Contact }) => {
  const { address, phone, hours, mapUrl, mapEmbedUrl } = contact;
  const mapReachable = useReachable(mapEmbedUrl);
  if (!address && !phone && !hours && !mapEmbedUrl) return null;

  return (
    <section id="location" className="scroll-mt-24 py-16">
      <div className="container mx-auto px-4">
        {/* Heading */}
        <div className="reveal mb-10 text-center">
          <span className="glass mb-3 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-body text-xs text-white">
            <MapPin className="h-3.5 w-3.5" />
            ما رو پیدا کن
          </span>
          <h2 className="font-persian text-4xl font-black text-foreground md:text-5xl">
            <span className="text-gradient-red">کجا هستیم؟</span>
          </h2>
        </div>

        <div className="grid items-stretch gap-6 lg:grid-cols-5">
          {/* Map */}
          {mapEmbedUrl && (
            <div className="reveal reveal-right lg:col-span-3">
              <div className="glass-dark group relative h-full min-h-[320px] overflow-hidden rounded-3xl p-1.5">
                {mapReachable ? (
                  <iframe
                    src={mapEmbedUrl}
                    title="موقعیت برگرد"
                    width="100%"
                    height="100%"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    style={{
                      border: 0,
                      minHeight: "320px",
                      filter: "grayscale(0.3) contrast(1.05)",
                    }}
                    allowFullScreen
                    className="absolute inset-1.5 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)] rounded-[1.25rem] transition-all duration-500 group-hover:grayscale-0"
                  />
                ) : (
                  <div className="absolute inset-1.5 flex flex-col items-center justify-center gap-4 rounded-[1.25rem] bg-black/30 p-6 text-center">
                    <span className="grid h-16 w-16 place-items-center rounded-2xl bg-primary text-white">
                      <MapPin className="h-8 w-8" />
                    </span>
                    {address && (
                      <p className="font-persian text-lg font-bold text-foreground">{address}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Info cards */}
          <div
            className={`reveal reveal-left flex flex-col gap-4 ${mapEmbedUrl ? "lg:col-span-2" : "lg:col-span-5"}`}
          >
            {address && (
              <InfoCard
                Icon={MapPin}
                title="آدرس"
                lines={[address]}
                href={mapUrl || undefined}
                cta="مسیریاری"
              />
            )}
            {phone && (
              <InfoCard Icon={Phone} title="تماس" lines={[phone]} href={telHref(phone)} ltr />
            )}
            {hours && <InfoCard Icon={Clock} title="ساعت کاری" lines={[hours]} />}
          </div>
        </div>
      </div>
    </section>
  );
};

interface InfoCardProps {
  Icon: typeof MapPin;
  title: string;
  lines: string[];
  href?: string;
  cta?: string;
  ltr?: boolean;
}

const InfoCard = ({ Icon, title, lines, href, cta, ltr }: InfoCardProps) => (
  <div className="glass-dark group flex items-center gap-4 rounded-2xl p-5 transition-transform duration-300 hover:-translate-y-0.5">
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-white shadow-[inset_0_1px_0_hsl(0_0%_100%/0.35)] transition-transform duration-300 group-hover:scale-110">
      <Icon className="h-5 w-5" />
    </span>
    <div className="min-w-0 flex-1">
      <h4 className="font-persian text-sm text-muted-foreground">{title}</h4>
      {lines.map((l, i) => (
        <p
          key={i}
          className="font-persian text-base font-bold text-foreground"
          style={ltr ? { direction: "ltr", textAlign: "right" } : undefined}
        >
          {l}
        </p>
      ))}
    </div>
    {href && cta && (
      <a
        href={href}
        target={href.startsWith("http") ? "_blank" : undefined}
        rel="noopener noreferrer"
        className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5 font-persian text-xs text-white transition-colors hover:bg-white/15"
      >
        <Navigation className="h-3.5 w-3.5" />
        {cta}
      </a>
    )}
  </div>
);

export default LocationSection;
