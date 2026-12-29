"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "cn";

export type LiquidGlassTint = "default" | "subtle" | "accent" | "clear";

export interface LiquidGlassProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  /** Corner radius in CSS pixels, mirrored in the SVG SDF displacement map. */
  radius?: number;
  /** Depth in CSS pixels from the edge where refraction bends inward. */
  bezel?: number;
  /** Maximum pixel shift applied by feDisplacementMap. */
  scale?: number;
  /** Surface tint preset. */
  tint?: LiquidGlassTint;
  /** Adds subtle fluid hover lift and brighter specular rim. */
  interactive?: boolean;
  /** Disable SVG refraction even on Chromium (keeps Layer 1 CSS glass). */
  disableRefraction?: boolean;
}

const RESIZE_DEBOUNCE_MS = 120;
const MAX_MAP_DIMENSION = 256;
const DISPLACEMENT_MAP_CACHE = new Map<string, string>();

interface NavigatorUADataBrand {
  brand: string;
  version: string;
}

function isChromiumBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (
    navigator as Navigator & {
      userAgentData?: { brands?: NavigatorUADataBrand[] };
    }
  ).userAgentData;
  return uaData?.brands?.some((b) => b.brand === "Chromium") ?? false;
}

function prefersReducedTransparencyOrHighContrast(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return (
    window.matchMedia("(prefers-reduced-transparency: reduce)").matches ||
    window.matchMedia("(prefers-contrast: more)").matches
  );
}

/**
 * Generates an sRGB displacement map from a signed distance field to a rounded
 * rectangle, matching docs/liquid-glass.md (squared falloff along the bezel so
 * the middle stays flat and the strongest bend sits right at the rim).
 * Downscales large surfaces proportionally and caches results to keep the
 * Chromium main thread responsive.
 */
function makeDisplacementMap(
  width: number,
  height: number,
  radius: number,
  bezel: number,
): string | null {
  const rawW = Math.max(2, Math.round(width));
  const rawH = Math.max(2, Math.round(height));
  const downsample = Math.min(1, MAX_MAP_DIMENSION / Math.max(rawW, rawH));
  const w = Math.max(2, Math.round(rawW * downsample));
  const h = Math.max(2, Math.round(rawH * downsample));
  const r = Math.min(radius * downsample, w / 2, h / 2);
  const b = Math.max(1, bezel * downsample);

  const cacheKey = `${w}x${h}:${Math.round(r)}:${Math.round(b)}`;
  const cached = DISPLACEMENT_MAP_CACHE.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(w, h);

  // Signed distance to a rounded rectangle: negative inside, positive outside.
  const sdf = (x: number, y: number): number => {
    const qx = Math.abs(x - w / 2) - (w / 2 - r);
    const qy = Math.abs(y - h / 2) - (h / 2 - r);
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) -
      r
    );
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inset = -sdf(x, y); // distance in from the edge
      let dx = 0;
      let dy = 0;
      if (inset > 0 && inset < b) {
        const nx = sdf(x + 1, y) - sdf(x - 1, y); // gradient points outward
        const ny = sdf(x, y + 1) - sdf(x, y - 1);
        const len = Math.hypot(nx, ny) || 1;
        const t = 1 - inset / b; // 1 at the rim, 0 where the flat top starts
        const strength = t * t;
        dx = (-nx / len) * strength; // sample toward the center near the rim
        dy = (-ny / len) * strength;
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 + dx * 127;
      img.data[i + 1] = 128 + dy * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const dataUrl = canvas.toDataURL();
  if (DISPLACEMENT_MAP_CACHE.size > 64) {
    const oldest = DISPLACEMENT_MAP_CACHE.keys().next();
    if (!oldest.done) DISPLACEMENT_MAP_CACHE.delete(oldest.value);
  }
  DISPLACEMENT_MAP_CACHE.set(cacheKey, dataUrl);
  return dataUrl;
}

export function LiquidGlass({
  children,
  className,
  style,
  radius = 12,
  bezel = 20,
  scale = 80,
  tint = "default",
  interactive = false,
  disableRefraction = false,
  ...props
}: LiquidGlassProps) {
  const reactId = useId();
  const filterId = `lg-refract-${reactId.replace(/:/g, "")}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const feImageRef = useRef<SVGFEImageElement>(null);
  const [isRefracting, setIsRefracting] = useState(false);

  useEffect(() => {
    if (disableRefraction) {
      return;
    }
    if (!isChromiumBrowser() || prefersReducedTransparencyOrHighContrast()) {
      return;
    }

    const el = containerRef.current;
    const feImage = feImageRef.current;
    if (!el || !feImage) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastWidth = 0;
    let lastHeight = 0;

    const updateMap = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width < 4 || height < 4) return;
      if (
        Math.abs(width - lastWidth) < 2 &&
        Math.abs(height - lastHeight) < 2
      ) {
        return;
      }
      lastWidth = width;
      lastHeight = height;

      const href = makeDisplacementMap(width, height, radius, bezel);
      if (!href) return;
      feImage.setAttribute("width", String(width));
      feImage.setAttribute("height", String(height));
      feImage.setAttribute("href", href);
      setIsRefracting(true);
    };

    updateMap();

    const observer = new ResizeObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(updateMap, RESIZE_DEBOUNCE_MS);
    });
    observer.observe(el);

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [bezel, disableRefraction, radius]);

  const effectiveRefracting = !disableRefraction && isRefracting;
  const cssVars = {
    borderRadius: radius,
    "--lg-filter-url": `url(#${filterId})`,
    ...style,
  } as CSSProperties;

  return (
    <>
      {!disableRefraction && (
        <svg
          width="0"
          height="0"
          aria-hidden="true"
          className="pointer-events-none absolute"
        >
          <filter
            id={filterId}
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              ref={feImageRef}
              x="0"
              y="0"
              preserveAspectRatio="none"
              result="map"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale={scale}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </svg>
      )}
      <div
        ref={containerRef}
        data-slot="liquid-glass"
        data-tint={tint}
        data-interactive={interactive ? "true" : "false"}
        data-refracting={effectiveRefracting ? "true" : "false"}
        style={cssVars}
        className={cn(
          "liquid-glass",
          effectiveRefracting && "is-refracting",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </>
  );
}
