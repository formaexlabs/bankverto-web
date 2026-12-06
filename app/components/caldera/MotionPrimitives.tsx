"use client";
import { motion } from "framer-motion";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";

export function RevealBlock({
  children,
  delay = 0,
  y = 22,
  className = "",
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.5, delay, ease: MECHANICAL_EASE }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.07 },
        },
      }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
  style,
  hoverLift = true,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  hoverLift?: boolean;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: MECHANICAL_EASE } },
      }}
      whileHover={hoverLift ? { y: -4, transition: TACTILE_SPRING } : undefined}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function PulseDot({ color = "var(--color-orange)" }: { color?: string }) {
  return (
    <span style={{ position: "relative", display: "inline-flex", width: 10, height: 10, alignItems: "center", justifyContent: "center" }}>
      <motion.span
        animate={{ scale: [1, 1.9, 1], opacity: [0.65, 0, 0.65] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background: color,
        }}
      />
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, position: "relative" }} />
    </span>
  );
}
