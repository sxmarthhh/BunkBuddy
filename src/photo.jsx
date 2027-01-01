import React, { useEffect, useRef, useState } from "react";
import { privatePhoto } from "./api";

// Defer authenticated downloads until visible. Never persist a signed or public URL.
export function Photo({ src, portal = "apartment", alt = "" }) {
  const remote = src?.startsWith("bb-") || src?.startsWith("legacy:");
  const ref = useRef(null);
  const [loaded, set] = useState(null);
  useEffect(() => {
    if (!remote) return;
    let live = true;
    const start = () =>
      privatePhoto(portal, src)
        .then((url) => {
          if (live) set({ src, url });
        })
        .catch(() => {
          if (live) set({ src, url: null });
        });
    let observer;
    if (typeof IntersectionObserver === "undefined") start();
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((x) => x.isIntersecting)) {
            observer.disconnect();
            start();
          }
        },
        { rootMargin: "120px" },
      );
      observer.observe(ref.current);
    }
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [src, portal, remote]);
  const url = remote ? (loaded?.src === src ? loaded.url : undefined) : src;
  return (
    <img
      ref={ref}
      src={url || undefined}
      alt={url === null ? "Photo unavailable" : alt}
    />
  );
}
