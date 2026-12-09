# Offline pairing QR dependencies

These pinned libraries are loaded from the packaged application only when needed. No CDN, QR image service, telemetry, or remote signaling is used.

| File | Version | Upstream | License |
| --- | --- | --- | --- |
| `qrcode-2.0.4.mjs` | 2.0.4 | [qrcode](https://github.com/kazuhikoarase/qrcode-generator) | MIT |
| `jsqr-1.4.0.mjs` | 1.4.0 | [jsqr](https://github.com/cozmo/jsQR) | Apache-2.0 |
| `fflate-0.8.2.mjs` | 0.8.2 | [fflate](https://github.com/101arrowz/fflate) | MIT |

The qrcode and fflate modules are unchanged copies of the named npm package distribution files. The jsQR UMD body is unchanged; a local CommonJS-shaped scope and an ES-module default export were added, so loading it does not install a global. Full licenses are retained alongside these files.

Sources were retrieved from pinned package tarballs at `https://registry.npmjs.org/` on 2026-12-09. The qrcode package omits its full license file; `qrcode-LICENSE.txt` is the upstream MIT license from the project repository.

## SHA-256 provenance

- `qrcode 2.0.4` / `package/dist/qrcode.mjs`: `ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0`
  - Vendored `qrcode-2.0.4.mjs`: `ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0`
- `jsqr 1.4.0` / `package/dist/jsQR.js`: `bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859`
  - Vendored `jsqr-1.4.0.mjs`: `cd3da14e85393090ec6751ff337b3e5af26c388a947139c858f8a6d8cacf97f5`
- `fflate 0.8.2` / `package/esm/browser.js`: `8cc1f687e0159e977addb6b85e274dbd11e622cf151f4fcb7b85d49622ea43e7`
  - Vendored `fflate-0.8.2.mjs`: `8cc1f687e0159e977addb6b85e274dbd11e622cf151f4fcb7b85d49622ea43e7`
