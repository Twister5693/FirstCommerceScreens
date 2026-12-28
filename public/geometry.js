// Coordinates use percentages of the artwork. Video always stays 16:9.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export function videoRect(rect, wide, corner = "", dx = 0, dy = 0) {
  const ratio = wide ? 1 : 81 / 256;
  const w = clamp(Number(rect.w) || 92, 10, 100);
  const x = clamp(Number(rect.x) || 0, 0, 100 - w);
  const y = clamp(Number(rect.y) || 0, 0, 100 - w * ratio);
  if (!corner)
    return {
      x: clamp(x + dx, 0, 100 - w),
      y: clamp(y + dy, 0, 100 - w * ratio),
      w,
    };
  const left = corner.includes("w"),
    top = corner.includes("n");
  const anchorX = left ? x + w : x,
    anchorY = top ? y + w * ratio : y;
  const dw = left ? -dx : dx,
    dh = (top ? -dy : dy) / ratio;
  const width = clamp(
    w + (Math.abs(dw) > Math.abs(dh) ? dw : dh),
    10,
    Math.min(
      left ? anchorX : 100 - anchorX,
      (top ? anchorY : 100 - anchorY) / ratio,
    ),
  );
  return {
    w: width,
    x: left ? anchorX - width : x,
    y: top ? anchorY - width * ratio : y,
  };
}
