/**
 * Kontrast Live Studio - Real-Time GPU Color Grading Engine
 * WebGL fragment shader pipeline for 3-Way Color Wheels (Lift / Gamma / Gain),
 * Temperature/Tint, Highlights/Shadows, Basic Picture controls, and 3D LUTs.
 */

import { ColorGradingSettings, VisualFiltersSettings } from '../types';
import { BUILT_IN_LUTS } from './lutPresets';

export const CHROMA_KEY_COLOR_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'green', label: 'Verde', hex: '#00FF00' },
  { id: 'studio_green', label: 'Verde Estúdio', hex: '#00B140' },
  { id: 'blue', label: 'Azul', hex: '#0000FF' },
  { id: 'studio_blue', label: 'Azul Estúdio', hex: '#0047BB' },
  { id: 'magenta', label: 'Magenta', hex: '#FF00FF' },
  { id: 'cyan', label: 'Ciano', hex: '#00FFFF' },
];

const VERTEX_SHADER_SRC = `
  attribute vec2 a_position;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = (a_position + 1.0) * 0.5;
    v_texCoord.y = 1.0 - v_texCoord.y;
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;

  uniform sampler2D u_image;
  uniform sampler2D u_lut;
  uniform float u_lutSize;
  uniform float u_lutEnabled;
  uniform float u_lutIntensity;

  uniform float u_chromaEnabled;
  uniform vec3 u_chromaKeyColor;
  uniform vec3 u_chromaParams; // x: similarity [0..1], y: smoothness [0..1], z: spillReduction [0..1]

  uniform float u_gradeEnabled;
  uniform vec4 u_lift;      // r, g, b, luma
  uniform vec4 u_gamma;     // r, g, b, luma
  uniform vec4 u_gain;      // r, g, b, luma
  uniform vec4 u_basic;     // exposure, contrast, saturation, brightness
  uniform vec4 u_tempTint;  // temperature, tint, highlights, shadows
  uniform float u_hueDeg;

  varying vec2 v_texCoord;

  vec2 rgbToCbCr(vec3 c) {
    float cb = -0.168736 * c.r - 0.331264 * c.g + 0.500000 * c.b;
    float cr =  0.500000 * c.r - 0.418688 * c.g - 0.081312 * c.b;
    return vec2(cb, cr);
  }

  vec3 applyHue(vec3 col, float deg) {
    if (abs(deg) < 0.01) return col;
    float rad = radians(deg);
    const vec3 k = vec3(0.57735);
    float cosA = cos(rad);
    return col * cosA + cross(k, col) * sin(rad) + k * dot(k, col) * (1.0 - cosA);
  }

  vec3 sampleLut3D(vec3 rgb) {
    float n = u_lutSize;
    float maxIdx = n - 1.0;
    vec3 c = clamp(rgb, 0.0, 1.0) * maxIdx;

    float b0 = floor(c.b);
    float b1 = min(maxIdx, b0 + 1.0);
    float bFrac = c.b - b0;

    float texW = n * n;
    float u0 = (b0 * n + c.r + 0.5) / texW;
    float u1 = (b1 * n + c.r + 0.5) / texW;
    float v = (c.g + 0.5) / n;

    vec3 s0 = texture2D(u_lut, vec2(u0, v)).rgb;
    vec3 s1 = texture2D(u_lut, vec2(u1, v)).rgb;
    return mix(s0, s1, bFrac);
  }

  void main() {
    vec4 tex = texture2D(u_image, v_texCoord);
    vec3 rgb = tex.rgb;
    float alpha = tex.a;

    // 0. WebGL Chroma Key (YCbCr distance + feathering + spill suppression)
    if (u_chromaEnabled > 0.5 && alpha > 0.001) {
      vec2 keyCbCr = rgbToCbCr(u_chromaKeyColor);
      vec2 pixCbCr = rgbToCbCr(rgb);
      float dist = distance(pixCbCr, keyCbCr);

      float similarity = clamp(u_chromaParams.x, 0.0, 1.0) * 0.46 + 0.015;
      float smoothness = clamp(u_chromaParams.y, 0.0, 1.0) * 0.24 + 0.002;
      float spill = clamp(u_chromaParams.z, 0.0, 1.0);

      float mask = smoothstep(similarity, similarity + smoothness, dist);
      alpha *= mask;

      if (spill > 0.001 && alpha > 0.001) {
        if (u_chromaKeyColor.g >= u_chromaKeyColor.r && u_chromaKeyColor.g >= u_chromaKeyColor.b) {
          float rbAvg = 0.5 * (rgb.r + rgb.b);
          float excessG = max(0.0, rgb.g - rbAvg);
          rgb.g -= excessG * spill * 0.92;
          rgb.r += excessG * spill * 0.05;
          rgb.b += excessG * spill * 0.05;
        } else if (u_chromaKeyColor.b > u_chromaKeyColor.g && u_chromaKeyColor.b >= u_chromaKeyColor.r) {
          float rgAvg = 0.5 * (rgb.r + rgb.g);
          float excessB = max(0.0, rgb.b - rgAvg);
          rgb.b -= excessB * spill * 0.92;
          rgb.r += excessB * spill * 0.05;
          rgb.g += excessB * spill * 0.05;
        } else {
          float despillBand = 1.0 - smoothstep(similarity, similarity + smoothness * 2.5 + 0.14, dist);
          float pixLuma = dot(rgb, vec3(0.299, 0.587, 0.114));
          rgb = mix(rgb, vec3(pixLuma), despillBand * spill * 0.78);
        }
      }
    }

    if (u_gradeEnabled > 0.5) {
      // 1. Exposure (EV) & Luminance Brightness
      rgb *= pow(2.0, u_basic.x);
      rgb += u_basic.w;

      // 2. Temperature & Tint
      rgb.r += u_tempTint.x * 0.18;
      rgb.b -= u_tempTint.x * 0.18;
      rgb.g += u_tempTint.y * 0.15;

      // 3. 3-Way Color Wheels: Lift (Shadows), Gamma (Midtones), Gain (Highlights)
      float luma = dot(clamp(rgb, 0.0, 1.0), vec3(0.299, 0.587, 0.114));

      // Lift (Pedestal / Black Balance) weighted toward shadows
      float liftWeight = pow(1.0 - luma, 1.5);
      vec3 liftDelta = (u_lift.rgb * 0.85 + vec3(u_lift.a * 0.35)) * liftWeight;
      rgb += liftDelta;

      // Gamma (Midtones / Power Curve + Bell Weight)
      float midWeight = 4.0 * luma * (1.0 - luma);
      vec3 gammaShift = (u_gamma.rgb * 0.9 + vec3(u_gamma.a * 0.45));
      rgb = max(vec3(0.0), rgb);
      vec3 gammaExp = clamp(vec3(1.0) - gammaShift * 0.65, vec3(0.35), vec3(2.4));
      rgb = mix(rgb, pow(rgb, gammaExp), 0.75 * midWeight + 0.25);

      // Gain (Highlights / White Balance) weighted toward brights
      float gainWeight = pow(luma, 1.25);
      vec3 gainMult = vec3(1.0) + (u_gain.rgb * 1.15 + vec3(u_gain.a * 0.6)) * (0.35 + 0.65 * gainWeight);
      rgb *= max(vec3(0.1), gainMult);

      // 4. Highlights & Shadows sliders
      float shMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.0);
      float hiMask = pow(clamp(luma, 0.0, 1.0), 2.0);
      rgb += u_tempTint.w * 0.35 * shMask;
      rgb += u_tempTint.z * 0.35 * hiMask;

      // 5. Contrast around 0.5 pivot
      float contrastFactor = 1.0 + u_basic.y;
      rgb = (rgb - 0.5) * contrastFactor + 0.5;

      // 6. Saturation & Hue
      float lumaAfter = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(vec3(lumaAfter), rgb, 1.0 + u_basic.z);
      rgb = applyHue(rgb, u_hueDeg);

      rgb = clamp(rgb, 0.0, 1.0);

      // 7. 3D LUT
      if (u_lutEnabled > 0.5) {
        vec3 lutColor = sampleLut3D(rgb);
        rgb = mix(rgb, lutColor, clamp(u_lutIntensity, 0.0, 1.0));
      }
    }

    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  }
`;

