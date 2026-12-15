"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function Presence() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path === "/login") return;
    let lastInput = Date.now();
    let lastSent = -1;
    function sample() {
      const now = Date.now();
      const minute = Math.floor(now / 60000);
      if (document.hidden || minute === lastSent) return;
      const video = document.querySelector("video");
      if (now - lastInput > 120000 && (!video || video.paused || video.ended || video.readyState < 3)) return;
      lastSent = minute;
      void fetch("/api/presence", { method: "POST" }).catch(() => {});
    }
    function interact() {
      lastInput = Date.now();
      sample();
    }
    const events = ["pointerdown", "keydown", "scroll", "visibilitychange"];
    events.forEach(event => document.addEventListener(event, interact, true));
    sample();
    const timer = window.setInterval(sample, 30000);
    return () => {
      clearInterval(timer);
      events.forEach(event => document.removeEventListener(event, interact, true));
    };
  }, [path]);
  return null;
}
