import { describe, it, expect } from 'vitest';
import { remark } from 'remark';
import plugin from '../src/plugin.js';
import type { MdxJsxFlowElement } from '../src/transform.js';
import type { Root } from 'mdast';

/**
 * Helper: process markdown through the plugin and return the AST.
 */
async function processToAst(md: string, options = {}): Promise<Root> {
  const processor = remark().use(plugin, options);
  const tree = processor.parse(md);
  const result = await processor.run(tree);
  return result as Root;
}

/**
 * Helper: find all mdxJsxFlowElement nodes with name 'figure' in the tree.
 */
function findFigures(tree: Root): MdxJsxFlowElement[] {
  const figures: MdxJsxFlowElement[] = [];
  function walk(node: any) {
    if (node.type === 'mdxJsxFlowElement' && node.name === 'figure') {
      figures.push(node);
    }
    if (node.children) {
      for (const child of node.children) {
        walk(child);
      }
    }
  }
  walk(tree);
  return figures;
}

/**
 * Helper: find all link nodes in the tree.
 */
function findLinks(tree: Root): any[] {
  const links: any[] = [];
  function walk(node: any) {
    if (node.type === 'link') {
      links.push(node);
    }
    if (node.children) {
      for (const child of node.children) {
        walk(child);
      }
    }
  }
  walk(tree);
  return links;
}

/**
 * Helper: get attribute value from a JSX node.
 */
function getAttr(node: MdxJsxFlowElement, name: string): string | undefined {
  const attr = node.attributes.find((a: any) => a.name === name);
  return attr?.value;
}

/**
 * Helper: find child element by name.
 */
function findChild(node: MdxJsxFlowElement, name: string): MdxJsxFlowElement | undefined {
  return node.children.find(
    (c: any) => c.type === 'mdxJsxFlowElement' && c.name === name
  ) as MdxJsxFlowElement | undefined;
}

/**
 * Helper: get text content of a figcaption.
 */
function getCaptionText(figure: MdxJsxFlowElement): string | undefined {
  const figcaption = findChild(figure, 'figcaption');
  if (!figcaption) return undefined;
  const textNode = figcaption.children.find((c: any) => c.type === 'text') as any;
  return textNode?.value;
}

// ---------------------------------------------------------------------------
// Basic transformation
// ---------------------------------------------------------------------------
describe('basic figure transformation', () => {
  it('wraps a single image in <figure> with numbered <figcaption>', async () => {
    const tree = await processToAst('![Weather forecast for Juktan.](/img/forecast.jpg)');
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(getAttr(figures[0], 'id')).toBe('fig-1');
    expect(getAttr(figures[0], 'className')).toBe('figure-container');

    const img = findChild(figures[0], 'img')!;
    expect(getAttr(img, 'src')).toBe('/img/forecast.jpg');
    expect(getAttr(img, 'alt')).toBe('Weather forecast for Juktan.');

    expect(getCaptionText(figures[0])).toBe('Figure 1: Weather forecast for Juktan.');
  });

  it('numbers multiple images sequentially', async () => {
    const input = [
      '![First image.](/img/first.jpg)',
      '',
      '![Second image.](/img/second.jpg)',
      '',
      '![Third image.](/img/third.jpg)',
    ].join('\n');

    const tree = await processToAst(input);
    const figures = findFigures(tree);

    expect(figures).toHaveLength(3);
    expect(getCaptionText(figures[0])).toBe('Figure 1: First image.');
    expect(getCaptionText(figures[1])).toBe('Figure 2: Second image.');
    expect(getCaptionText(figures[2])).toBe('Figure 3: Third image.');
    expect(getAttr(figures[0], 'id')).toBe('fig-1');
    expect(getAttr(figures[1], 'id')).toBe('fig-2');
    expect(getAttr(figures[2], 'id')).toBe('fig-3');
  });

  it('adds loading="lazy" to images', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)');
    const figures = findFigures(tree);
    const img = findChild(figures[0], 'img')!;

    expect(getAttr(img, 'loading')).toBe('lazy');
  });
});

// ---------------------------------------------------------------------------
// Caption source
// ---------------------------------------------------------------------------
describe('captionSource option', () => {
  it('uses alt text by default', async () => {
    const tree = await processToAst('![Alt text here.](/img/test.jpg "Title text here")');
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toBe('Figure 1: Alt text here.');

    // Title still on <img> as attribute
    const img = findChild(figures[0], 'img')!;
    expect(getAttr(img, 'title')).toBe('Title text here');
  });

  it('uses title when captionSource is "title"', async () => {
    const tree = await processToAst('![Alt text.](/img/test.jpg "Title text here")', {
      captionSource: 'title',
    });
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toBe('Figure 1: Title text here');
  });

  it('combines alt and title when captionSource is "both"', async () => {
    const tree = await processToAst('![Alt text.](/img/test.jpg "Title text")', {
      captionSource: 'both',
    });
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toContain('Alt text.');
    expect(getCaptionText(figures[0])).toContain('Title text');
  });
});

