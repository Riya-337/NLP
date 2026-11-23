/** Sweep-line segmentation of the document into pieces that each know which flagged unit they belong
 *  to and which evidence marks cover them. Only boundaries that matter are created, so a 300k-char
 *  contract with 40 findings renders ~200 elements, not thousands. */
export interface Region {
  start: number;
  end: number;
  id: string; // merged-finding key
}
export interface Mark {
  start: number;
  end: number;
  id: string;
}
export interface Piece {
  start: number;
  end: number;
  region: string | null;
  marks: string[];
  firstOfRegion: boolean;
}

export function buildPieces(textLen: number, regions: Region[], marks: Mark[]): Piece[] {
  const pts = new Set<number>([0, textLen]);
  for (const r of regions) {
    pts.add(r.start);
    pts.add(r.end);
  }
  for (const m of marks) {
    pts.add(m.start);
    pts.add(m.end);
  }
  const b = [...pts].filter((x) => x >= 0 && x <= textLen).sort((x, y) => x - y);
  const regs = [...regions].sort((x, y) => x.start - y.start);
  const mk = [...marks].sort((x, y) => x.start - y.start);
  const out: Piece[] = [];
  const seen = new Set<string>();
  let ri = 0;
  let mi = 0;
  let active: Mark[] = [];
  for (let k = 0; k < b.length - 1; k++) {
    const a = b[k];
    const z = b[k + 1];
    if (z <= a) continue;
    while (mi < mk.length && mk[mi].start <= a) active.push(mk[mi++]);
    active = active.filter((m) => m.end > a);
    while (ri < regs.length && regs[ri].end <= a) ri++;
    let region: string | null = null;
    for (let q = ri; q < regs.length && regs[q].start <= a; q++) {
      if (regs[q].end > a) {
        region = regs[q].id;
        break;
      }
    }
    const first = region !== null && !seen.has(region);
    if (region) seen.add(region);
    out.push({ start: a, end: z, region, marks: active.map((m) => m.id), firstOfRegion: first });
  }
  return out;
}

/** Merge consecutive plain pieces (no region, no marks) to keep the DOM small. */
export function coalesce(p: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const x of p) {
    const last = out[out.length - 1];
    if (last && !last.region && !last.marks.length && !x.region && !x.marks.length) last.end = x.end;
    else out.push({ ...x });
  }
  return out;
}
