import type { Root, Image, Parent, Text } from 'mdast';
import { visit, SKIP } from 'unist-util-visit';
import { resolveOptions } from './options.js';
import {
  extractCaption,
  extractTag,
  extractImageFromJsx,
  normalizeImageNode,
  shouldExclude,
  buildFigureNode,
  wrapExistingImgInFigure,
} from './transform.js';
import type { FigureCaptionOptions, ResolvedOptions, FigureRef } from './types.js';

/**
 * Check if a parent node is inside a table.
 */
function isTableParent(parent: Parent): boolean {
  return (
    parent.type === 'tableCell' ||
    parent.type === 'table' ||
    parent.type === 'tableRow'
  );
}

/**
 * Check if a node is a link wrapping an image (e.g., badge/button images).
 */
function isImageLink(parent: Parent): boolean {
  return parent.type === 'link';
}

/**
 * Remark plugin that transforms markdown images into `<figure>` elements
 * with numbered `<figcaption>` captions.
 *
 * Features:
 * - Auto-wraps standalone images in `<figure>` with numbered captions
 * - Tags: Add `#my-tag` at the end of alt text to assign a label
 * - Cross-references: Write `fig:my-tag` in text → auto-resolves to a clickable numbered link
 * - Handles both standard MDAST `image` nodes and Docusaurus JSX `<img>` elements
 * - Skips images inside tables and links (badges/buttons)
 *
 * @example
 * ```markdown
 * ![Weather forecast #forecast](/img/forecast.jpg)
 *
 * As shown in fig:forecast, the weather data is...
 * ```
 *
 * @example
 * ```typescript
 * // docusaurus.config.ts
 * remarkPlugins: [
 *   [require('docusaurus-plugin-figure-caption').default, { numbering: 'per-page' }],
 * ]
 * ```
 */
