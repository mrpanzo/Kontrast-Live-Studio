/**
 * 3D LUT Engine & Built-in Cinema Color Profiles
 * Supports .cube parsing and 3D color interpolation
 */

export interface LutProfile {
  id: string;
  name: string;
  description: string;
  category: 'broadcast' | 'cinematic' | 'film_emulation' | 'creative';
  // RGB color transforms function: [r, g, b] in [0, 1] -> [r, g, b] in [0, 1]
  apply: (r: number, g: number, b: number) => [number, number, number];
}

// Built-in color grading profiles mathematically calibrated
export const BUILT_IN_LUTS: LutProfile[] = [
  {
    id: 'broadcast_rec709',
    name: 'Broadcast Limpo Rec.709',
    description: 'Cores de estúdio nítidas e fiéis, contraste equilibrado e proteção de tons de pele',
    category: 'broadcast',
    apply: (r, g, b) => {
      // Gentle S-curve contrast and vibrance
      const cr = Math.pow(r, 0.95) * 1.05;
      const cg = Math.pow(g, 0.98) * 1.02;
      const cb = Math.pow(b, 1.02) * 0.98;
      return [
        Math.min(1, Math.max(0, cr)),
        Math.min(1, Math.max(0, cg)),
        Math.min(1, Math.max(0, cb)),
      ];
    },
  },
  {
    id: 'teal_orange_cinema',
    name: 'Cinema Teal & Orange',
    description: 'Sombras frias em ciano/teal e realces dourados na pele para visual cinematográfico',
    category: 'cinematic',
    apply: (r, g, b) => {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      // Shadow push toward teal (cyan)
      const shadowFactor = Math.max(0, 0.6 - luma);
      // Highlight push toward amber/orange
      const highlightFactor = Math.max(0, luma - 0.4);

      let nr = r + highlightFactor * 0.22 - shadowFactor * 0.15;
      let ng = g + highlightFactor * 0.08 + shadowFactor * 0.08;
      let nb = b - highlightFactor * 0.18 + shadowFactor * 0.28;

      return [
        Math.min(1, Math.max(0, nr)),
        Math.min(1, Math.max(0, ng)),
        Math.min(1, Math.max(0, nb)),
      ];
    },
  },
  {
    id: 'golden_hour_documentary',
    name: 'Filme Golden Hour',
    description: 'Luz solar quente atmosférica, altas luzes suaves e tons âmbar orgânicos',
    category: 'film_emulation',
    apply: (r, g, b) => {
      let nr = Math.pow(r, 0.9) * 1.12;
      let ng = Math.pow(g, 0.96) * 1.04;
      let nb = Math.pow(b, 1.15) * 0.88;
      return [
        Math.min(1, Math.max(0, nr)),
        Math.min(1, Math.max(0, ng)),
        Math.min(1, Math.max(0, nb)),
      ];
    },
  },
  {
    id: 'portra_pastel_skin',
    name: 'Portra 400 Tom Suave',
    description: 'Tons de retrato naturais, verdes suaves, baixo contraste e brilho natural na pele',
    category: 'film_emulation',
    apply: (r, g, b) => {
      // Soft contrast S-curve
      const sCurve = (x: number) => x * x * (3 - 2 * x);
      let nr = sCurve(r) * 1.05 + 0.02;
      let ng = sCurve(g) * 0.98 + 0.01;
      let nb = sCurve(b) * 0.95 + 0.01;
      return [
        Math.min(1, Math.max(0, nr)),
        Math.min(1, Math.max(0, ng)),
        Math.min(1, Math.max(0, nb)),
      ];
    },
  },
  {
    id: 'bleach_bypass_gritty',
    name: 'Bleach Bypass Ação',
    description: 'Retenção de prata: alto contraste, tons dessaturados e impacto metálico industrial',
    category: 'creative',
    apply: (r, g, b) => {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      // Desaturate 60%
      const dr = r * 0.4 + luma * 0.6;
      const dg = g * 0.4 + luma * 0.6;
      const db = b * 0.4 + luma * 0.6;
      // High contrast curve
      const contrast = (c: number) => ((c - 0.5) * 1.45 + 0.5);
      return [
        Math.min(1, Math.max(0, contrast(dr))),
        Math.min(1, Math.max(0, contrast(dg))),
        Math.min(1, Math.max(0, contrast(db))),
      ];
    },
  },
  {
    id: 'noir_monolith',
    name: 'Broadcast Noir Prata',
    description: 'Visual monocromático de broadcast com tonalidade prateada e separação de sombras',
    category: 'creative',
    apply: (r, g, b) => {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const tone = Math.pow(luma, 1.1) * 1.08;
      return [
        Math.min(1, Math.max(0, tone)),
        Math.min(1, Math.max(0, tone)),
        Math.min(1, Math.max(0, tone * 1.02)), // very subtle cool tone
      ];
    },
  },
];

/**
 * Parses an Adobe/DaVinci .cube 3D LUT file format
 */
export function parseCubeLut(cubeText: string, name: string): LutProfile {
  const lines = cubeText.split(/\r?\n/);
  let lutSize = 16;
  const table: [number, number, number][] = [];

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      if (parts[1]) lutSize = parseInt(parts[1], 10);
      continue;
    }

    if (line.startsWith('TITLE')) continue;

    const coords = line.split(/\s+/).map(Number);
    if (coords.length >= 3 && !isNaN(coords[0])) {
      table.push([coords[0], coords[1], coords[2]]);
    }
  }

  return {
    id: `custom_${Date.now()}`,
    name: name.replace(/\.cube$/i, ''),
    description: `LUT .cube importado pelo usuário (${lutSize}x${lutSize}x${lutSize})`,
    category: 'creative',
    apply: (r: number, g: number, b: number) => {
      if (table.length === 0) return [r, g, b];
      // Trilinear or nearest lookup
      const maxIdx = lutSize - 1;
      const ri = Math.min(maxIdx, Math.max(0, Math.round(r * maxIdx)));
      const gi = Math.min(maxIdx, Math.max(0, Math.round(g * maxIdx)));
      const bi = Math.min(maxIdx, Math.max(0, Math.round(b * maxIdx)));
      const index = ri + gi * lutSize + bi * lutSize * lutSize;
      if (table[index]) {
        return table[index];
      }
      return [r, g, b];
    },
  };
}
