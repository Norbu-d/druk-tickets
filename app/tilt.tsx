"use client";
import type { PointerEvent, ReactNode } from "react";

/** Leans its content towards the mouse. Touch and reduced-motion visitors get it flat. */
export default function Tilt({ children }: { children: ReactNode }) {
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    const s = e.currentTarget.style;
    s.setProperty("--rx", `${(-y * 9).toFixed(2)}deg`);
    s.setProperty("--ry", `${(x * 11).toFixed(2)}deg`);
  }
  function rest(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.style.removeProperty("--rx");
    e.currentTarget.style.removeProperty("--ry");
  }
  return (
    <div className="tilt" onPointerMove={move} onPointerLeave={rest}>
      <div className="tilt-in">{children}</div>
    </div>
  );
}