function parseHexColorNormalized(hex?: string): [number, number, number] {
  if (!hex) return [0, 1, 0];
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b];
  }
  return [0, 1, 0];
}

export function hasActiveColorGrading(
  cg?: ColorGradingSettings,
  filters?: VisualFiltersSettings
): boolean {
  if (filters?.chromaKeyEnabled) {
    return true;
  }

  if (!cg || !cg.enabled) return false;
  const eps = 0.001;
  const wheelActive = (w?: ColorGradingSettings['lift']) =>
    Boolean(
      w &&
        (Math.abs(w.r) > eps ||
          Math.abs(w.g) > eps ||
          Math.abs(w.b) > eps ||
          Math.abs(w.luma) > eps)
    );

  if (
    wheelActive(cg.lift) ||
    wheelActive(cg.gamma) ||
    wheelActive(cg.gain) ||
    cg.lutEnabled ||
    Math.abs(cg.exposure) > eps ||
    Math.abs(cg.contrast) > eps ||
    Math.abs(cg.saturation) > eps ||
    Math.abs(cg.brightness) > eps ||
    Math.abs(cg.temperature) > eps ||
    Math.abs(cg.tint) > eps ||
    Math.abs(cg.highlights) > eps ||
    Math.abs(cg.shadows) > eps ||
    Math.abs(cg.hue) > eps
  ) {
    return true;
  }

  return false;
}

