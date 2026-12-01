import type { SVGProps } from "react";

/*
  Fiado icon system
  1) Line icons (UI, tab bar, buttons): 24px grid, 1.75 stroke, round caps. Each one carries a small
     "notebook" detail (a rule, a stitch, a corner fold) so the set reads as ours, not generic.
  2) Clay illustrations (heroes, empty states, ≥ 56px): glossy SVG objects with a soft top-left light
     and a tinted contact shadow. Bitcoin orange, dollar mint and rule blue only.
*/

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 24, p: P) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});

export const IconHome = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></svg>
);
/** The libreta: a notebook with a stitched spine and a ₿ tab */
export const IconLibreta = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <rect x="5" y="3.5" width="13" height="17" rx="2" />
    <path d="M8 3.5v17" strokeDasharray="1.6 2.2" />
    <path d="M11 9h4.5M11 12.5h4.5M11 16h2.5" />
    <path d="M18 7h1.5a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-.5.5H18" />
  </svg>
);
/** Pay: a dollar note sliding out of the notebook */
export const IconPay = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <rect x="3" y="6.5" width="15" height="10" rx="2" />
    <circle cx="10.5" cy="11.5" r="2.2" />
    <path d="M18 9.5h1.8a1.2 1.2 0 0 1 1.2 1.2v5.6A2.7 2.7 0 0 1 18.3 19H7" />
  </svg>
);
/** Collect: a QR corner with a shop awning */
export const IconCollect = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
    <rect x="8" y="8" width="3" height="3" rx=".6" /><rect x="13" y="8" width="3" height="3" rx=".6" />
    <rect x="8" y="13" width="3" height="3" rx=".6" /><path d="M13 13h3v3" />
  </svg>
);
/** Save: piggy with a coin slot shaped like a rule */
export const IconSave = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="M5 11.5C5 8.5 8 6.5 12 6.5c3.6 0 6.4 1.7 7 4.2l1.5.4v3l-1.7.5A6 6 0 0 1 16 17.5V19.5h-2.2v-1.3c-1.1.2-2.4.2-3.6 0v1.3H8V17.2A5.7 5.7 0 0 1 5 11.5Z" />
    <path d="M10.5 9h3" /><circle cx="16" cy="10.8" r=".4" fill="currentColor" />
  </svg>
);
/** More: three notebook rules */
export const IconMore = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 7h14M5 12h14M5 17h9" /><circle cx="18" cy="17" r="1" fill="currentColor" /></svg>
);
/** Guard: shield with a margin line */
export const IconGuard = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="M12 3.5 19 6v5.5c0 4.3-3 7.5-7 9-4-1.5-7-4.7-7-9V6z" /><path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
);
/** Liquidate: a gavel tapping a rule */
export const IconGavel = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="m13.5 4.5 6 6M11 7l6 6M12.2 5.8l-3.7 3.7 6 6 3.7-3.7M10.5 11.5 4 18" /><path d="M3 21h9" />
  </svg>
);
export const IconChart = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 19h16" /><path d="m5 15 4-4 3 2.5L18.5 7" /><path d="M15 7h3.5v3.5" /></svg>
);
export const IconBitcoin = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M10 7.5v9M12.5 7.5v1.2M12.5 15.3v1.2M9 8.7h4.2a1.8 1.8 0 0 1 0 3.6H9m0 0h4.7a1.9 1.9 0 0 1 0 3.8H9" />
  </svg>
);
export const IconDollar = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <circle cx="12" cy="12" r="8.5" /><path d="M14.6 9.2c-.4-.9-1.4-1.5-2.6-1.5-1.5 0-2.6.8-2.6 2s1.1 1.7 2.6 2 2.7.9 2.7 2.1-1.2 2-2.7 2c-1.3 0-2.3-.6-2.7-1.6M12 6.3v1.4M12 16.3v1.4" />
  </svg>
);
export const IconGlobe = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5S9.6 5.8 12 3.5Z" /></svg>
);
export const IconPalette = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.1 0 1.7-.8 1.4-1.8-.4-1.2.3-2.2 1.6-2.2h1.8a3.7 3.7 0 0 0 3.7-3.8C20.5 7.6 16.7 3.5 12 3.5Z" />
    <circle cx="8" cy="11" r="1" fill="currentColor" /><circle cx="11" cy="7.6" r="1" fill="currentColor" /><circle cx="15.2" cy="8.4" r="1" fill="currentColor" />
  </svg>
);
export const IconArrow = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const IconWallet = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3" /><rect x="4" y="8" width="16" height="11" rx="2.5" /><path d="M16 13.5h1.5" /></svg>
);
export const IconMail = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7 7.5 6 7.5-6" /></svg>
);
export const IconCopy = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" /></svg>
);
export const IconOut = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h10" /></svg>
);
export const IconDownload = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></svg>
);
export const IconRefresh = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M19.5 12A7.5 7.5 0 1 1 17 6.4" /><path d="M19.5 4.5v4h-4" /></svg>
);
export const IconBack = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="M15 5l-7 7 7 7" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size, p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

