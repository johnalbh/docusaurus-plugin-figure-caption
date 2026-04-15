import type { Image, Parent } from 'mdast';
import type { ResolvedOptions } from './types.js';

/**
 * MdxJsxAttribute — a single JSX attribute in the AST.
 */
interface MdxJsxAttribute {
  type: 'mdxJsxAttribute';
  name: string;
  value: string;
}

/**
 * MdxJsxFlowElement — a JSX element node in the MDAST (block-level).
 * This is what Docusaurus/MDX expects instead of raw HTML nodes.
 */
export interface MdxJsxFlowElement {
  type: 'mdxJsxFlowElement';
  name: string;
  attributes: MdxJsxAttribute[];
  children: (MdxJsxFlowElement | MdxText)[];
  data?: { _mdxExplicitJsx: boolean };
}

/**
 * MdxJsxTextElement — inline JSX element (used for links in text).
 */
export interface MdxJsxTextElement {
  type: 'mdxJsxTextElement';
  name: string;
  attributes: MdxJsxAttribute[];
  children: (MdxJsxTextElement | MdxText)[];
  data?: { _mdxExplicitJsx: boolean };
}

/**
 * Simple text node.
 */
interface MdxText {
  type: 'text';
  value: string;
}

/**
 * Normalized image data extracted from either a standard MDAST `image` node
 * or an MDX JSX `<img>` element (as Docusaurus transforms images before
 * user remark plugins run).
 */
export interface NormalizedImage {
  url: string;
  alt: string;
  title: string | null;
}

/**
 * Helper to create a JSX attribute.
 */
function attr(name: string, value: string): MdxJsxAttribute {
  return { type: 'mdxJsxAttribute', name, value };
}

/**
 * Try to extract image data from a JSX element node.
 * Handles Docusaurus's transformImage plugin which converts images into
 * mdxJsxTextElement nodes where `src` is a complex require() expression.
 * Returns null if the node is not an `<img>` element.
 */
