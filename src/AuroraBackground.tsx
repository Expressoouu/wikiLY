import { lazy, Suspense, useEffect, useState } from "react";

// Desktop only. three/R3F are in the lazy chunk, so mobile never downloads them.
const Scene = lazy(() => import("./AuroraScene"));

export default function AuroraBackground() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(max-width: 768px), (pointer: coarse)");
    const sync = () => setDesktop(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return desktop ? <Suspense fallback={null}><Scene /></Suspense> : null;
}
