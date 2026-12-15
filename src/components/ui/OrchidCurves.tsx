"use client";

import { useEffect, useRef, useState } from "react";

export function OrchidAnimatedMark() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [svgMarkup, setSvgMarkup] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [shimmering, setShimmering] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/orchid-mark-stage.svg")
      .then((res) => (res.ok ? res.text() : ""))
      .then((text) => {
        if (active && text) setSvgMarkup(text);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!svgMarkup || !stageRef.current) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setRevealed(true);
      return;
    }

    const paths = Array.from(
      stageRef.current.querySelectorAll<SVGPathElement>(".loader__strokes path[data-ring]")
    );

    let maxDelay = 0;
    paths.forEach((p, idx) => {
      const len = p.getTotalLength();
      const delay = idx * 110;
      maxDelay = Math.max(maxDelay, delay);
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
      p.style.transition = "none";
      p.getBoundingClientRect();
      p.style.transition = `stroke-dashoffset 1900ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`;
      p.style.strokeDashoffset = "0";
    });

    const revealTimer = window.setTimeout(() => setRevealed(true), maxDelay + 1100);
    const shimmerTimer = window.setTimeout(() => {
      paths.forEach((p, idx) => {
        p.style.strokeDasharray = "";
        p.style.strokeDashoffset = "";
        p.style.transition = "";
        p.style.animationDelay = `${-(idx * 0.6)}s`;
      });
      setShimmering(true);
    }, maxDelay + 1500);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(shimmerTimer);
    };
  }, [svgMarkup]);

  return (
    <div
      ref={stageRef}
      className={`orchid-stage w-44 md:w-52 ${revealed ? "is-revealed" : ""} ${
        shimmering ? "is-shimmering" : ""
      }`}
      dangerouslySetInnerHTML={svgMarkup ? { __html: svgMarkup } : undefined}
    />
  );
}

export function OrchidAmbientHalo() {
  const [svgMarkup, setSvgMarkup] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/orchid-mark-stage.svg")
      .then((res) => (res.ok ? res.text() : ""))
      .then((text) => {
        if (active && text) setSvgMarkup(text);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!svgMarkup) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      <div
        className="orchid-watermark absolute -bottom-28 -end-28 w-[44rem] md:w-[56rem] max-w-[95vw] text-[var(--accent)] opacity-[0.045] dark:opacity-[0.06] -rotate-12"
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    </div>
  );
}