export function extractImageFromJsx(node: any): NormalizedImage | null {
  if (
    (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
    node.name === 'img'
  ) {
    const getAttrString = (name: string): string | null => {
      const a = node.attributes?.find((attr: any) => attr.name === name);
      if (!a) return null;
      if (typeof a.value === 'string') return a.value;
      return null;
    };

    const getAttrRaw = (name: string): any => {
      const a = node.attributes?.find((attr: any) => attr.name === name);
      return a?.value ?? null;
    };

    // src can be a string (direct URL) or an expression (Docusaurus require())
    const srcValue = getAttrRaw('src');
    let url: string;

    if (typeof srcValue === 'string') {
      url = srcValue;
    } else if (srcValue && typeof srcValue === 'object' && srcValue.value) {
      // Expression value — extract the original file path for exclusion matching
      // The value looks like: require("...loader!./path/to/image.jpg").default + ""
      const exprStr = String(srcValue.value);
      const pathMatch = exprStr.match(/!([^"!]+)\)/) ?? exprStr.match(/["']([^"']+\.(?:jpg|jpeg|png|gif|svg|webp))/i);
      url = pathMatch ? pathMatch[1] : exprStr;
    } else {
      // No src at all — skip
      return null;
    }

    return {
      url,
      alt: getAttrString('alt') ?? '',
      title: getAttrString('title'),
    };
  }

  return null;
}

/**
 * Normalize an MDAST Image node to NormalizedImage.
 */
export function normalizeImageNode(node: Image): NormalizedImage {
  return {
    url: node.url,
    alt: node.alt?.trim() ?? '',
    title: node.title?.trim() ?? null,
  };
}

/**
 * Extract a tag from the alt text.
 * Syntax: `![Description #my-tag](/img/path.jpg)` — the `#tag` at the end is captured.
 * Returns the tag name and the cleaned alt text (tag stripped).
 */
export function extractTag(
  alt: string,
  tagPattern: RegExp
): { tag: string | null; cleanAlt: string } {
  const match = alt.match(tagPattern);
  if (!match) return { tag: null, cleanAlt: alt };

  const tag = match[1];
  const cleanAlt = alt.replace(tagPattern, '').trim();
  return { tag, cleanAlt };
}

/**
 * Extract caption text from normalized image data based on the configured source.
 */
export function extractCaption(img: NormalizedImage, options: ResolvedOptions): string {
  const { tag, cleanAlt } = extractTag(img.alt, options.tagPattern);
  const alt = cleanAlt;
  const title = img.title?.trim() ?? '';

  switch (options.captionSource) {
    case 'title':
      return title;
    case 'both':
      if (alt && title) return `${alt} \u2014 ${title}`;
      return alt || title;
    case 'alt':
    default:
      return alt;
  }
}

/**
 * Clean markdown formatting from caption text.
 * Removes *italic*, **bold**, etc.
 */
export function cleanCaption(text: string): string {
  return text
    .replace(/\*{1,3}(.*?)\*{1,3}/g, '$1')
    .replace(/_{1,3}(.*?)_{1,3}/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

/**
 * Build the formatted caption label.
 * e.g. "Figure 1: Description of the image."
 */
export function buildCaptionLabel(
  captionText: string,
  figureNumber: number | false,
  options: ResolvedOptions
): string {
  const cleaned = cleanCaption(captionText);

  if (figureNumber === false || options.numbering === false) {
    return cleaned;
  }

  const { prefix, separator } = options;
  return `${prefix} ${figureNumber}${separator} ${cleaned}`;
}

/**
 * Check if an image URL should be excluded from transformation.
 */
export function shouldExclude(url: string, exclude: RegExp[]): boolean {
  return exclude.some((pattern) => pattern.test(url));
}

/**
 * Check if parent is a table-related node.
 */
export function isInsideTable(_node: any, ancestors: Parent[]): boolean {
  return ancestors.some(
    (ancestor) =>
      ancestor.type === 'table' ||
      ancestor.type === 'tableRow' ||
      ancestor.type === 'tableCell'
  );
}

/**
 * Determine if caption label has meaningful text (not just "Figure N:").
 */
function hasMeaningfulCaption(label: string, figureNumber: number | false): boolean {
  if (figureNumber === false) {
    return label.trim().length > 0;
  }
  // Strip "Figure N:" prefix and check if anything remains
  const withoutPrefix = label.replace(/^\S+\s*\d+\s*\S?\s*/, '').trim();
  return withoutPrefix.length > 0;
}

/**
 * Build a <figcaption> JSX AST node.
 */
function buildFigcaptionNode(label: string, captionClassName: string): MdxJsxFlowElement {
  const attrs: MdxJsxAttribute[] = [];
  if (captionClassName) {
    attrs.push(attr('className', captionClassName));
  }

  return {
    type: 'mdxJsxFlowElement',
    name: 'figcaption',
    attributes: attrs,
    children: [{ type: 'text', value: label }],
    data: { _mdxExplicitJsx: true },
  };
}

/**
 * Build an MDX JSX AST node for a <figure> element wrapping an image.
 *
 * Uses `mdxJsxFlowElement` nodes instead of raw HTML strings,
 * which is required for Docusaurus/MDX compatibility.
 *
 * @param img - Normalized image data
 * @param captionText - Already-extracted caption text (tag stripped)
 * @param figureNumber - The assigned figure number, or false if numbering is off
 * @param options - Resolved plugin options
 * @param customId - Optional custom ID from a tag (e.g., 'download' → 'fig-download')
 */
export function buildFigureNode(
  img: NormalizedImage,
  captionText: string,
  figureNumber: number | false,
  options: ResolvedOptions,
  customId?: string
): MdxJsxFlowElement {
  const { className, captionClassName, captionPosition, generateId, idPrefix } = options;

  const label = buildCaptionLabel(captionText, figureNumber, options);

  // Build <figure> attributes
  const figureAttrs: MdxJsxAttribute[] = [];
  if (generateId) {
    if (customId) {
      figureAttrs.push(attr('id', `${idPrefix}-${customId}`));
    } else if (figureNumber !== false) {
      figureAttrs.push(attr('id', `${idPrefix}-${figureNumber}`));
    }
  }
  if (className) {
    figureAttrs.push(attr('className', className));
  }

  // Build <img> element
  const imgAttrs: MdxJsxAttribute[] = [
    attr('src', img.url),
    attr('alt', img.alt ?? ''),
  ];
  if (img.title) {
    imgAttrs.push(attr('title', img.title));
  }
  imgAttrs.push(attr('loading', 'lazy'));

  const imgNode: MdxJsxFlowElement = {
    type: 'mdxJsxFlowElement',
    name: 'img',
    attributes: imgAttrs,
    children: [],
    data: { _mdxExplicitJsx: true },
  };

  // Assemble children based on caption position
  const children: MdxJsxFlowElement[] = [];
  const showCaption = hasMeaningfulCaption(label, figureNumber);

  if (captionPosition === 'top' && showCaption) {
    children.push(buildFigcaptionNode(label, captionClassName));
  }

  children.push(imgNode);

  if (captionPosition === 'bottom' && showCaption) {
    children.push(buildFigcaptionNode(label, captionClassName));
  }

  return {
    type: 'mdxJsxFlowElement',
    name: 'figure',
    attributes: figureAttrs,
    children,
    data: { _mdxExplicitJsx: true },
  };
}

/**
 * Wrap an existing JSX `<img>` element in a `<figure>` with `<figcaption>`.
 *
 * Used when Docusaurus's transformImage has already converted the markdown
 * image into an mdxJsxTextElement with a complex require() expression for src.
 * We preserve the original node and just wrap it.
 */
export function wrapExistingImgInFigure(
  imgNode: any,
  captionText: string,
  figureNumber: number | false,
  options: ResolvedOptions,
  cleanAlt: string,
  customId?: string
): MdxJsxFlowElement {
  const { className, captionClassName, captionPosition, generateId, idPrefix } = options;

  const label = buildCaptionLabel(captionText, figureNumber, options);

  // Update the alt attribute on the existing img node to strip the tag
  const altAttr = imgNode.attributes?.find((a: any) => a.name === 'alt');
  if (altAttr) {
    altAttr.value = cleanAlt;
  }

  // Ensure the img node is a flow element (block-level) for proper rendering
  const wrappedImg = { ...imgNode, type: 'mdxJsxFlowElement' };

  // Build <figure> attributes
  const figureAttrs: MdxJsxAttribute[] = [];
  if (generateId) {
    if (customId) {
      figureAttrs.push(attr('id', `${idPrefix}-${customId}`));
    } else if (figureNumber !== false) {
      figureAttrs.push(attr('id', `${idPrefix}-${figureNumber}`));
    }
  }
  if (className) {
    figureAttrs.push(attr('className', className));
  }

  // Assemble children based on caption position
  const children: (MdxJsxFlowElement | any)[] = [];
  const showCaption = hasMeaningfulCaption(label, figureNumber);

  if (captionPosition === 'top' && showCaption) {
    children.push(buildFigcaptionNode(label, captionClassName));
  }

  children.push(wrappedImg);

  if (captionPosition === 'bottom' && showCaption) {
    children.push(buildFigcaptionNode(label, captionClassName));
  }

  return {
    type: 'mdxJsxFlowElement',
    name: 'figure',
    attributes: figureAttrs,
    children,
    data: { _mdxExplicitJsx: true },
  };
}