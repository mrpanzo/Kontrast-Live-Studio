/**
 * Kontrast Live Studio - Client-Side PowerPoint (.pptx) & Slide Deck Parser
 * Parses Office Open XML (.pptx) archives directly in-browser via JSZip + DOMParser
 */

import JSZip from 'jszip';
import { PowerPointDeckConfig, PowerPointSlide } from '../types';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function getImageMimeType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

function normalizeZipPath(baseDir: string, target: string): string {
  if (target.startsWith('/')) {
    return target.slice(1);
  }
  const parts = (baseDir ? baseDir.split('/') : []).concat(target.split('/'));
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function findElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const results: Element[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 1) {
      const el = node as Element;
      const name = el.localName || el.nodeName.split(':').pop();
      if (name === localName) {
        results.push(el);
      }
    }
    const children = node.childNodes;
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }
  };
  walk(root);
  return results;
}

function extractParagraphsFromShape(shapeEl: Element): string[] {
  const paragraphs = findElementsByLocalName(shapeEl, 'p');
  const lines: string[] = [];
  for (const p of paragraphs) {
    const textRuns = findElementsByLocalName(p, 't');
    const combined = textRuns.map((t) => t.textContent || '').join('').trim();
    if (combined) {
      lines.push(combined);
    }
  }
  return lines;
}

function extractSlideContent(doc: Document): {
  title: string;
  bullets: string[];
  bgColor?: string;
} {
  let title = '';
  const bullets: string[] = [];

  const shapes = findElementsByLocalName(doc, 'sp');
  for (const sp of shapes) {
    const phElements = findElementsByLocalName(sp, 'ph');
    const phType = phElements[0]?.getAttribute('type') || '';

    // Skip slide number / footer / date placeholders
    if (phType === 'sldNum' || phType === 'ftr' || phType === 'dt') {
      continue;
    }

    const lines = extractParagraphsFromShape(sp);
    if (lines.length === 0) continue;

    if ((phType === 'title' || phType === 'ctrTitle') && !title) {
      title = lines.join(' ');
    } else {
      bullets.push(...lines);
    }
  }

  // Fallback if no explicit title placeholder existed
  if (!title && bullets.length > 0) {
    title = bullets.shift() || '';
  }

  // Optional solid background color
  let bgColor: string | undefined;
  const bgNodes = findElementsByLocalName(doc, 'bg');
  if (bgNodes.length > 0) {
    const clrNodes = findElementsByLocalName(bgNodes[0], 'srgbClr');
    const hex = clrNodes[0]?.getAttribute('val');
    if (hex && /^[0-9A-Fa-f]{6}$/.test(hex)) {
      bgColor = `#${hex}`;
    }
  }

  return { title, bullets, bgColor };
}

function extractSpeakerNotes(doc: Document): string {
  const shapes = findElementsByLocalName(doc, 'sp');
  const noteLines: string[] = [];
  for (const sp of shapes) {
    const phElements = findElementsByLocalName(sp, 'ph');
    const phType = phElements[0]?.getAttribute('type') || '';
    if (phType === 'sldNum') continue;
    const lines = extractParagraphsFromShape(sp);
    noteLines.push(...lines);
  }
  return noteLines.join('\n').trim();
}

