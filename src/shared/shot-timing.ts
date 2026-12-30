/** Mantém os cortes e as ações na mesma posição na timeline e no render. */
export function shotWindow(index: number, count: number, frameCount: number): { start: number; end: number } {
  if (count <= 1) return { start: 0, end: frameCount };
  if (count === 2) {
    const cut = Math.round(frameCount * 0.45);
    return index === 0 ? { start: 0, end: cut } : { start: cut, end: frameCount };
  }
  return {
    start: Math.round((index / count) * frameCount),
    end: Math.round(((index + 1) / count) * frameCount),
  };
}
