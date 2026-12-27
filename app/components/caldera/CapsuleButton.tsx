"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";

const MotionLink = motion.create(Link);

type Variant = "primary" | "violet" | "outline" | "charcoal" | "paper";

type BaseProps = {
  variant?: Variant;
  size?: "md" | "lg";
  className?: string;
  children: React.ReactNode;
};

type ButtonProps = BaseProps & {
  href?: undefined;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
};

type LinkProps = BaseProps & {
  href: string;
  onClick?: () => void;
  ariaLabel?: string;
};

export default function CapsuleButton(props: ButtonProps | LinkProps) {
  const variant = props.variant ?? "primary";
  const size = props.size ?? "md";
  const cls = `capsule-btn capsule-${variant} ${size === "lg" ? "capsule-lg" : ""} ${props.className ?? ""}`.trim();

  if ("href" in props && props.href) {
    return (
      <MotionLink
        href={props.href}
        className={cls}
        onClick={props.onClick}
        aria-label={props.ariaLabel}
        whileTap={{ scale: 0.97 }}
        transition={SPRING_MICRO}
      >
        {props.children}
      </MotionLink>
    );
  }

  const buttonProps = props as ButtonProps;
  return (
    <motion.button
      type={buttonProps.type ?? "button"}
      disabled={buttonProps.disabled}
      onClick={buttonProps.onClick}
      aria-label={buttonProps.ariaLabel}
      className={cls}
      whileTap={buttonProps.disabled ? undefined : { scale: 0.97 }}
      transition={SPRING_MICRO}
    >
      {props.children}
    </motion.button>
  );
}
