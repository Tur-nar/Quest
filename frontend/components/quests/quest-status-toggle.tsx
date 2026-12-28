"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PauseIcon } from "lucide-react";
import { cn } from "cn";
import type { QuestStatus } from "@/types/quest.types";

interface QuestStatusToggleProps {
  status: QuestStatus;
  title: string;
  onToggle: () => void;
  disabled?: boolean;
}

export function QuestStatusToggle({
  status,
  title,
  onToggle,
  disabled,
}: QuestStatusToggleProps) {
  const [burstKey, setBurstKey] = useState(0);
  const isDone = status === "DONE";
  const isPaused = status === "PAUSED";

  const label = isDone
    ? `Mark "${title}" active`
    : `Mark "${title}" done`;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!isDone) {
      setBurstKey((prev) => prev + 1);
    }
    onToggle();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={isDone}
      className={cn(
        "group/status relative flex size-7 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 disabled:pointer-events-none disabled:opacity-50",
        "after:absolute after:-inset-2 after:content-['']",
      )}
    >
      {/* Completion celebratory ripple burst */}
      <AnimatePresence>
        {burstKey > 0 && isDone && (
          <motion.span
            key={burstKey}
            aria-hidden="true"
            initial={{ scale: 0.7, opacity: 0.7 }}
            animate={{ scale: 2.15, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-1 rounded-full border-2 border-success"
          />
        )}
      </AnimatePresence>

      <motion.span
        whileTap={{ scale: 0.84 }}
        whileHover={{ scale: 1.08 }}
        transition={{ type: "spring", stiffness: 520, damping: 24 }}
        className={cn(
          "relative flex size-5 items-center justify-center rounded-full border transition-colors duration-200",
          isDone && "border-success bg-success text-success-foreground shadow-sm",
          isPaused &&
            "border-amber-500/70 bg-amber-500/15 text-amber-600 dark:text-amber-400",
          !isDone &&
            !isPaused &&
            "border-muted-foreground/45 bg-background/40 group-hover/status:border-primary group-hover/status:bg-primary/10",
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isDone ? (
            <motion.svg
              key="done"
              viewBox="0 0 16 16"
              className="size-3.5"
              fill="none"
              aria-hidden="true"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 26 }}
            >
              <motion.path
                d="M3.2 8.4L6.4 11.4L12.8 4.8"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              />
            </motion.svg>
          ) : isPaused ? (
            <motion.span
              key="paused"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              <PauseIcon className="size-2.5 fill-current" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="active"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 0 }}
              whileHover={{ opacity: 0.4 }}
              className="size-1.5 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
        </AnimatePresence>
      </motion.span>
    </button>
  );
}
