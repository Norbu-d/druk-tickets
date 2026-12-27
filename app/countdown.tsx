"use client";
import { useEffect, useState } from "react";

/** Live time left until the show. `now` comes from the server so the first paint matches. */
export default function Countdown({ to, now }: { to: string; now: number }) {
  const [left, setLeft] = useState(() => new Date(to).getTime() - now);

  useEffect(() => {
    const tick = () => setLeft(new Date(to).getTime() - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [to]);

  if (left <= 0) return null;
  const s = Math.floor(left / 1000);
  const parts: [string, number][] = [
    ["days", Math.floor(s / 86400)],
    ["hours", Math.floor(s / 3600) % 24],
    ["min", Math.floor(s / 60) % 60],
    ["sec", s % 60],
  ];

  return (
    <div className="countdown" role="timer" aria-label={`${parts[0][1]} days and ${parts[1][1]} hours to go`}>
      {parts.map(([unit, n]) => (
        <div key={unit} aria-hidden="true">
          {/* a new key replays the roll only for the number that changed */}
          <b><span key={n}>{unit === "days" ? n : String(n).padStart(2, "0")}</span></b>
          {unit}
        </div>
      ))}
    </div>
  );
}
