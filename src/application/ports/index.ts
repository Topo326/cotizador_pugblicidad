import type { PricingConfig } from '../../domain/model/PricingConfig';
import type { Quote } from '../../domain/model/Quote';
import type { SignSpec } from '../../domain/model/SignSpec';
import type { WallStyle } from '../../domain/model/types';
import type { QuoteItem } from '../dto/QuoteDocument';

export interface PricingConfigRepository {
  load(): PricingConfig;
  save(config: PricingConfig): void;
}

export interface CartRepository {
  load(): QuoteItem[];
  save(items: QuoteItem[]): void;
}

/** Borrador de trabajo que sobrevive a una recarga de página. */
export interface SessionDraft {
  spec: SignSpec;
  clientName: string;
  checklist: Record<string, boolean>;
}

export interface DraftRepository {
  load(): SessionDraft | null;
  save(draft: SessionDraft): void;
}

/** Genera números correlativos de presupuesto. */
export interface QuoteSequence {
  next(): number;
}

export interface ClipboardPort {
  copyText(text: string): Promise<boolean>;
}

export interface SceneOptions {
  exploded: boolean;
  autoRotate: boolean;
  showCotas: boolean;
  night: boolean;
  wallStyle: WallStyle;
}

/** Puerto del visor 3D. La implementación (Three.js) vive en infraestructura. */
export interface SignRenderer {
  render(quote: Quote, options: SceneOptions): void;
  resetCamera(): void;
  /** Devuelve la imagen actual del visor como data URL PNG. */
  capturePng(): string;
}