/* ---------- Clay illustrations ---------- */

type C = { size?: number; className?: string };
const Shadow = ({ id }: { id: string }) => (
  <>
    <defs>
      <radialGradient id={`${id}-sh`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgb(42,22,0)" stopOpacity=".28" />
        <stop offset="100%" stopColor="rgb(42,22,0)" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="60" cy="108" rx="34" ry="6" fill={`url(#${id}-sh)`} />
  </>
);

/** Glossy bitcoin coin, slightly tilted */
export const ClayCoin = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="coin" />
    <defs>
      <radialGradient id="coin-body" cx="35%" cy="28%" r="80%">
        <stop offset="0%" stopColor="#FFE3B0" /><stop offset="30%" stopColor="#FFB547" />
        <stop offset="70%" stopColor="#F7931A" /><stop offset="100%" stopColor="#B85F00" />
      </radialGradient>
      <linearGradient id="coin-edge" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="#D97800" /><stop offset="100%" stopColor="#8F4700" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="62" rx="40" ry="38" fill="url(#coin-edge)" />
    <ellipse cx="60" cy="56" rx="40" ry="38" fill="url(#coin-body)" />
    <ellipse cx="60" cy="56" rx="30" ry="28.5" fill="none" stroke="#FFF2DB" strokeOpacity=".55" strokeWidth="2.5" />
    <path d="M53 40v32M61 40v4M61 68v4M50 44h13a6 6 0 0 1 0 12H50m0 0h14.5a6.3 6.3 0 0 1 0 12.6H50"
      fill="none" stroke="#5A2E00" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <ellipse cx="44" cy="32" rx="12" ry="6" fill="#fff" opacity=".55" transform="rotate(-28 44 32)" />
  </svg>
);

/** Mint dollar coin */
export const ClayDollar = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="dol" />
    <defs>
      <radialGradient id="dol-body" cx="35%" cy="28%" r="80%">
        <stop offset="0%" stopColor="#E6FFF2" /><stop offset="30%" stopColor="#7DE3B4" />
        <stop offset="70%" stopColor="#1FA971" /><stop offset="100%" stopColor="#0C6B45" />
      </radialGradient>
    </defs>
    <ellipse cx="60" cy="62" rx="38" ry="36" fill="#0B5E3C" />
    <ellipse cx="60" cy="56" rx="38" ry="36" fill="url(#dol-body)" />
    <path d="M70 45c-1.6-3.4-5.4-5.6-10-5.6-5.8 0-10 3-10 7.6s4.2 6.4 10 7.6 10.4 3.4 10.4 8-4.6 7.6-10.4 7.6c-5 0-8.8-2.2-10.4-6M60 34v6M60 70.4v6"
      fill="none" stroke="#063B25" strokeWidth="5" strokeLinecap="round" />
    <ellipse cx="44" cy="33" rx="11" ry="5.5" fill="#fff" opacity=".6" transform="rotate(-28 44 33)" />
  </svg>
);

/** The libreta: a chunky notebook with orange cover, stitched spine and an elastic band */
export const ClayLibreta = ({ size = 120, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="lib" />
    <defs>
      <linearGradient id="lib-cover" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFC067" /><stop offset="55%" stopColor="#F7931A" /><stop offset="100%" stopColor="#C66A00" />
      </linearGradient>
      <linearGradient id="lib-pages" x1="0" x2="1">
        <stop offset="0%" stopColor="#FFFDF6" /><stop offset="100%" stopColor="#E9E0CC" />
      </linearGradient>
    </defs>
    <g transform="rotate(-8 60 60)">
      <rect x="30" y="18" width="62" height="82" rx="9" fill="url(#lib-pages)" />
      <rect x="24" y="14" width="62" height="82" rx="10" fill="url(#lib-cover)" />
      <rect x="24" y="14" width="13" height="82" rx="6" fill="#B85F00" opacity=".45" />
      <path d="M30.5 22v66" stroke="#FFE3B8" strokeWidth="2.2" strokeDasharray="4 5" strokeLinecap="round" />
      <rect x="44" y="34" width="32" height="20" rx="5" fill="#FFF7EA" />
      <path d="M49 41h22M49 47h14" stroke="#4D6BFE" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="74" y="14" width="5" height="82" fill="#16161D" opacity=".85" />
      <ellipse cx="46" cy="22" rx="14" ry="4" fill="#fff" opacity=".45" />
    </g>
  </svg>
);

/** Shield guard in rule blue with a mint check */
export const ClayShield = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="shd" />
    <defs>
      <radialGradient id="shd-body" cx="35%" cy="25%" r="85%">
        <stop offset="0%" stopColor="#DDE4FF" /><stop offset="35%" stopColor="#8098FF" />
        <stop offset="75%" stopColor="#4D6BFE" /><stop offset="100%" stopColor="#2A3FB8" />
      </radialGradient>
    </defs>
    <path d="M60 14 94 26v26c0 22-14.5 37-34 45-19.5-8-34-23-34-45V26z" fill="#2A3FB8" transform="translate(0 4)" />
    <path d="M60 14 94 26v26c0 22-14.5 37-34 45-19.5-8-34-23-34-45V26z" fill="url(#shd-body)" />
    <path d="m45 55 10 10 21-21" fill="none" stroke="#D9F4E6" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    <ellipse cx="46" cy="27" rx="12" ry="4.5" fill="#fff" opacity=".5" transform="rotate(-18 46 27)" />
  </svg>
);

