# nitro-ui-svg

`package/` is the published npm package; `example/` is a NitroUI app that uses it.

## Layout

- `package/src/SvgView.nitro.ts`: the Nitro spec (`SvgView`, a native view with `xml`, `uri`, `tintColor`, `contentFit`, `onLoad`, `onError`). `package/src/types/SvgTypes.ts`: the spec's types.
- `package/src/index.ts`: the public API (`SvgXml`, `SvgUri`, `Svg`, `SvgError`). `package/src/shapes.ts`: the shape components and `renderToSvgXml`, which writes `<Svg>`'s children out as SVG markup for the one native view.
- `package/ios/`: Swift (`HybridSvgView`, `SvgCanvasView`, `SvgSource`), drawing with SwiftDraw (pinned in `Package.swift`). `package/android/src/main/java/com/margelo/nitro/nitroui/svg/`: Kotlin (`HybridSvgView`, `SvgCanvas`, `SvgSource`), drawing with AndroidSVG (`package/android/build.gradle`, applied by NitroUI to its runtime library).
- `package/nitrogen/generated/`: generated bindings. Committed and shipped; never edit by hand.
- `package/nitro.json`: cxxNamespace `nitroui::svg`, Swift module `NitroSvg`, Kotlin package `com.margelo.nitro.nitroui.svg`.

## Regenerate nitrogen

After changing the spec or `nitro.json`:

```sh
cd package
bun install
bun run specs        # nitrogen . --out nitrogen/generated
bun run typecheck
```

Commit the regenerated `nitrogen/generated/`.

## Example app

The example depends on `"nitro-ui-svg": "file:../package"`. Bun copies a `file:` dependency, so reinstall after changing the package:

```sh
cd example
rm -rf node_modules/nitro-ui-svg && bun install   # runs nitro-ui prepare
bun run typecheck
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

Native builds are large (about 13 GB). Remove `example/.nitro/build`, `example/.nitro/android`, `example/android/app/build`, `example/android/.gradle`, `example/ios/build` and the `SvgExample-*` DerivedData folder when done.

## Checks before a release

- `bun run typecheck` in `package/` and `example/`.
- Both native builds pass.
- `npm pack --dry-run` in `package/` lists the spec, `src/`, `ios/`, `android/`, `nitrogen/generated/`, `nitro.json`, `Package.swift`, `README.md` and `LICENSE`, and nothing else.
- `package/README.md` is a copy of the root `README.md`.
