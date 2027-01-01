import { useEffect, useRef, type RefObject } from 'react';
import type { ChartSpot } from '../art/chartLayout';
import { drawChartMap, drawChartTable } from '../art/chartMap';
import type { SeaChart } from '../types/state';

const REST_MS = 450;
const RIBBON_MS = 450;
const UNROLL_MS = 1900;
/** Coming back from a stop, the chart is only loosely rolled. */
const QUICK_MS = 750;

export type Unroll = 'tied' | 'loose' | 'flat';

/**
 * The parchment under the chart's buttons. Unless it is already `flat` it starts rolled up and opens
 * from the middle, uncovering `contentRef` at the same pace. `onOpened` fires once it lies flat.
 * It plays even with reduced motion set: nothing flashes or pans, and any key or click skips it.
 */
export function ChartParchment({
  chart,
  layout,
  unroll,
  contentRef,
  onOpened,
}: {
  chart: SeaChart;
  layout: ReadonlyMap<string, ChartSpot>;
  unroll: Unroll;
  contentRef: RefObject<HTMLElement | null>;
  onOpened: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const openedRef = useRef(onOpened);
  openedRef.current = onOpened;
  const beganRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const map = document.createElement('canvas');
    const mapCtx = map.getContext('2d');
    if (!mapCtx) return;

    const show = (open: number, loose = 1) => {
      const clear = drawChartTable(ctx, canvas.width, canvas.height, map, open, loose);
      const content = contentRef.current;
      if (content) content.style.clipPath = open < 1 ? `inset(0 ${50 - clear * 50}%)` : '';
    };
    const moving = unroll !== 'flat';
    const tied = unroll === 'tied';
    const wait = tied ? REST_MS + RIBBON_MS : 0;
    let open = moving ? 0 : 1;
    let loose = tied ? 0 : 1;
    const fit = () => {
      const dot = Math.max(2, Math.round(innerHeight / 240));
      const w = Math.ceil(canvas.clientWidth / dot);
      const h = Math.ceil(canvas.clientHeight / dot);
      if (w < 40 || h < 40) return;
      canvas.width = map.width = w;
      canvas.height = map.height = h;
      drawChartMap(mapCtx, w, h, chart.nodes, layout, chart.tide);
      show(open, loose);
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(canvas);

    let frame = 0;
    if (moving) {
      const step = (now: number) => {
        beganRef.current ??= now;
        const age = now - beganRef.current;
        if (tied) loose = Math.min(1, Math.max(0, (age - REST_MS) / RIBBON_MS));
        const k = Math.min(1, Math.max(0, (age - wait) / (tied ? UNROLL_MS : QUICK_MS)));
        // A slow start as the curl gives way, then it glides open.
        open = k < 0.3 ? (k / 0.3) ** 2 * 0.15 : 1 - ((1 - k) / 0.7) ** 2.4 * 0.85;
        show(open, loose);
        if (k < 1) frame = requestAnimationFrame(step);
        else openedRef.current();
      };
      frame = requestAnimationFrame(step);
    }
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, [chart.nodes, chart.tide, contentRef, layout, unroll]);

  return <canvas ref={canvasRef} className="v2-chart-map" aria-hidden="true" />;
}
