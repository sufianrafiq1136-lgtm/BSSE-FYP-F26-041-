/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";

export type SmartIconName =
  | "farm"
  | "shed"
  | "active-shed"
  | "active-batch"
  | "temperature"
  | "humidity"
  | "ammonia"
  | "co2"
  | "generator"
  | "power"
  | "alerts"
  | "reports"
  | "chickens"
  | "feed"
  | "ventilation"
  | "cooling"
  | "mortality"
  | "overview"
  | "team"
  | "devices";

interface SmartIconProps {
  name: SmartIconName;
  size?: number;
  alt?: string;
  animate?: "hover" | "float" | "none";
  className?: string;
  style?: CSSProperties;
}

export function SmartIcon({
  name,
  size = 32,
  alt = "",
  animate = "hover",
  className = "",
  style,
}: SmartIconProps) {
  const motionClass =
    animate === "float"
      ? "sf-icon-3d sf-icon-float"
      : animate === "hover"
        ? "sf-icon-3d"
        : "";

  return (
    <img
      src={`/icons/${name}.svg`}
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      style={{ width: size, height: size, ...style }}
      className={`shrink-0 select-none object-contain ${motionClass} ${className}`.trim()}
    />
  );
}