export async function parsePptxFile(file: File): Promise<PowerPointDeckConfig> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.ppt') && !lowerName.endsWith('.pptx')) {
    throw new Error(
      'Formato .ppt legado (binário) não pode ser lido diretamente no navegador. Salve como .pptx no PowerPoint ou exporte os slides como PNG/JPG.'
    );
  }

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // Discover slides in ppt/slides/slideN.xml
  const slideEntries: { path: string; num: number }[] = [];
  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (match) {
      slideEntries.push({ path: relativePath, num: parseInt(match[1], 10) });
    }
  });

  if (slideEntries.length === 0) {
    throw new Error('Nenhum slide válido encontrado dentro do arquivo .pptx.');
  }

  slideEntries.sort((a, b) => a.num - b.num);

  // Cache media files converted to URLs so shared assets aren't duplicated
  const mediaUrlCache = new Map<string, string>();
  const resolveMediaUrl = async (zipPath: string): Promise<string | null> => {
    if (mediaUrlCache.has(zipPath)) {
      return mediaUrlCache.get(zipPath)!;
    }
    const entry = zip.file(zipPath);
    if (!entry) return null;

    const bytes = await entry.async('uint8array');
    const mime = getImageMimeType(zipPath);
    // Use Data URL for compact assets (< 1.2 MB) and ObjectURL for heavy media
    const url =
      bytes.byteLength <= 1_200_000
        ? `data:${mime};base64,${uint8ArrayToBase64(bytes)}`
        : URL.createObjectURL(
            new Blob(
              [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
              { type: mime }
            )
          );

    mediaUrlCache.set(zipPath, url);
    return url;
  };

  const slides: PowerPointSlide[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const entryInfo = slideEntries[i];
    const xmlStr = await zip.file(entryInfo.path)!.async('text');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const { title, bullets, bgColor } = extractSlideContent(doc);

    // Check relationships for embedded images and speaker notes
    const relsPath = entryInfo.path.replace(
      /ppt\/slides\/(slide\d+\.xml)$/i,
      'ppt/slides/_rels/$1.rels'
    );
    const imageUrls: string[] = [];
    let notes = '';

    const relsFile = zip.file(relsPath);
    if (relsFile) {
      const relsXml = await relsFile.async('text');
      const relsDoc = parser.parseFromString(relsXml, 'application/xml');
      const rels = findElementsByLocalName(relsDoc, 'Relationship');

      for (const rel of rels) {
        const typeAttr = rel.getAttribute('Type') || '';
        const target = rel.getAttribute('Target') || '';
        if (!target) continue;

        const resolvedPath = normalizeZipPath('ppt/slides', target);

        if (typeAttr.endsWith('/image') || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(resolvedPath)) {
          const mediaUrl = await resolveMediaUrl(resolvedPath);
          if (mediaUrl) imageUrls.push(mediaUrl);
        } else if (typeAttr.endsWith('/notesSlide')) {
          const notesFile = zip.file(resolvedPath);
          if (notesFile) {
            const notesXml = await notesFile.async('text');
            const notesDoc = parser.parseFromString(notesXml, 'application/xml');
            notes = extractSpeakerNotes(notesDoc);
          }
        }
      }
    }

    slides.push({
      id: `slide_${Date.now()}_${i + 1}`,
      index: i,
      title: title || (imageUrls.length > 0 ? '' : `Slide ${i + 1}`),
      bullets,
      notes: notes || undefined,
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
      bgColor: bgColor || '#0b1220',
      accentColor: '#0ea5e9',
    });
  }

  return {
    fileName: file.name,
    slides,
    currentSlideIndex: 0,
    autoAdvanceSec: 0,
    isAutoPlaying: false,
    aspectFit: 'contain',
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 2_000_000) {
      resolve(URL.createObjectURL(file));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Falha ao ler imagem ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function parseSlideImagesAsDeck(files: FileList | File[]): Promise<PowerPointDeckConfig> {
  const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
  if (fileArr.length === 0) {
    throw new Error('Nenhuma imagem válida (.png, .jpg, .webp) selecionada.');
  }

  fileArr.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const slides: PowerPointSlide[] = [];
  for (let i = 0; i < fileArr.length; i++) {
    const f = fileArr[i];
    const url = await readFileAsDataUrl(f);
    slides.push({
      id: `slide_img_${Date.now()}_${i + 1}`,
      index: i,
      title: f.name.replace(/\.[^/.]+$/, ''),
      bullets: [],
      fullSlideImageUrl: url,
      bgColor: '#080a0f',
      accentColor: '#0ea5e9',
    });
  }

  return {
    fileName: fileArr.length === 1 ? fileArr[0].name : `${fileArr.length} Slides (Imagens)`,
    slides,
    currentSlideIndex: 0,
    autoAdvanceSec: 0,
    isAutoPlaying: false,
    aspectFit: 'contain',
  };
}
