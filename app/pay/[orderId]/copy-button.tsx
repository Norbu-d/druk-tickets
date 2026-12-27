"use client";
import { useRef, useState } from "react";

/** An account number with a button that copies it. */
export default function CopyAccount({ account }: { account: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const text = useRef<HTMLElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(account);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      // Some in-app browsers block copying: select the number so a long press can copy it.
      if (text.current) getSelection()?.selectAllChildren(text.current);
      setState("failed");
    }
  }

  return (
    <div className="acct-row">
      <b ref={text}>{account}</b>
      <button type="button" onClick={copy}>{state === "copied" ? "Copied" : "Copy"}</button>
      <span role="status" className={state === "failed" ? "acct-help" : "sr"}>
        {state === "copied" ? "Account number copied"
          : state === "failed" ? "Copying is blocked here. Press and hold the number to copy it." : ""}
      </span>
    </div>
  );
}
