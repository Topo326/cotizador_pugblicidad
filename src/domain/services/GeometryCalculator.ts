import type { Geometry } from '../model/Quote';
import type { SignSpec } from '../model/SignSpec';

/** Calcula áreas y metros lineales a partir de la especificación (ya normalizada). */
export function calculateGeometry(spec: SignSpec): Geometry {
  const wM = spec.widthCm / 100;
  const hM = spec.heightCm / 100;
  const areaM2 = wM * hM;
  const marqueeM2 = spec.jobType === 'fachada' && spec.hasMarquee ? wM * (spec.marqueeAdvCm / 100) : 0;

  const charCount = Math.max(3, spec.text.replace(/\s+/g, '').length);
  let perimM = 2 * (wM + hM);
  switch (spec.jobType) {
    case 'corporeos':
      perimM = Math.max(wM * 2.4, charCount * (hM * 2.8));
      break;
    case 'fachada':
      perimM = Math.max(wM * 1.8, charCount * (hM * 0.52 * 2.6));
      break;
    case 'neon':
      perimM = Math.max(wM * 2.2, charCount * (hM * 2.4));
      break;
    case 'cajaluz':
      break;
  }

  return { areaM2, marqueeM2, totalAreaM2: areaM2 + marqueeM2, perimM };
}
