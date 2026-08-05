import { useEffect, useRef, useState } from 'react';

/**
 * Hold a MapEngine handed over by `<MapCanvas onReady>` and track live view
 * state, so HUD chrome can render coordinates and the current region without
 * the parent wiring listeners itself.
 *
 * @example
 * const { engine, onReady, view, region } = useMapEngine();
 * <MapCanvas onReady={onReady} />
 * <span>{view?.zoom.toFixed(1)} · {region ?? 'Uncharted'}</span>
 */
export default function useMapEngine() {
  const engineRef = useRef(null);
  const [engine, setEngine] = useState(null);
  const [view, setView] = useState(null);
  const [region, setRegion] = useState(null);

  const onReady = (e) => {
    engineRef.current = e;
    setEngine(e);
    setView(e.getView());
    setRegion(e.getRegion());
  };

  useEffect(() => {
    if (!engine) return undefined;
    const offs = [
      engine.on('move', setView),
      engine.on('region:change', r => setRegion(r?.name ?? null)),
    ];
    return () => offs.forEach(off => off());
  }, [engine]);

  return { engine, engineRef, onReady, view, region };
}
