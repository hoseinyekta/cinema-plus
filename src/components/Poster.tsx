/* eslint-disable @next/next/no-img-element */
function hue(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export default function Poster({ title, src, className = "" }: { title: string; src: string | null; className?: string }) {
  if (src) {
    return <img src={src} alt={`پوستر فیلم ${title}`} className={`object-cover ${className}`} loading="lazy" />;
  }
  const h = hue(title);
  return (
    <div
      role="img"
      aria-label={`پوستر فیلم ${title}`}
      className={`relative grid place-items-center overflow-hidden p-4 text-center ${className}`}
      style={{ background: `linear-gradient(160deg, hsl(${h} 70% 28%), hsl(${(h + 60) % 360} 70% 12%))` }}
    >
      <div className="absolute inset-0 opacity-30" style={{ background: "radial-gradient(circle at 30% 20%, #fff3, transparent 55%)" }} />
      <div className="relative">
        <div className="mb-3 text-4xl">🎬</div>
        <div className="text-lg font-black leading-snug text-white drop-shadow">{title}</div>
      </div>
    </div>
  );
}