class GpuColorGrader {
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private sourceTexture: WebGLTexture | null = null;
  private lutTextures = new Map<string, WebGLTexture>();
  private uniformLocs: Record<string, WebGLUniformLocation | null> = {};
  private cpuFallbackCanvas: HTMLCanvasElement | null = null;
  private cpuFallbackCtx: CanvasRenderingContext2D | null = null;
  private initialized = false;
  private webglFailed = false;
  private cachedRendererName: string | null = null;

  private resetContextState(): void {
    this.glCanvas = null;
    this.gl = null;
    this.program = null;
    this.sourceTexture = null;
    this.lutTextures.clear();
    this.uniformLocs = {};
    this.initialized = false;
  }

  private gradeCanvasCpuFallback(
    inputCanvas: HTMLCanvasElement,
    cg: ColorGradingSettings,
    filters?: VisualFiltersSettings
  ): { canvas: HTMLCanvasElement; sx: number; sy: number; sw: number; sh: number } | null {
    if (typeof document === 'undefined') return null;
    const sw = Math.max(1, Math.min(480, Math.round(inputCanvas.width / 2)));
    const sh = Math.max(1, Math.min(480, Math.round(inputCanvas.height / 2)));

    if (!this.cpuFallbackCanvas) {
      this.cpuFallbackCanvas = document.createElement('canvas');
      this.cpuFallbackCanvas.width = sw;
      this.cpuFallbackCanvas.height = sh;
      this.cpuFallbackCtx = this.cpuFallbackCanvas.getContext('2d', { willReadFrequently: true });
    } else if (this.cpuFallbackCanvas.width !== sw || this.cpuFallbackCanvas.height !== sh) {
      this.cpuFallbackCanvas.width = sw;
      this.cpuFallbackCanvas.height = sh;
    }

    const ctx = this.cpuFallbackCtx;
    if (!ctx || !this.cpuFallbackCanvas) return null;

    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(inputCanvas, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    const data = imgData.data;

    const chromaEnabled = Boolean(filters?.chromaKeyEnabled);
    const [keyR, keyG, keyB] = parseHexColorNormalized(filters?.chromaKeyColor);
    const keyCb = -0.168736 * keyR - 0.331264 * keyG + 0.5 * keyB;
    const keyCr = 0.5 * keyR - 0.418688 * keyG - 0.081312 * keyB;
    const similarity = Math.min(1, Math.max(0, (filters?.chromaSimilarity ?? 40) / 100)) * 0.46 + 0.015;
    const smoothness = Math.min(1, Math.max(0, (filters?.chromaSmoothness ?? 10) / 100)) * 0.24 + 0.002;
    const spill = Math.min(1, Math.max(0, (filters?.chromaSpillReduction ?? 30) / 100));

    const lutProfile = cg.enabled && cg.lutEnabled
      ? BUILT_IN_LUTS.find((l) => l.id === cg.lutId) || BUILT_IN_LUTS[0]
      : null;
    const lutMix = Math.min(1, Math.max(0, cg.lutIntensity ?? 1));
    const expMult = Math.pow(2, cg.exposure);
    const brightAdd = cg.brightness / 100;
    const temp = cg.temperature / 100;
    const tint = cg.tint / 100;
    const hiShift = cg.highlights / 100;
    const shShift = cg.shadows / 100;
    const contrastFactor = 1 + cg.contrast / 100;
    const satFactor = 1 + cg.saturation / 100;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      let r = data[i] / 255;
      let g = data[i + 1] / 255;
      let b = data[i + 2] / 255;
      let a = data[i + 3] / 255;

      if (chromaEnabled) {
        const pixCb = -0.168736 * r - 0.331264 * g + 0.5 * b;
        const pixCr = 0.5 * r - 0.418688 * g - 0.081312 * b;
        const dist = Math.hypot(pixCb - keyCb, pixCr - keyCr);
        const t = Math.min(1, Math.max(0, (dist - similarity) / smoothness));
        const mask = t * t * (3 - 2 * t);
        a *= mask;

        if (spill > 0.001 && a > 0.001) {
          if (keyG >= keyR && keyG >= keyB) {
            const rbAvg = 0.5 * (r + b);
            const excess = Math.max(0, g - rbAvg);
            g -= excess * spill * 0.92;
            r += excess * spill * 0.05;
            b += excess * spill * 0.05;
          } else if (keyB > keyG && keyB >= keyR) {
            const rgAvg = 0.5 * (r + g);
            const excess = Math.max(0, b - rgAvg);
            b -= excess * spill * 0.92;
            r += excess * spill * 0.05;
            g += excess * spill * 0.05;
          } else {
            const bandEnd = similarity + smoothness * 2.5 + 0.14;
            const bt = Math.min(1, Math.max(0, (dist - similarity) / (bandEnd - similarity)));
            const despillBand = 1 - bt * bt * (3 - 2 * bt);
            const pixLuma = 0.299 * r + 0.587 * g + 0.114 * b;
            const amt = despillBand * spill * 0.78;
            r = r + (pixLuma - r) * amt;
            g = g + (pixLuma - g) * amt;
            b = b + (pixLuma - b) * amt;
          }
        }
      }

      if (cg.enabled) {
        r = r * expMult + brightAdd;
        g = g * expMult + brightAdd;
        b = b * expMult + brightAdd;

        r += temp * 0.18;
        b -= temp * 0.18;
        g += tint * 0.15;

        const luma = Math.min(1, Math.max(0, 0.299 * r + 0.587 * g + 0.114 * b));
        const liftW = Math.pow(1 - luma, 1.5);
        r += (cg.lift.r * 0.85 + cg.lift.luma * 0.35) * liftW;
        g += (cg.lift.g * 0.85 + cg.lift.luma * 0.35) * liftW;
        b += (cg.lift.b * 0.85 + cg.lift.luma * 0.35) * liftW;

        const gainW = Math.pow(luma, 1.25);
        r *= Math.max(0.1, 1 + (cg.gain.r * 1.15 + cg.gain.luma * 0.6) * (0.35 + 0.65 * gainW));
        g *= Math.max(0.1, 1 + (cg.gain.g * 1.15 + cg.gain.luma * 0.6) * (0.35 + 0.65 * gainW));
        b *= Math.max(0.1, 1 + (cg.gain.b * 1.15 + cg.gain.luma * 0.6) * (0.35 + 0.65 * gainW));

        const shMask = Math.pow(1 - luma, 2);
        const hiMask = Math.pow(luma, 2);
        const toneDelta = shShift * 0.35 * shMask + hiShift * 0.35 * hiMask;
        r = (r + toneDelta - 0.5) * contrastFactor + 0.5;
        g = (g + toneDelta - 0.5) * contrastFactor + 0.5;
        b = (b + toneDelta - 0.5) * contrastFactor + 0.5;

        const lAfter = 0.299 * r + 0.587 * g + 0.114 * b;
        r = Math.min(1, Math.max(0, lAfter + (r - lAfter) * satFactor));
        g = Math.min(1, Math.max(0, lAfter + (g - lAfter) * satFactor));
        b = Math.min(1, Math.max(0, lAfter + (b - lAfter) * satFactor));

        if (lutProfile && lutMix > 0) {
          const [lr, lg, lb] = lutProfile.apply(r, g, b);
          r = r + (lr - r) * lutMix;
          g = g + (lg - g) * lutMix;
          b = b + (lb - b) * lutMix;
        }
      }

      data[i] = Math.round(Math.min(1, Math.max(0, r)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255);
      data[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    }

    ctx.putImageData(imgData, 0, 0);
    return {
      canvas: this.cpuFallbackCanvas,
      sx: 0,
      sy: 0,
      sw,
      sh,
    };
  }

  private ensureContext(width: number, height: number): boolean {
    if (this.webglFailed || typeof document === 'undefined') return false;

    const reqW = Math.max(1, width);
    const reqH = Math.max(1, height);

    if (!this.glCanvas) {
      const canvas = document.createElement('canvas');
      canvas.width = reqW;
      canvas.height = reqH;
      canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          this.resetContextState();
        },
        false
      );
      this.glCanvas = canvas;

      const gl = canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: false,
      });

