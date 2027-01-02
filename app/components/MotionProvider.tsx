"use client";
import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { readClientTheme } from "@/lib/theme";

export default function MotionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const theme = readClientTheme();
    if (theme === "light" || theme === "dark") {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
