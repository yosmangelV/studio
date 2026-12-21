import { checkSelfie } from '../src/app/domain/check-selfie';
import { faceSkinFromLandmarks } from '../src/app/domain/face-oval';
import { createMask } from '../src/app/domain/masks';
import { meanLuma } from '../src/app/domain/image-ops';
import { renderTryOn } from '../src/app/domain/try-on';
import { RgbaImage } from '../src/app/domain/types';
import { loadPhoto, toCanvas } from './canvas';
import { debugView } from './debug-view';
import { PLACEHOLDER_ANCHORS, PlaceholderCut, placeholderOverlay } from './overlays';
import { Analyzer, createAnalyzer } from './vision';

type Rating = 'creíble' | 'peluca';

interface RowResult {
  readonly index: number;
  readonly check: string;
  readonly faceMs: number;
  readonly segmentMs: number;
  readonly renderMs: number;
  readonly ratings: Map<PlaceholderCut, Rating>;
}

const CUTS: readonly PlaceholderCut[] = ['taper-fade', 'buzz-cut'];
const TRANSPARENT: RgbaImage = { width: 2, height: 2, data: new Uint8ClampedArray(16) };

const input = element<HTMLInputElement>('photos');
const copyButton = element<HTMLButtonElement>('copy');
const status = element<HTMLElement>('status');
const rows = element<HTMLTableSectionElement>('rows');
const results: RowResult[] = [];
// One number per attempted photo, across batches, shared by failures, rows and the copied table.
let attempts = 0;

const overlays = new Map(CUTS.map((cut) => [cut, placeholderOverlay(cut)] as const));

const analyzer = await createAnalyzer().catch((error: unknown) => {
  status.textContent = `No se pudieron cargar los modelos. ¿Has ejecutado fetch-mediapipe.mjs? (${String(error)})`;
  return null;
});
if (analyzer !== null) {
  status.textContent = `Modelos listos (${analyzer.delegate}). Elige fotos.`;
  input.disabled = false;
  input.addEventListener('change', () => void processFiles(analyzer, Array.from(input.files ?? [])));
  copyButton.addEventListener('click', () => void copyResults());
}

async function processFiles(vision: Analyzer, files: File[]): Promise<void> {
  const failed: number[] = [];
  for (const [position, file] of files.entries()) {
    status.textContent = `Procesando ${position + 1} de ${files.length}…`;
    const index = ++attempts;
    try {
      await processOne(vision, file, index);
    } catch (error: unknown) {
      // One unreadable photo must not stop the batch. File names are not shown (personal data).
      failed.push(index);
      console.error(`Photo ${index} failed`, error);
    }
    // Let the page paint between photos.
    await new Promise((resolve) => setTimeout(resolve));
  }
  const failures = failed.length === 0 ? '' : ` No se pudieron leer: ${failed.join(', ')}.`;
  status.textContent = `${results.length} fotos procesadas.${failures}`;
  copyButton.disabled = results.length === 0;
}

async function processOne(vision: Analyzer, file: File, index: number): Promise<void> {
  const { image, canvas } = await loadPhoto(file);
  const analysis = vision.analyze(canvas);
  const landmarks = analysis.faces[0] ?? null;
  const faceSkinMask =
    landmarks === null ? createMask(image.width, image.height) : faceSkinFromLandmarks(landmarks, analysis.hairMask);
  const check = checkSelfie({
    faces: analysis.faces,
    imageWidth: image.width,
    faceLuma: meanLuma(image, faceSkinMask),
  });

  const result: RowResult = {
    index,
    check: check.kind,
    faceMs: analysis.faceMs,
    segmentMs: analysis.segmentMs,
    renderMs: 0,
    ratings: new Map(),
  };
  results.push(result);

  const row = rows.insertRow();
  row.insertCell().textContent = String(result.index);
  row.insertCell().append(toCanvas(image));
  row.insertCell().append(debugView(image, analysis.hairMask, faceSkinMask, landmarks));

  if (landmarks === null) {
    row.insertCell().append(note(`Sin cara (${check.kind})`, true));
    return;
  }

  const base = { selfie: image, landmarks, hairMask: analysis.hairMask, faceSkinMask };
  // A transparent overlay shows the shave on its own.
  row.insertCell().append(cell(renderTryOn({ ...base, overlay: TRANSPARENT, anchors: PLACEHOLDER_ANCHORS })));

  let renderMs = 0;
  for (const cut of CUTS) {
    const t0 = performance.now();
    const tryOn = renderTryOn({ ...base, overlay: overlays.get(cut) as RgbaImage, anchors: PLACEHOLDER_ANCHORS });
    renderMs = Math.max(renderMs, performance.now() - t0);
    const td = row.insertCell();
    td.append(cell(tryOn));
    if (tryOn.kind === 'ok') td.append(ratingButtons(result, cut));
  }

  Object.assign(result, { renderMs });
  row.cells[0].append(
    note(`${check.kind}\ncara ${ms(analysis.faceMs)} · pelo ${ms(analysis.segmentMs)} · corte ${ms(renderMs)}`, check.kind !== 'ok'),
  );
}

function cell(result: ReturnType<typeof renderTryOn>): HTMLElement {
  return result.kind === 'ok' ? toCanvas(result.image) : note(result.kind, true);
}

function ratingButtons(result: RowResult, cut: PlaceholderCut): HTMLElement {
  const group = document.createElement('div');
  group.className = 'rate';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `Valoración foto ${result.index}, ${cut}`);
  const buttons = (['creíble', 'peluca'] as const).map((rating) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = rating;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      result.ratings.set(cut, rating);
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
    });
    return button;
  });
  group.append(...buttons);
  return group;
}

/** Markdown table for SPEC.md. No file names: photos stay anonymous. */
async function copyResults(): Promise<void> {
  const lines = [
    '| # | Control | Cara (ms) | Pelo (ms) | Corte (ms) | Taper fade | Buzz cut |',
    '|---|---|---|---|---|---|---|',
    ...results.map((r) =>
      `| ${r.index} | ${r.check} | ${Math.round(r.faceMs)} | ${Math.round(r.segmentMs)} | ${Math.round(r.renderMs)} | ${r.ratings.get('taper-fade') ?? '-'} | ${r.ratings.get('buzz-cut') ?? '-'} |`,
    ),
  ];
  await navigator.clipboard.writeText(lines.join('\n'));
  status.textContent = 'Resultados copiados.';
}

function note(text: string, bad: boolean): HTMLElement {
  const p = document.createElement('p');
  p.className = bad ? 'meta bad' : 'meta';
  p.style.whiteSpace = 'pre-line';
  p.textContent = text;
  return p;
}

function ms(value: number): string {
  return `${Math.round(value)} ms`;
}

function element<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`#${id} missing`);
  return el as T;
}