function plugin(options?: FigureCaptionOptions) {
  const resolved: ResolvedOptions = resolveOptions(options);

  return (tree: Root) => {
    /**
     * Registry: tag name → { number, id }
     * Built in Pass 1, consumed in Pass 2.
     */
    const registry = new Map<string, FigureRef>();
    let counter = 0;

    // ── Pass 1: Transform images into <figure> and build tag registry ──

    // We collect replacements first, then apply them,
    // to avoid mutating the tree while visiting.
    const replacements: Array<{
      parent: Parent;
      index: number;
      figureNode: any;
    }> = [];

    // Visit ALL nodes to find images in both formats:
    // 1. Standard MDAST `image` nodes (remark-only / images in links)
    // 2. MDX JSX `<img>` elements (Docusaurus transforms images to these)
    visit(tree, (node: any, index: number | undefined, parent: Parent | undefined) => {
      if (!parent || index === undefined) return;

      // Skip nodes inside tables
      if (isTableParent(parent)) return;

      // Skip images inside links (e.g., badge images like Postman button)
      if (isImageLink(parent)) return;

      // Try to normalize the node as an image
      let img;
      let isJsxImg = false;
      if (node.type === 'image') {
        img = normalizeImageNode(node as Image);
      } else {
        img = extractImageFromJsx(node);
        if (img) isJsxImg = true;
      }
      if (!img) return;

      // Skip excluded images
      if (shouldExclude(img.url, resolved.exclude)) return;

      // Extract tag from alt text
      const { tag, cleanAlt } = extractTag(img.alt, resolved.tagPattern);

      // Update the alt with the tag stripped
      const normalizedImg = { ...img, alt: cleanAlt };

      // Extract caption text (uses the cleaned alt)
      const captionText = extractCaption(normalizedImg, resolved);

      // Increment counter
      counter++;
      const figureNumber = resolved.numbering !== false ? counter : false;

      // Register tag if present
      const customId = tag ?? undefined;
      if (tag && figureNumber !== false) {
        registry.set(tag, {
          number: figureNumber as number,
          id: `${resolved.idPrefix}-${tag}`,
        });
      }

      // Build the figure node
      let figureNode;
      if (isJsxImg) {
        // Wrap the existing JSX <img> node (preserves Docusaurus's require() expression)
        figureNode = wrapExistingImgInFigure(node, captionText, figureNumber, resolved, cleanAlt, customId);
      } else {
        // Build a new figure node from the MDAST image
        figureNode = buildFigureNode(normalizedImg, captionText, figureNumber, resolved, customId);
      }

      replacements.push({ parent, index, figureNode });

      return SKIP;
    });

    // Apply replacements in reverse order to preserve indices
    for (let i = replacements.length - 1; i >= 0; i--) {
      const { parent, index, figureNode } = replacements[i];
      parent.children.splice(index, 1, figureNode as any);
    }

    // ── Pass 2: Resolve cross-references ──
    // In standard remark: `fig:tag` is plain text → regex match
    // In Docusaurus MDX: `fig:tag` is parsed as text("fig") + textDirective({ name: "tag" })
    // We handle BOTH cases for portability.

    if (registry.size === 0) return;

    // Derive the keyword before `:` from refPrefix (e.g., "fig:" → "fig")
    const refKeyword = resolved.refPrefix.replace(/:$/, '');

    // --- Strategy A: Handle textDirective nodes (Docusaurus/MDX) ---
    const directiveReplacements: Array<{
      parent: Parent;
      textIndex: number;   // index of the preceding text node
      directiveIndex: number; // index of the textDirective node
      newNodes: any[];
    }> = [];

    visit(tree, 'textDirective', (node: any, index: number | undefined, parent: Parent | undefined) => {
      if (!parent || index === undefined || index === 0) return;

      const tag = node.name;
      const ref = registry.get(tag);
      if (!ref) return;

      // Check the preceding sibling — it should be a text node ending with the keyword
      const prevSibling = parent.children[index - 1] as any;
      if (!prevSibling || prevSibling.type !== 'text') return;
      if (!prevSibling.value.endsWith(refKeyword)) return;

      // Strip the keyword from the preceding text
      const cleanedText = prevSibling.value.slice(0, -refKeyword.length);

      const newNodes: any[] = [];
      if (cleanedText.length > 0) {
        newNodes.push({ type: 'text', value: cleanedText });
      }

      // Build the link
      newNodes.push({
        type: 'link',
        url: `#${ref.id}`,
        children: [{ type: 'text', value: `${resolved.prefix} ${ref.number}` }],
      });

      directiveReplacements.push({
        parent,
        textIndex: index - 1,
        directiveIndex: index,
        newNodes,
      });
    });

    // Apply directive replacements in reverse order
    for (let i = directiveReplacements.length - 1; i >= 0; i--) {
      const { parent, textIndex, directiveIndex, newNodes } = directiveReplacements[i];
      // Remove the textDirective node first (higher index)
      parent.children.splice(directiveIndex, 1);
      // Replace the preceding text node with the new nodes
      parent.children.splice(textIndex, 1, ...newNodes);
    }

    // --- Strategy B: Handle plain text refs (pure remark, no MDX) ---
    const escapedPrefix = resolved.refPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refRegex = new RegExp(`${escapedPrefix}([a-zA-Z0-9_-]+)`, 'g');

    const textReplacements: Array<{
      parent: Parent;
      index: number;
      newNodes: any[];
    }> = [];

    visit(tree, 'text', (node: Text, index: number | undefined, parent: Parent | undefined) => {
      if (!parent || index === undefined) return;
      if (!refRegex.test(node.value)) return;

      refRegex.lastIndex = 0;

      const parts: any[] = [];
      let lastIndex = 0;
      let match;

      while ((match = refRegex.exec(node.value)) !== null) {
        const tag = match[1];
        const ref = registry.get(tag);
        if (!ref) continue;

        if (match.index > lastIndex) {
          parts.push({ type: 'text', value: node.value.slice(lastIndex, match.index) });
        }

        parts.push({
          type: 'link',
          url: `#${ref.id}`,
          children: [{ type: 'text', value: `${resolved.prefix} ${ref.number}` }],
        });

        lastIndex = match.index + match[0].length;
      }

      if (parts.length === 0) return;

      if (lastIndex < node.value.length) {
        parts.push({ type: 'text', value: node.value.slice(lastIndex) });
      }

      textReplacements.push({ parent, index, newNodes: parts });
    });

    for (let i = textReplacements.length - 1; i >= 0; i--) {
      const { parent, index, newNodes } = textReplacements[i];
      parent.children.splice(index, 1, ...newNodes);
    }
  };
}

export default plugin;
export { plugin };
