import type { FigureCaptionOptions, ResolvedOptions } from './types.js';

/**
 * Default configuration values.
 */
const DEFAULTS: ResolvedOptions = {
  numbering: 'per-page',
  prefix: 'Figure',
  separator: ':',
  captionSource: 'alt',
  className: 'figure-container',
  captionClassName: 'figure-caption',
  captionPosition: 'bottom',
  generateId: true,
  idPrefix: 'fig',
  exclude: [],
  tagPattern: /\s#([a-zA-Z0-9_-]+)$/,
  refPrefix: 'fig:',
};

/**
 * Merge user options with defaults.
 * Validates critical fields and returns a fully resolved config.
 */
export function resolveOptions(userOptions?: FigureCaptionOptions): ResolvedOptions {
  if (!userOptions) {
    return { ...DEFAULTS };
  }

  const resolved: ResolvedOptions = {
    numbering: userOptions.numbering ?? DEFAULTS.numbering,
    prefix: userOptions.prefix ?? DEFAULTS.prefix,
    separator: userOptions.separator ?? DEFAULTS.separator,
    captionSource: userOptions.captionSource ?? DEFAULTS.captionSource,
    className: userOptions.className ?? DEFAULTS.className,
    captionClassName: userOptions.captionClassName ?? DEFAULTS.captionClassName,
    captionPosition: userOptions.captionPosition ?? DEFAULTS.captionPosition,
    generateId: userOptions.generateId ?? DEFAULTS.generateId,
    idPrefix: userOptions.idPrefix ?? DEFAULTS.idPrefix,
    exclude: userOptions.exclude ?? DEFAULTS.exclude,
    tagPattern: userOptions.tagPattern ?? DEFAULTS.tagPattern,
    refPrefix: userOptions.refPrefix ?? DEFAULTS.refPrefix,
  };

  // Validate numbering mode
  const validModes = ['per-page', 'per-section', 'continuous', false];
  if (!validModes.includes(resolved.numbering as string | false)) {
    throw new Error(
      `[docusaurus-plugin-figure-caption] Invalid numbering mode: "${resolved.numbering}". ` +
        `Valid values: 'per-page', 'per-section', 'continuous', false.`
    );
  }

  // Validate captionSource
  const validSources = ['alt', 'title', 'both'];
  if (!validSources.includes(resolved.captionSource)) {
    throw new Error(
      `[docusaurus-plugin-figure-caption] Invalid captionSource: "${resolved.captionSource}". ` +
        `Valid values: 'alt', 'title', 'both'.`
    );
  }

  // Validate captionPosition
  const validPositions = ['top', 'bottom'];
  if (!validPositions.includes(resolved.captionPosition)) {
    throw new Error(
      `[docusaurus-plugin-figure-caption] Invalid captionPosition: "${resolved.captionPosition}". ` +
        `Valid values: 'top', 'bottom'.`
    );
  }

  return resolved;
}