/** Piggy bank in peach with a coin dropping in */
export const ClayPiggy = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="pig" />
    <defs>
      <radialGradient id="pig-body" cx="35%" cy="30%" r="80%">
        <stop offset="0%" stopColor="#FFF1E6" /><stop offset="40%" stopColor="#FFB98A" /><stop offset="100%" stopColor="#E07440" />
      </radialGradient>
    </defs>
    <rect x="38" y="84" width="10" height="16" rx="5" fill="#C9602E" /><rect x="70" y="84" width="10" height="16" rx="5" fill="#C9602E" />
    <ellipse cx="58" cy="66" rx="38" ry="30" fill="url(#pig-body)" />
    <ellipse cx="94" cy="66" rx="8" ry="10" fill="#F08C5A" /><circle cx="92" cy="64" r="1.8" fill="#8A3A12" /><circle cx="96" cy="68" r="1.8" fill="#8A3A12" />
    <path d="M70 40 78 30 82 44z" fill="#F08C5A" /><circle cx="80" cy="56" r="3" fill="#3A1A08" />
    <rect x="48" y="38" width="18" height="4" rx="2" fill="#8A3A12" opacity=".6" />
    <g transform="translate(46 8)"><ellipse cx="10" cy="14" rx="10" ry="9.5" fill="#B85F00" /><ellipse cx="10" cy="12" rx="10" ry="9.5" fill="#F7931A" /><ellipse cx="7" cy="8" rx="3.5" ry="1.8" fill="#fff" opacity=".6" /></g>
    <ellipse cx="42" cy="50" rx="10" ry="5" fill="#fff" opacity=".55" transform="rotate(-25 42 50)" />
  </svg>
);

/** Shop stall (collect) with a QR sign */
export const ClayShop = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="shop" />
    <rect x="24" y="50" width="72" height="50" rx="8" fill="#FFF7EA" stroke="#E9E0CC" strokeWidth="2" />
    <path d="M20 34h80l-4 18H24z" fill="#4D6BFE" />
    {[0, 1, 2, 3].map((i) => <path key={i} d={`M${30 + i * 20} 34h10l-2 18h-10z`} fill="#DDE4FF" />)}
    <path d="M20 52c0 6 6 8 10 8s10-2 10-8c0 6 6 8 10 8s10-2 10-8c0 6 6 8 10 8s10-2 10-8c0 6 6 8 10 8s10-2 10-8" fill="#4D6BFE" />
    <rect x="42" y="64" width="36" height="30" rx="5" fill="#16161D" />
    <g fill="#FBF7EE"><rect x="47" y="69" width="8" height="8" rx="1.5" /><rect x="65" y="69" width="8" height="8" rx="1.5" /><rect x="47" y="81" width="8" height="8" rx="1.5" /><rect x="60" y="80" width="4" height="4" /><rect x="66" y="84" width="7" height="5" /></g>
  </svg>
);

/** Gavel (liquidation radar) */
export const ClayGavel = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="gav" />
    <rect x="22" y="92" width="56" height="10" rx="5" fill="#16161D" />
    <g transform="rotate(-38 62 52)">
      <rect x="58" y="48" width="9" height="52" rx="4.5" fill="#C66A00" />
      <rect x="38" y="28" width="50" height="24" rx="8" fill="#E5484D" />
      <rect x="38" y="28" width="50" height="8" rx="4" fill="#fff" opacity=".3" />
      <rect x="34" y="30" width="6" height="20" rx="3" fill="#B3262B" /><rect x="86" y="30" width="6" height="20" rx="3" fill="#B3262B" />
    </g>
  </svg>
);

/** Price chart bubble */
export const ClayChart = ({ size = 96, className }: C) => (
  <svg width={size} height={size} viewBox="0 0 120 120" className={className}>
    <Shadow id="ch" />
    <rect x="18" y="22" width="84" height="72" rx="16" fill="#16161D" />
    <rect x="18" y="22" width="84" height="72" rx="16" fill="url(#ch-g)" opacity=".12" />
    <defs><linearGradient id="ch-g" x2="0" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
    <path d="M30 76 46 60l12 9 26-26" fill="none" stroke="#F7931A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="84" cy="43" r="6" fill="#1FA971" stroke="#16161D" strokeWidth="3" />
  </svg>
);
