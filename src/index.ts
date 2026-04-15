/**
 * docusaurus-plugin-figure-caption
 *
 * A remark plugin that auto-wraps images in <figure> elements
 * with numbered <figcaption> captions and cross-reference support.
 *
 * @packageDocumentation
 */

export { default, plugin } from './plugin.js';
export { resolveOptions } from './options.js';
export type {
  FigureCaptionOptions,
  NumberingMode,
  CaptionSource,
  CaptionPosition,
  ResolvedOptions,
  FigureRef,
} from './types.js';
