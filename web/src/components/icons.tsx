// 16 px stroke icons, decorative (the button they sit in carries the accessible name).
import type { ReactNode } from 'react';

function Svg({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const IconInvestigations = () => (
  <Svg>
    <circle cx="8" cy="8" r="5.5" />
    <circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" />
    <path d="M8 1v2.2M8 12.8V15M1 8h2.2M12.8 8H15" />
  </Svg>
);
export const IconFilters = () => (
  <Svg>
    <path d="M2 4h12M4.5 8h7M6.5 12h3" />
  </Svg>
);
export const IconLayers = () => (
  <Svg>
    <path d="M8 2 1.8 5.2 8 8.4l6.2-3.2L8 2Z" />
    <path d="m1.8 8.1 6.2 3.2 6.2-3.2M1.8 10.9l6.2 3.2 6.2-3.2" />
  </Svg>
);
export const IconLens = () => (
  <Svg>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
    <path d="M5.2 10.8c1-3.6 4.600-3.600 5.600 0M8 10.800v-.01" />
    <path d="M6.300 8.300c.9-1.300 2.500-1.300 3.400 0" />
  </Svg>
);
export const IconProbe = () => (
  <Svg>
    <path d="M8 14.200s4.200-3.900 4.200-7.400a4.200 4.200 0 1 0-8.400 0c0 3.500 4.200 7.400 4.200 7.400Z" />
    <circle cx="8" cy="6.700" r="1.500" />
  </Svg>
);
export const IconTools = () => (
  <Svg>
    <rect x="2.500" y="2.500" width="4.500" height="4.500" rx="1" />
    <rect x="9" y="2.500" width="4.500" height="4.500" rx="1" />
    <rect x="2.500" y="9" width="4.500" height="4.500" rx="1" />
    <path d="M11.250 9v4.500M9 11.250h4.500" />
  </Svg>
);
export const IconInspect = () => (
  <Svg>
    <path d="M2.500 5.500v-3h3M10.500 2.500h3v3M13.500 10.500v3h-3M5.500 13.500h-3v-3" />
    <circle cx="8" cy="8" r="1.500" />
  </Svg>
);
export const IconLesson = () => (
  <Svg>
    <path d="M1.500 6 8 3l6.500 3L8 9zM4 7.500v3.300c1 1 2.400 1.700 4 1.700s3-.7 4-1.700V7.500M14.500 6v4" />
  </Svg>
);
export const IconWeather = () => (
  <Svg>
    <path d="M5 13h6a2.700 2.700 0 0 0 .3-5.400A3.600 3.600 0 0 0 4.500 7.300 2.900 2.900 0 0 0 5 13M8 1.200v1.300M3.300 3.300l.9.900M12.700 3.300l-.9.900" />
  </Svg>
);
export const IconAsk = () => (
  <Svg>
    <path d="M2.500 3.500h11v7.500H7.500L4.500 13.500v-2.500h-2z" />
  </Svg>
);

export const IconInfo = () => (
  <Svg>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.300v3.700M8 5v.01" />
  </Svg>
);
export const IconClose = ({ size = 14 }: { size?: number }) => (
  <Svg size={size}>
    <path d="m3.500 3.500 9 9M12.500 3.500l-9 9" />
  </Svg>
);
export const IconExpand = () => (
  <Svg size={14}>
    <path d="M9.500 2.500h4v4M6.500 13.500h-4v-4M13.500 2.500 9 7M2.500 13.500 7 9" />
  </Svg>
);
export const IconShrink = () => (
  <Svg size={14}>
    <path d="M13.500 6.500h-4v-4M2.500 9.500h4v4M9.500 6.500l4-4M6.500 9.500l-4 4" />
  </Svg>
);
export const IconChevron = ({ up = false }: { up?: boolean }) => (
  <Svg size={14}>
    <path d={up ? 'm3.500 10 4.500-4.500L12.500 10' : 'm3.500 6 4.500 4.500L12.500 6'} />
  </Svg>
);
export const IconGrip = () => (
  <Svg size={14}>
    <path d="M5.500 4v.01M5.500 8v.01M5.500 12v.01M10.500 4v.01M10.500 8v.01M10.500 12v.01" strokeWidth="2" />
  </Svg>
);
export const IconExternal = () => (
  <Svg size={12}>
    <path d="M6.500 3.500h-3v9h9v-3M9.500 2.500h4v4M13.500 2.500 7.500 8.500" />
  </Svg>
);
/** Planetary Simulation Lab: an impactor with its trail. */
export const IconSim = () => (
  <Svg>
    <circle cx="10.5" cy="10.5" r="3" />
    <path d="M2 2l5.700 5.700M4.500 1.500l3.700 3.700M1.500 4.500l3.700 3.700" />
  </Svg>
);