// ---------------------------------------------------------------------------
// No alt text
// ---------------------------------------------------------------------------
describe('images without alt text', () => {
  it('wraps in <figure> without <figcaption> when no alt text', async () => {
    const tree = await processToAst('![](/img/test.jpg)');
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(findChild(figures[0], 'img')).toBeDefined();
    expect(findChild(figures[0], 'figcaption')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Caption text cleaning
// ---------------------------------------------------------------------------
describe('caption text cleaning', () => {
  it('strips markdown bold from alt text', async () => {
    const tree = await processToAst('![**Bold caption text**.](/img/test.jpg)');
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toBe('Figure 1: Bold caption text.');
  });

  it('strips markdown italic from alt text', async () => {
    const tree = await processToAst('![*Italic caption text*](/img/test.jpg)');
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toBe('Figure 1: Italic caption text');
  });
});

// ---------------------------------------------------------------------------
// Exclude patterns
// ---------------------------------------------------------------------------
describe('exclude option', () => {
  it('skips images matching exclude patterns', async () => {
    const input = [
      '![Logo.](/img/logo.svg)',
      '',
      '![Real image.](/img/forecast.jpg)',
    ].join('\n');

    const tree = await processToAst(input, { exclude: [/logo\.svg/] });
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(getCaptionText(figures[0])).toBe('Figure 1: Real image.');
  });

  it('supports multiple exclude patterns', async () => {
    const input = [
      '![Favicon.](/img/favicon.ico)',
      '',
      '![Logo.](/img/logo.svg)',
      '',
      '![Content.](/img/content.jpg)',
    ].join('\n');

    const tree = await processToAst(input, {
      exclude: [/favicon/, /logo\.svg/],
    });
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(getCaptionText(figures[0])).toBe('Figure 1: Content.');
  });
});

// ---------------------------------------------------------------------------
// Numbering disabled
// ---------------------------------------------------------------------------
describe('numbering: false', () => {
  it('generates figcaption without number', async () => {
    const tree = await processToAst('![Description.](/img/test.jpg)', { numbering: false });
    const figures = findFigures(tree);

    expect(getCaptionText(figures[0])).toBe('Description.');
    expect(getAttr(figures[0], 'id')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Custom prefix and separator
// ---------------------------------------------------------------------------
describe('custom prefix and separator', () => {
  it('uses custom prefix', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { prefix: 'Figura' });
    expect(getCaptionText(findFigures(tree)[0])).toBe('Figura 1: Test.');
  });

  it('uses custom separator', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { separator: ' \u2014' });
    expect(getCaptionText(findFigures(tree)[0])).toBe('Figure 1 \u2014 Test.');
  });

  it('uses both custom prefix and separator', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', {
      prefix: 'Fig.',
      separator: ' \u2013',
    });
    expect(getCaptionText(findFigures(tree)[0])).toBe('Fig. 1 \u2013 Test.');
  });
});

// ---------------------------------------------------------------------------
// CSS class names
// ---------------------------------------------------------------------------
describe('custom CSS classes', () => {
  it('uses custom figure class', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { className: 'my-figure' });
    expect(getAttr(findFigures(tree)[0], 'className')).toBe('my-figure');
  });

  it('uses custom caption class', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', {
      captionClassName: 'my-caption',
    });
    const figcaption = findChild(findFigures(tree)[0], 'figcaption')!;
    expect(getAttr(figcaption, 'className')).toBe('my-caption');
  });
});

// ---------------------------------------------------------------------------
// Caption position
// ---------------------------------------------------------------------------
describe('captionPosition option', () => {
  it('puts caption below image by default', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)');
    const figure = findFigures(tree)[0];
    const children = figure.children.filter(
      (c: any) => c.type === 'mdxJsxFlowElement'
    ) as MdxJsxFlowElement[];

    expect(children[0].name).toBe('img');
    expect(children[1].name).toBe('figcaption');
  });

  it('puts caption above image when position is "top"', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { captionPosition: 'top' });
    const figure = findFigures(tree)[0];
    const children = figure.children.filter(
      (c: any) => c.type === 'mdxJsxFlowElement'
    ) as MdxJsxFlowElement[];

    expect(children[0].name).toBe('figcaption');
    expect(children[1].name).toBe('img');
  });
});

