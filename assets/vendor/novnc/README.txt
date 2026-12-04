noVNC 1.6.0 (MPL-2.0), with pako (MIT).
Upstream: https://github.com/novnc/noVNC/tree/v1.6.0

The minified ESM client is built from the accompanying source/ directory.
The complete corresponding JavaScript source is published beside this file.
SOURCE.json records original upstream hashes and identifies the modified file.

EXOLIFE modification: core/util/browser.js does not run the optional H.264
hardware decoder probe during module initialization. The TigerVNC observer
uses the other negotiated display encodings. This prevents an unavailable or
nonresponsive hardware codec from blocking the complete observation client.

Build tool: esbuild 0.28.2, bundle/minify, format=esm, target=es2020.
Engine, body learning code, checkpoints and credentials are not part of this client.
