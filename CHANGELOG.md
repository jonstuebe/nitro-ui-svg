# Changelog

## 0.1.0 — initial release

- `<SvgXml xml>`: draws SVG markup as vectors at the view's size.
- `<SvgUri uri>`: reads an `https://`, `http://` or `file://` SVG off the main thread and draws it.
- `<Svg viewBox>` with `G`, `Path`, `Rect`, `Circle`, `Ellipse`, `Line`, `Polyline`, `Polygon` and `Text`: declarative shapes serialized to one native view; `renderToSvgXml` gives the same markup.
- `contentFit` (`contain`, `cover`, `fill`) and `tintColor` on every view, `onLoad` with the drawing's size, and `onError` with a typed `SvgError` (`INVALID_SVG`, `LOAD_FAILED`, HTTP `status`).
- iOS 16+ (SwiftDraw 0.30) and Android 8.0 / API 26+ (AndroidSVG 1.4).
