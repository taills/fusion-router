# Fusion Router CDN

This directory contains static assets for the embeddable Fusion Router provider import button:

- `public/ccr-provider-buttons.js`
- `public/ccr-icon.png`

The documentation and embed examples reference these files from this repository via jsDelivr:

```text
https://cdn.jsdelivr.net/gh/taills/fusion-router@main/cdn/public/ccr-provider-buttons.js
https://cdn.jsdelivr.net/gh/taills/fusion-router@main/cdn/public/ccr-icon.png
```

You can also self-host the `public/` directory on any static host or CDN and point your embed snippets at that URL.

## Model catalog

The offline model catalog baseline is stored at `packages/core/models.json` in this repository. The default runtime download URL is:

```text
https://raw.githubusercontent.com/taills/fusion-router/main/packages/core/models.json
```

Set `CCR_MODEL_CATALOG_URL` to override the catalog URL, or use `CCR_MODEL_CATALOG_PATH` / `CCR_MODELS_JSON_PATH` to point at a local catalog file and disable downloads. A failed download keeps the last local cache at `<runtime data directory>/cache/models.json`; without a cache the bundled catalog is used.

To regenerate the local catalog from the repository root:

```sh
npm run models:build
```

To update an optional remote copy, set `CCR_MODEL_CATALOG_URL` to its complete `models.json` URL and publish the generated `packages/core/models.json` there.
