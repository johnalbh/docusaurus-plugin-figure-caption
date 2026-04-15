# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2025-06-19

### Added

- Auto-wrap standalone images in `<figure>` with numbered `<figcaption>`
- Configurable numbering modes: `per-page`, `per-section`, `continuous`, or disabled
- Caption source options: `alt`, `title`, or `both`
- Caption position: `top` or `bottom`
- Automatic `id` generation on `<figure>` elements
- Custom CSS class names for figure and caption
- Image exclusion via regex patterns
- **Tag system**: assign labels with `#tag-name` in image alt text
- **Cross-reference system**: write `fig:tag-name` in text to auto-resolve to numbered links
- Dual-strategy cross-reference resolution (MDX `textDirective` + regex fallback)
- Docusaurus 3 support: handles JSX `<img>` elements created by Docusaurus image transforms
- Smart skip logic: images inside tables and links are not transformed
- Default CSS stylesheet with dark mode support
- Full TypeScript declarations (ESM + CJS)
- 42 unit tests covering all features