// ---------------------------------------------------------------------------
// ID generation
// ---------------------------------------------------------------------------
describe('generateId option', () => {
  it('generates IDs by default', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)');
    expect(getAttr(findFigures(tree)[0], 'id')).toBe('fig-1');
  });

  it('uses custom ID prefix', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { idPrefix: 'imagen' });
    expect(getAttr(findFigures(tree)[0], 'id')).toBe('imagen-1');
  });

  it('skips ID when generateId is false', async () => {
    const tree = await processToAst('![Test.](/img/test.jpg)', { generateId: false });
    expect(getAttr(findFigures(tree)[0], 'id')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Mixed content (text + images)
// ---------------------------------------------------------------------------
describe('mixed content', () => {
  it('preserves non-image content and transforms images', async () => {
    const input = [
      '# My Document',
      '',
      'Some text before.',
      '',
      '![First image.](/img/first.jpg)',
      '',
      'Text between.',
      '',
      '![Second image.](/img/second.jpg)',
    ].join('\n');

    const tree = await processToAst(input);
    const figures = findFigures(tree);

    expect(figures).toHaveLength(2);
    expect(getCaptionText(figures[0])).toBe('Figure 1: First image.');
    expect(getCaptionText(figures[1])).toBe('Figure 2: Second image.');

    // Heading still exists
    const heading = tree.children.find((c) => c.type === 'heading');
    expect(heading).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Options validation
// ---------------------------------------------------------------------------
describe('options validation', () => {
  it('throws on invalid numbering mode', async () => {
    await expect(processToAst('![T.](/t.jpg)', { numbering: 'invalid' })).rejects.toThrow(
      'Invalid numbering mode'
    );
  });

  it('throws on invalid captionSource', async () => {
    await expect(processToAst('![T.](/t.jpg)', { captionSource: 'invalid' })).rejects.toThrow(
      'Invalid captionSource'
    );
  });

  it('throws on invalid captionPosition', async () => {
    await expect(processToAst('![T.](/t.jpg)', { captionPosition: 'left' })).rejects.toThrow(
      'Invalid captionPosition'
    );
  });
});

// ---------------------------------------------------------------------------
// Special characters in content
// ---------------------------------------------------------------------------
describe('special characters', () => {
  it('handles ampersands in alt text', async () => {
    const tree = await processToAst('![Health & Safety alerts.](/img/test.jpg)');
    const figures = findFigures(tree);
    const img = findChild(figures[0], 'img')!;

    expect(getAttr(img, 'alt')).toBe('Health & Safety alerts.');
    expect(getCaptionText(figures[0])).toBe('Figure 1: Health & Safety alerts.');
  });

  it('handles ampersands in URLs', async () => {
    const tree = await processToAst('![Test.](/img/H&S_Settings.png)');
    const figures = findFigures(tree);
    const img = findChild(figures[0], 'img')!;

    expect(getAttr(img, 'src')).toBe('/img/H&S_Settings.png');
  });
});

// ---------------------------------------------------------------------------
// Tags: {#tag} in alt text
// ---------------------------------------------------------------------------
describe('tags in alt text', () => {
  it('extracts tag from alt text and uses it as figure ID', async () => {
    const tree = await processToAst('![Weather forecast #forecast](/img/forecast.jpg)');
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(getAttr(figures[0], 'id')).toBe('fig-forecast');
    expect(getCaptionText(figures[0])).toBe('Figure 1: Weather forecast');
  });

  it('strips tag from alt text in the caption', async () => {
    const tree = await processToAst('![My description #my-tag](/img/test.jpg)');
    const figures = findFigures(tree);
    const img = findChild(figures[0], 'img')!;

    // Caption should NOT contain #my-tag
    expect(getCaptionText(figures[0])).toBe('Figure 1: My description');
    // Alt attribute on img should also be clean
    expect(getAttr(img, 'alt')).toBe('My description');
  });

  it('supports tags with underscores and numbers', async () => {
    const tree = await processToAst('![Data #chart_2024](/img/chart.jpg)');
    const figures = findFigures(tree);

    expect(getAttr(figures[0], 'id')).toBe('fig-chart_2024');
  });

  it('assigns sequential numbers with mixed tagged and untagged images', async () => {
    const input = [
      '![First #alpha](/img/first.jpg)',
      '',
      '![Second image](/img/second.jpg)',
      '',
      '![Third #gamma](/img/third.jpg)',
    ].join('\n');

    const tree = await processToAst(input);
    const figures = findFigures(tree);

    expect(figures).toHaveLength(3);
    expect(getAttr(figures[0], 'id')).toBe('fig-alpha');
    expect(getCaptionText(figures[0])).toBe('Figure 1: First');
    expect(getAttr(figures[1], 'id')).toBe('fig-2');
    expect(getCaptionText(figures[1])).toBe('Figure 2: Second image');
    expect(getAttr(figures[2], 'id')).toBe('fig-gamma');
    expect(getCaptionText(figures[2])).toBe('Figure 3: Third');
  });

  it('uses custom idPrefix with tags', async () => {
    const tree = await processToAst('![Test #my-tag](/img/test.jpg)', { idPrefix: 'imagen' });
    expect(getAttr(findFigures(tree)[0], 'id')).toBe('imagen-my-tag');
  });
});

// ---------------------------------------------------------------------------
// Cross-references: fig:tag in text
// ---------------------------------------------------------------------------
describe('cross-references', () => {
  it('replaces fig:tag in text with a numbered link', async () => {
    const input = [
      '![Weather forecast #forecast](/img/forecast.jpg)',
      '',
      'As shown in fig:forecast, the weather data is clear.',
    ].join('\n');

    const tree = await processToAst(input);
    const links = findLinks(tree);

    expect(links).toHaveLength(1);
    expect(links[0].url).toBe('#fig-forecast');
    expect(links[0].children[0].value).toBe('Figure 1');
  });

  it('resolves multiple references in the same text node', async () => {
    const input = [
      '![First #alpha](/img/first.jpg)',
      '',
      '![Second #beta](/img/second.jpg)',
      '',
      'Compare fig:alpha with fig:beta to see the difference.',
    ].join('\n');

    const tree = await processToAst(input);
    const links = findLinks(tree);

    expect(links).toHaveLength(2);
    expect(links[0].url).toBe('#fig-alpha');
    expect(links[0].children[0].value).toBe('Figure 1');
    expect(links[1].url).toBe('#fig-beta');
    expect(links[1].children[0].value).toBe('Figure 2');
  });

  it('preserves surrounding text around resolved references', async () => {
    const input = [
      '![Data #data](/img/data.jpg)',
      '',
      'See fig:data for details.',
    ].join('\n');

    const tree = await processToAst(input);

    // Find the paragraph with the reference
    const paragraph = tree.children.find(
      (c) => c.type === 'paragraph' && (c as any).children.length > 1
    ) as any;

    expect(paragraph).toBeDefined();
    // Should be: text("See ") + link("#fig-data", "Figure 1") + text(" for details.")
    expect(paragraph.children[0].type).toBe('text');
    expect(paragraph.children[0].value).toBe('See ');
    expect(paragraph.children[1].type).toBe('link');
    expect(paragraph.children[1].url).toBe('#fig-data');
    expect(paragraph.children[2].type).toBe('text');
    expect(paragraph.children[2].value).toBe(' for details.');
  });

  it('leaves unresolved references as plain text', async () => {
    const input = [
      '![Image](/img/test.jpg)',
      '',
      'See fig:nonexistent for details.',
    ].join('\n');

    const tree = await processToAst(input);
    const links = findLinks(tree);

    // No links should be created for unresolved tags
    // (links array may contain other links, filter by our pattern)
    const figLinks = links.filter((l) => l.url?.startsWith('#fig-'));
    expect(figLinks).toHaveLength(0);
  });

  it('uses custom prefix in resolved link text', async () => {
    const input = [
      '![Data #chart](/img/chart.jpg)',
      '',
      'See fig:chart for the chart.',
    ].join('\n');

    const tree = await processToAst(input, { prefix: 'Figura' });
    const links = findLinks(tree);

    expect(links[0].children[0].value).toBe('Figura 1');
  });

  it('uses custom refPrefix', async () => {
    const input = [
      '![Data #chart](/img/chart.jpg)',
      '',
      'See imagen:chart for the chart.',
    ].join('\n');

    const tree = await processToAst(input, { refPrefix: 'imagen:' });
    const links = findLinks(tree);

    expect(links).toHaveLength(1);
    expect(links[0].url).toBe('#fig-chart');
  });

  it('works with images appearing after their references', async () => {
    // References before the image — should still work because
    // Pass 1 collects all images first, Pass 2 resolves references
    const input = [
      'See fig:later for details.',
      '',
      '![Later image #later](/img/later.jpg)',
    ].join('\n');

    const tree = await processToAst(input);
    const links = findLinks(tree);

    expect(links).toHaveLength(1);
    expect(links[0].url).toBe('#fig-later');
    expect(links[0].children[0].value).toBe('Figure 1');
  });
});

// ---------------------------------------------------------------------------
// Linked images (badges, buttons) should be skipped
// ---------------------------------------------------------------------------
describe('linked images', () => {
  it('skips images inside links (badge/button images)', async () => {
    const input = '[![Run in Postman](https://run.pstmn.io/button.svg)](https://example.com)';
    const tree = await processToAst(input);
    const figures = findFigures(tree);

    expect(figures).toHaveLength(0);
  });

  it('transforms standalone images but skips linked ones', async () => {
    const input = [
      '![Real content image.](/img/content.jpg)',
      '',
      '[![Badge](https://badge.svg)](https://example.com)',
    ].join('\n');

    const tree = await processToAst(input);
    const figures = findFigures(tree);

    expect(figures).toHaveLength(1);
    expect(getCaptionText(figures[0])).toBe('Figure 1: Real content image.');
  });
});
