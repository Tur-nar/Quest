"use client";

import { motion } from "framer-motion";
import { LiquidGlass } from "@/components/common/liquid-glass";

export type GlassAnchor = "left" | "right" | "center";

interface DiagonalGlassBackdropProps {
  side: GlassAnchor;
}

const SLIDE_TRANSITION = {
  type: "spring" as const,
  stiffness: 150,
  damping: 26,
  mass: 0.95,
};

export function DiagonalGlassBackdrop({ side }: DiagonalGlassBackdropProps) {
  const slabX = side === "left" ? "-22%" : side === "right" ? "22%" : "0%";
  const ribX = side === "left" ? "-38%" : side === "right" ? "38%" : "0%";
  const skew = side === "left" ? -16 : side === "right" ? 16 : -9;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
    >
      {/* Primary diagonal Liquid Glass slab: glides left for sign in, right for sign up */}
      <motion.div
        animate={{ x: slabX, skewX: skew }}
        initial={false}
        transition={SLIDE_TRANSITION}
        className="absolute -inset-y-20 left-1/2 w-[72vw] max-w-230 -translate-x-1/2 will-change-transform"
      >
        <LiquidGlass
          radius={24}
          bezel={56}
          scale={140}
          tint="default"
          disableRefraction
          className="h-full w-full"
        />
      </motion.div>

      {/* Secondary angled Liquid Glass rib for layered refraction */}
      <motion.div
        animate={{ x: ribX, skewX: skew }}
        initial={false}
        transition={{ ...SLIDE_TRANSITION, delay: 0.04 }}
        className="absolute -inset-y-20 left-1/2 hidden w-[22vw] max-w-75 -translate-x-1/2 will-change-transform sm:block"
      >
        <LiquidGlass
          radius={20}
          bezel={40}
          scale={115}
          tint="accent"
          disableRefraction
          className="h-full w-full"
        />
      </motion.div>
    </div>
  );
}
