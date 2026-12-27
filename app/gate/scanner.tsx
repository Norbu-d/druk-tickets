"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Result =
  | { outcome: "idle" }
  | { outcome: "admitted"; buyer_name: string; cid_last4: string; tier: string }
  | { outcome: "duplicate"; buyer_name: string; cid_last4: string; tier: string; redeemed_at: string; redeemed_by: string }
  | { outcome: "cancelled"; buyer_name: string; cid_last4: string; tier: string }
  | { outcome: "not_sold"; no: number }
  | { outcome: "unknown"; reason?: string }
  | { outcome: "error"; reason: string };

// Ignore repeats of the same code for this long, so one ticket held in front of the
// camera doesn't fire a scan thirty times a second.
const COOLDOWN_MS = 2500;

export default function Scanner({ staffName }: { staffName: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [result, setResult] = useState<Result>({ outcome: "idle" });
  const [admitted, setAdmitted] = useState(0);
  const [log, setLog] = useState<{ at: string; msg: string }[]>([]);
  const [camError, setCamError] = useState("");
  const [manual, setManual] = useState("");

  const beep = useCallback((good: boolean) => {
    try {
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = good ? 880 : 220;
      osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (good ? 0.18 : 0.5));
      osc.start(); osc.stop(ctx.currentTime + (good ? 0.2 : 0.55));
    } catch { /* audio is a nicety, never a blocker */ }
  }, []);

  const check = useCallback(async (code: string) => {
    const now = Date.now();
    // Each sighting restarts the wait, so a ticket still in view after ADMIT is not scanned
    // again and shown as already used.
    const again = code === lastRef.current.code && now - lastRef.current.at < COOLDOWN_MS;
    lastRef.current = { code, at: now };
    if (again) return;

    try {
      const res = await fetch("/api/gate/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        lastRef.current = { code: "", at: 0 }; // let the same ticket be tried again at once
        setResult({
          outcome: "error",
          reason: res.status === 401 ? "You are signed out. Sign in again." : "The server could not check it. Scan again.",
        });
        beep(false);
        return;
      }
      const data: Result = await res.json();
      setResult(data);
      if (data.outcome === "admitted") {
        setAdmitted((n) => n + 1);
        beep(true);
        push(`Admitted ${data.buyer_name}`);
      } else if (data.outcome === "duplicate") {
        beep(false);
        push(`Duplicate — ${data.buyer_name}`);
      } else if (data.outcome === "cancelled") {
        beep(false);
        push(`Cancelled ticket: ${data.buyer_name}`);
      } else if (data.outcome === "not_sold") {
        beep(false);
        push(`Card ${data.no} was never sold`);
      } else {
        beep(false);
        push("Rejected unknown code");
      }
    } catch {
      // Offline at the gate is the failure that ruins a night. Say so loudly rather than
      // letting staff think a silent screen means "fine".
      lastRef.current = { code: "", at: 0 };
      setResult({ outcome: "error", reason: "No connection. Check the signal and scan again." });
      beep(false);
    }
  }, [beep]);

  function push(msg: string) {
    const at = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    setLog((l) => [{ at, msg }, ...l].slice(0, 12));
  }

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let detector: any = null;
    let stopped = false;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        if ("BarcodeDetector" in window) {
          detector = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
        }

        const jsQR = detector ? null : (await import("jsqr")).default;

        const tick = async () => {
          if (stopped) return;
          try {
            if (detector) {
              const codes = await detector.detect(video);
              if (codes[0]?.rawValue) await check(codes[0].rawValue);
            } else if (jsQR && video.videoWidth) {
              const c = canvasRef.current!;
              c.width = video.videoWidth; c.height = video.videoHeight;
              const ctx = c.getContext("2d", { willReadFrequently: true })!;
              ctx.drawImage(video, 0, 0);
              const img = ctx.getImageData(0, 0, c.width, c.height);
              const found = jsQR(img.data, img.width, img.height);
              if (found?.data) await check(found.data);
            }
          } catch { /* a bad frame is not worth stopping the loop */ }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch (e: any) {
        setCamError(
          e?.name === "NotAllowedError"
            ? "Camera permission was refused. Allow it in the browser, or type codes below."
            : "No camera here. Type codes below instead.",
        );
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [check]);

  const tone =
    result.outcome === "admitted" ? "#12795D"
    : result.outcome === "duplicate" || result.outcome === "cancelled"
      || result.outcome === "not_sold" || result.outcome === "unknown" ? "#C3341F"
    : result.outcome === "error" ? "#8A5A00"
    : "#221E18";

  return (
    <main style={{ minHeight: "100vh", background: "#17140F", color: "#fff" }}>
      <div className="wrap" style={{ paddingTop: 16 }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 14 }}>
          <div>
            <b style={{ fontSize: 16 }}>Gate</b>
            <small style={{ display: "block", fontSize: 11.5, color: "#9A8F84" }}>{staffName}</small>
          </div>
          <div style={{ marginLeft: "auto", textAlign: "right" }}>
            <b style={{ fontSize: 19, color: "var(--or)" }}>{admitted}</b>
            <small style={{ display: "block", fontSize: 11.5, color: "#9A8F84" }}>admitted here</small>
          </div>
        </div>

        <div style={{ position: "relative", borderRadius: 22, overflow: "hidden", background: "#000",
                      aspectRatio: "4 / 3", marginBottom: 14 }}>
          <video ref={videoRef} playsInline muted
                 style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <canvas ref={canvasRef} style={{ display: "none" }} />
          <div style={{ position: "absolute", inset: "18%", border: "3px solid rgba(255,255,255,.65)",
                        borderRadius: 18 }} />
        </div>

        {camError && <p className="err" style={{ background: "#3A1A14", color: "#F0A294" }}>{camError}</p>}

        <div style={{ background: tone, borderRadius: 22, padding: "26px 18px", textAlign: "center",
                      minHeight: 150, display: "grid", placeItems: "center" }}>
          {result.outcome === "idle" && (
            <div style={{ color: "#8E8378" }}>
              <div style={{ fontSize: 28, fontWeight: 700 }}>Ready</div>
              <div style={{ fontSize: 13, marginTop: 6 }}>Point the camera at a ticket QR</div>
            </div>
          )}
          {result.outcome === "admitted" && (
            <div>
              <div style={{ fontSize: 30, fontWeight: 700 }}>ADMIT</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>{result.buyer_name}</div>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 4 }}>
                {result.cid_last4 ? `${result.tier}, CID ••••${result.cid_last4}, check their CID` : `${result.tier}, paper card`}
              </div>
            </div>
          )}
          {result.outcome === "duplicate" && (
            <div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>ALREADY USED</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>{result.buyer_name}</div>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 4 }}>
                First scanned{" "}
                {new Date(result.redeemed_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                {result.redeemed_by ? ` by ${result.redeemed_by}` : ""}
              </div>
            </div>
          )}
          {result.outcome === "cancelled" && (
            <div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>CANCELLED</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>{result.buyer_name}</div>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 4 }}>
                The organiser cancelled this ticket. Do not let them in with it.
              </div>
            </div>
          )}
          {result.outcome === "not_sold" && (
            <div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>NOT SOLD</div>
              <div style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>Card {result.no}</div>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 4 }}>
                This paper card was never switched on. Do not let them in. Call the organiser.
              </div>
            </div>
          )}
          {result.outcome === "error" && (
            <div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>NOT CHECKED</div>
              <div style={{ fontSize: 15, marginTop: 6 }}>{result.reason}</div>
            </div>
          )}
          {result.outcome === "unknown" && (
            <div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>NOT VALID</div>
              <div style={{ fontSize: 13, opacity: .9, marginTop: 6 }}>
                {result.reason ?? "This code was never issued for this show"}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <input value={manual} onChange={(e) => setManual(e.target.value)}
                 onKeyDown={(e) => { if (e.key === "Enter" && manual.trim()) { check(manual.trim()); setManual(""); } }}
                 placeholder="or type a ticket code"
                 style={{ background: "#221E18", borderColor: "#352E22", color: "#fff" }} />
          <button className="cta" style={{ width: "auto", padding: "0 20px" }}
                  onClick={() => { if (manual.trim()) { check(manual.trim()); setManual(""); } }}>
            Check
          </button>
        </div>

        <div style={{ marginTop: 18 }}>
          {log.map((l, i) => (
            <div key={i} style={{ display: "flex", gap: 10, fontSize: 12, color: "#8E8378",
                                  padding: "8px 0", borderTop: "1px solid #2A241B" }}>
              <span>{l.at}</span><b style={{ color: "#E9E0D6", fontWeight: 500 }}>{l.msg}</b>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
