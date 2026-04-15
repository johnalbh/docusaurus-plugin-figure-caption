/**
 * Type definitions for docusaurus-plugin-figure-caption.
 *
 * @packageDocumentation
 */

import type { Root } from 'mdast';

/**
 * Numbering mode for figure captions.
 *
 * - `'per-page'`    — Restarts at 1 on every page (default)
 * - `'per-section'` — Format: `Section.N` using sidebar position
 * - `'continuous'`  — Global counter across all pages
 * - `false`         — No numbering, caption only
 */
export type NumberingMode = 'per-page' | 'per-section' | 'continuous' | false;

/**
 * Where to read the caption text from.
 *
 * - `'alt'`   — Use the image alt text (default)
 * - `'title'` — Use the image title attribute
 * - `'both'`  — Use both: "alt — title"
 */
export type CaptionSource = 'alt' | 'title' | 'both';

/**
 * Position of the figcaption relative to the image.
 */
export type CaptionPosition = 'top' | 'bottom';

/**
 * Plugin configuration options.
 */
export interface FigureCaptionOptions {
  /** Numbering mode. Default: `'per-page'` */
  numbering?: NumberingMode;

  /** Text prefix before the number. Default: `'Figure'` */
  prefix?: string;

  /** Separator between number and caption text. Default: `':'` */
  separator?: string;

  /** Where to read caption text from. Default: `'alt'` */
  captionSource?: CaptionSource;

  /** CSS class for the `<figure>` element. Default: `'figure-container'` */
  className?: string;

  /** CSS class for the `<figcaption>` element. Default: `'figure-caption'` */
  captionClassName?: string;

  /** Position of the caption. Default: `'bottom'` */
  captionPosition?: CaptionPosition;

  /** Whether to generate `id` attributes on `<figure>`. Default: `true` */
  generateId?: boolean;

  /** Prefix for generated IDs. Default: `'fig'` → `id="fig-1"` */
  idPrefix?: string;

  /** Regex patterns to exclude images from transformation. Default: `[]` */
  exclude?: RegExp[];

  /**
   * Tag pattern used in image alt text to assign a label.
   * Syntax in alt text: `![Description #my-tag](/img/path.jpg)`
   * Default: `/\s#([a-zA-Z0-9_-]+)$/`
   */
  tagPattern?: RegExp;

  /**
   * Prefix for cross-references in text.
   * Write `fig:my-tag` in text and it auto-resolves to a numbered link.
   * Default: `'fig:'`
   */
  refPrefix?: string;
}

/**
 * Internal resolved options — all fields required with defaults applied.
 */
export interface ResolvedOptions {
  numbering: NumberingMode;
  prefix: string;
  separator: string;
  captionSource: CaptionSource;
  className: string;
  captionClassName: string;
  captionPosition: CaptionPosition;
  generateId: boolean;
  idPrefix: string;
  exclude: RegExp[];
  tagPattern: RegExp;
  refPrefix: string;
}

/**
 * Registry entry for a tagged figure.
 */
export interface FigureRef {
  /** The resolved figure number */
  number: number;
  /** The anchor ID on the <figure> element */
  id: string;
}

/**
 * A remark plugin is a function that returns a transformer.
 * The transformer receives the MDAST root and mutates it.
 */
export type RemarkPlugin = (tree: Root) => void;