      if (!gl) {
        this.webglFailed = true;
        return false;
      }

      this.gl = gl;
      if (!this.initPipeline(gl)) {
        this.webglFailed = true;
        return false;
      }
      this.initialized = true;
    }

    // Grow monotonically so alternating 16:9 (1920x1080) and 9:16 (1920x1920) passes never reallocate GPU buffers
    if (this.glCanvas.width < reqW || this.glCanvas.height < reqH) {
      this.glCanvas.width = Math.max(this.glCanvas.width, reqW);
      this.glCanvas.height = Math.max(this.glCanvas.height, reqH);
    }

    return this.initialized && this.gl !== null && this.program !== null;
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('ColorGrading shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private initPipeline(gl: WebGLRenderingContext): boolean {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('ColorGrading program link error:', gl.getProgramInfoLog(program));
      return false;
    }

    this.program = program;
    gl.useProgram(program);

    const uniformNames = [
      'u_image',
      'u_lut',
      'u_lutSize',
      'u_lutEnabled',
      'u_lutIntensity',
      'u_chromaEnabled',
      'u_chromaKeyColor',
      'u_chromaParams',
      'u_gradeEnabled',
      'u_lift',
      'u_gamma',
      'u_gain',
      'u_basic',
      'u_tempTint',
      'u_hueDeg',
    ];
    this.uniformLocs = {};
    for (const name of uniformNames) {
      this.uniformLocs[name] = gl.getUniformLocation(program, name);
    }

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const srcTex = gl.createTexture();
    if (!srcTex) return false;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.sourceTexture = srcTex;

    return true;
  }

  private getOrCreateLutTexture(gl: WebGLRenderingContext, lutId: string): WebGLTexture | null {
    const cached = this.lutTextures.get(lutId);
    if (cached) return cached;

    const lutProfile = BUILT_IN_LUTS.find((l) => l.id === lutId) || BUILT_IN_LUTS[0];
    if (!lutProfile) return null;

    const N = 16;
    const width = N * N;
    const height = N;
    const data = new Uint8Array(width * height * 4);

    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const [or, og, ob] = lutProfile.apply(r / (N - 1), g / (N - 1), b / (N - 1));
          const x = b * N + r;
          const idx = (g * width + x) * 4;
          data[idx] = Math.round(Math.min(1, Math.max(0, or)) * 255);
          data[idx + 1] = Math.round(Math.min(1, Math.max(0, og)) * 255);
          data[idx + 2] = Math.round(Math.min(1, Math.max(0, ob)) * 255);
          data[idx + 3] = 255;
        }
      }
    }

    const tex = gl.createTexture();
    if (!tex) return null;
    // Always upload LUT texture on TEXTURE1 so TEXTURE0 (sourceTexture) stays intact
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);

    this.lutTextures.set(lutId, tex);
    return tex;
  }

  public gradeCanvas(
    inputCanvas: HTMLCanvasElement,
    cg: ColorGradingSettings,
    filters?: VisualFiltersSettings
  ): { canvas: HTMLCanvasElement; sx: number; sy: number; sw: number; sh: number } | null {
    const w = inputCanvas.width;
    const h = inputCanvas.height;
    if (w <= 0 || h <= 0) return null;

    if (!this.ensureContext(w, h) || !this.gl || !this.program || !this.glCanvas) {
      return this.gradeCanvasCpuFallback(inputCanvas, cg, filters);
    }

    const gl = this.gl;
    if (gl.isContextLost()) {
      this.resetContextState();
      return this.gradeCanvasCpuFallback(inputCanvas, cg, filters);
    }

    const prog = this.program;
    const u = this.uniformLocs;

    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, w, h);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);

    const lutTex = cg.lutEnabled ? this.getOrCreateLutTexture(gl, cg.lutId) : null;
    if (lutTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.uniform1i(u.u_lut, 1);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inputCanvas);
    gl.uniform1i(u.u_image, 0);

    gl.uniform1f(u.u_lutSize, 16.0);
    gl.uniform1f(u.u_lutEnabled, cg.lutEnabled && lutTex ? 1.0 : 0.0);
    gl.uniform1f(u.u_lutIntensity, cg.lutIntensity ?? 1.0);

    const chromaEnabled = Boolean(filters?.chromaKeyEnabled);
    const [keyR, keyG, keyB] = parseHexColorNormalized(filters?.chromaKeyColor);
    gl.uniform1f(u.u_chromaEnabled, chromaEnabled ? 1.0 : 0.0);
    gl.uniform3f(u.u_chromaKeyColor, keyR, keyG, keyB);
    gl.uniform3f(
      u.u_chromaParams,
      (filters?.chromaSimilarity ?? 40) / 100,
      (filters?.chromaSmoothness ?? 10) / 100,
      (filters?.chromaSpillReduction ?? 30) / 100
    );

    gl.uniform1f(u.u_gradeEnabled, cg.enabled ? 1.0 : 0.0);
    gl.uniform4f(u.u_lift, cg.lift.r, cg.lift.g, cg.lift.b, cg.lift.luma);
    gl.uniform4f(u.u_gamma, cg.gamma.r, cg.gamma.g, cg.gamma.b, cg.gamma.luma);
    gl.uniform4f(u.u_gain, cg.gain.r, cg.gain.g, cg.gain.b, cg.gain.luma);
    gl.uniform4f(u.u_basic, cg.exposure, cg.contrast / 100, cg.saturation / 100, cg.brightness / 100);
    gl.uniform4f(u.u_tempTint, cg.temperature / 100, cg.tint / 100, cg.highlights / 100, cg.shadows / 100);
    gl.uniform1f(u.u_hueDeg, cg.hue);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.SCISSOR_TEST);

    return {
      canvas: this.glCanvas,
      sx: 0,
      sy: this.glCanvas.height - h,
      sw: w,
      sh: h,
    };
  }

  public getGpuInfo(): {
    webglSupported: boolean;
    rendererName: string;
    cachedLuts: number;
  } {
    if (!this.cachedRendererName && typeof document !== 'undefined') {
      try {
        const probeGl =
          this.gl ||
          (document.createElement('canvas').getContext('webgl') as WebGLRenderingContext | null);
        if (probeGl) {
          const debugExt = probeGl.getExtension('WEBGL_debug_renderer_info');
          if (debugExt) {
            const unmasked = probeGl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
            if (typeof unmasked === 'string' && unmasked.trim()) {
              this.cachedRendererName = unmasked.trim();
            }
          }
          if (!this.cachedRendererName) {
            const renderer = probeGl.getParameter(probeGl.RENDERER);
            if (typeof renderer === 'string' && renderer.trim()) {
              this.cachedRendererName = renderer.trim();
            }
          }
        }
      } catch {
        // Fallback below
      }
    }

    return {
      webglSupported: !this.webglFailed,
      rendererName: this.cachedRendererName || 'WebGL 2D/Shader Pipeline',
      cachedLuts: this.lutTextures.size,
    };
  }
}

export const gpuColorGrader = new GpuColorGrader();
