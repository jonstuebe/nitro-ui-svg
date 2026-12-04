# nitro-ui-svg

SVG for NitroUI apps on iOS and Android: draw SVG markup or a URI as sharp vectors, or compose shapes declaratively.

Modelled on [`react-native-svg`](https://github.com/software-mansion/react-native-svg) (`SvgXml`, `SvgUri`, `Svg` with `Path`, `Rect`, `Circle`...) and on [`expo-image`](https://docs.expo.dev/versions/latest/sdk/image/)'s `contentFit` and `tintColor`, with a plain React API.

## Platforms

| Platform | Minimum | Built on |
| --- | --- | --- |
| iOS | 16.0 | [SwiftDraw](https://github.com/swhitty/SwiftDraw) 0.30 (zlib licence), drawn with Core Graphics |
| Android | 8.0 (API 26) | [AndroidSVG](https://bigbadaboom.github.io/androidsvg/) 1.4 (Apache 2.0), drawn on a `Canvas` |

Requires NitroUI 0.3 (`nitro-ui-renderer` >= 0.3.0), `nitro-core` 1.0 alpha and React 19.

Both renderers redraw from the vectors at the view's size and the screen's scale, so a drawing stays sharp at any size; nothing is cached as a bitmap.

## Install

```sh
bun add nitro-ui-svg
# or
npm install nitro-ui-svg
```

Then link the native module and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

`nitro-ui prepare` links every dependency whose `nitro.json` is a bare Nitro module, so nothing else needs registering. SwiftDraw comes in through Swift Package Manager and AndroidSVG through Gradle (Maven Central); both are fetched by the first native build.

## Native setup

No Info.plist keys, entitlements, delegates or activity initializers are needed.

### Android: `android/app/src/main/AndroidManifest.xml`

Only for `<SvgUri>` with `https://` or `http://` URIs. The NitroUI starter already declares it:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET" />
  ...
</manifest>
```

Plain `http://` URIs also need cleartext traffic allowed (`android:usesCleartextTraffic="true"` on `<application>`, or a network security config) on Android, and an App Transport Security exception (`NSAppTransportSecurity`) in `ios/<App>/Info.plist` on iOS. Prefer `https://`.

## Usage

```tsx
import { Circle, G, Rect, Svg, SvgError, SvgUri, SvgXml, Text as SvgText } from 'nitro-ui-svg'

const star = '<svg viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>'

export function Example({ progress }: { progress: number }) {
  const circumference = 2 * Math.PI * 40
  return (
    <>
      {/* Markup, recolored as a single-color icon. */}
      <SvgXml xml={star} tintColor="#ff3b30" layout={{ width: 24, height: 24 }} />

      {/* A remote or file:// document, read off the main thread. */}
      <SvgUri
        uri="https://www.w3.org/Icons/SVG/svg-logo-v.svg"
        contentFit="contain"
        layout={{ width: '100%', height: 200 }}
        onLoad={({ width, height }) => console.log('drawing size', width, height)}
        onError={(error: SvgError) => console.warn(error.code, error.status, error.message)}
      />

      {/* Shapes from state: one native view however many shapes. */}
      <Svg viewBox={[0, 0, 100, 100]} layout={{ width: 120, height: 120 }}>
        <Circle cx={50} cy={50} r={40} fill="none" stroke="#e5e5ea" strokeWidth={10} />
        <Circle
          cx={50}
          cy={50}
          r={40}
          fill="none"
          stroke="#0a84ff"
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={[circumference * progress, circumference]}
          transform="rotate(-90 50 50)"
        />
        <SvgText x={50} y={57} fontSize={20} fontWeight="bold" textAnchor="middle">
          {`${Math.round(progress * 100)}%`}
        </SvgText>
      </Svg>
    </>
  )
}
```

Every view has no intrinsic size: give it one through `layout` (a `width` and `height`, `flex`, or `aspectRatio` with a `width`).

## API

### Common props

`<SvgXml>`, `<SvgUri>` and `<Svg>` take NitroUI's shared view props (`layout`, `style`, `gestureRecognizers`, ...; not `children`, except `<Svg>`'s shapes) and:

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `contentFit` | `'contain' \| 'cover' \| 'fill'` | `'contain'` | How the drawing fills the view, as expo-image: `contain` shows all of it centred keeping its aspect ratio, `cover` fills the view keeping its aspect ratio and crops, `fill` stretches. |
| `tintColor` | `ColorValue` | none | Paints every non-transparent pixel in this color, keeping its alpha, for single-color icons. Omit for the SVG's own colors. |
| `onLoad` | `(size: SvgSize) => void` | | The source parsed and is drawing. `size` is the drawing's own size, from its `width`/`height` or else its `viewBox`. |
| `onError` | `(error: SvgError) => void` | | The source didn't parse or couldn't be read. The view draws nothing until the source changes. |

`ColorValue` is NitroUI's: a `0xRRGGBBAA` number or a CSS color string (`'red'`, `'#ff0000'`, `'rgba(255, 0, 0, 0.5)'`, `'hsl(0, 100%, 50%)'`). For dark mode, pick the color with `useColorScheme()`.

Events fire after the prop update that caused them, once per source. A source change that happens before a slow load finishes drops the old load.

### `<SvgXml xml={string | null | undefined} />`

Draws SVG markup, parsed on the main thread as it's set (fine for icons and small charts). `null` or `undefined` draws nothing.

### `<SvgUri uri={string | null | undefined} />`

Reads an SVG document from an `https://`, `http://` or `file://` URI off the main thread, then draws it. A new URI clears the old drawing straight away. Android uses a 15 s connect and 30 s read timeout. There is no cache: each mount downloads again.

### `<Svg viewBox={ViewBox}>{shapes}</Svg>`

Draws shape children in a coordinate system. `viewBox` is `[minX, minY, width, height]` or a string `'0 0 100 100'`; it defaults to `[0, 0, 100, 100]`.

Each render writes the shapes out as one SVG document for one native view, and the native side reparses only when the markup changed. Only shape elements, fragments and arrays count as children: a custom component inside `<Svg>` is skipped with a warning, so call your own components as functions (`{renderAxis(scale)}`) instead of rendering them as elements.

### Shapes

All shapes take these presentation props; a `<G>` passes them on to its children.

| Prop | Type | |
| --- | --- | --- |
| `fill` | `ColorValue \| 'none'` | Defaults to black. |
| `fillOpacity` | `number` | Multiplies with the color's own alpha. |
| `fillRule` | `'nonzero' \| 'evenodd'` | |
| `stroke` | `ColorValue \| 'none'` | Defaults to none. |
| `strokeWidth`, `strokeOpacity`, `strokeDashoffset`, `opacity` | `number` | |
| `strokeLinecap` | `'butt' \| 'round' \| 'square'` | |
| `strokeLinejoin` | `'miter' \| 'round' \| 'bevel'` | |
| `strokeDasharray` | `number[] \| string` | Dash and gap lengths in viewBox units. |
| `transform` | `string` | An SVG transform list, such as `'rotate(-90 50 50)'`. |

| Component | Own props |
| --- | --- |
| `<G>` | `children`: shapes |
| `<Path>` | `d` |
| `<Rect>` | `x`, `y`, `width`, `height`, `rx`, `ry` |
| `<Circle>` | `cx`, `cy`, `r` |
| `<Ellipse>` | `cx`, `cy`, `rx`, `ry` |
| `<Line>` | `x1`, `y1`, `x2`, `y2` |
| `<Polyline>`, `<Polygon>` | `points`: `[[x, y], ...]` or `'x,y x,y ...'` |
| `<Text>` | `x`, `y` (the baseline), `fontSize`, `fontFamily`, `fontWeight` (`'normal' \| 'bold' \| number`), `textAnchor` (`'start' \| 'middle' \| 'end'`); `children`: strings and numbers |

`Text` and `Line` share names with NitroUI and the demo's own components; import them as `Text as SvgText` when both are in scope. Shapes render nothing outside `<Svg>`.

### `renderToSvgXml(shapes: ReactNode, viewBox?: ViewBox): string`

The markup `<Svg>` would draw for these shapes, for `<SvgXml>`, caching or sharing. Colors are resolved when it's called.

### Errors

`onError` gets an `SvgError` (an `Error` subclass; never thrown):

| Field | |
| --- | --- |
| `code: SvgErrorCode` | `'INVALID_SVG'`: the markup isn't SVG the platform's renderer can parse. `'LOAD_FAILED'`: the URI couldn't be read (no network, an HTTP error, a missing file or an unsupported scheme). |
| `status?: number` | The HTTP status, when the server answered with an error. |
| `uri?: string` | The URI, for `<SvgUri>`. |
| `message: string` | The platform's reason. |

### Exported types

`SvgXmlProps`, `SvgUriProps`, `SvgProps`, `SvgViewProps`, `SvgContentFit`, `SvgSize`, `SvgError`, `SvgErrorCode`, `ViewBox`, `Paint`, `Points`, `PresentationProps`, `GProps`, `PathProps`, `RectProps`, `CircleProps`, `EllipseProps`, `LineProps`, `PolylineProps`, `PolygonProps`, `TextProps`.

## Platform differences and limitations

- The renderers are SwiftDraw and AndroidSVG, so SVG support follows theirs (see their docs): shapes, paths, groups, transforms, `<use>`, gradients and text draw on both; animation (SMIL) and scripts never run, and support for filters and CSS differs between the two. Test unusual documents on both platforms. SwiftDraw doesn't say why markup failed, so `INVALID_SVG` on iOS has a generic message.
- Text in `<Text>` uses the platform's fonts, so it can measure and look slightly different on each platform.
- `<SvgXml>` and `<Svg>` parse on the main thread. Keep very large documents behind `<SvgUri>` with a `file://` URI.
- No touch events on individual shapes: the whole drawing is one view. Put gesture recognizers on the view.
- No caching of remote documents.
- `ftp://`, `data:` and other schemes fail with `LOAD_FAILED`.
- The drawing is clipped to the view's bounds (`cover` crops); the view's `style` background and corners stay the view's own.

## Expo equivalent

Expo apps use [`react-native-svg`](https://docs.expo.dev/versions/latest/sdk/svg/). `SvgXml`, `SvgUri`, `Svg` and the shape names match; the differences are `contentFit` and `tintColor` (from expo-image), `onError` with a typed `SvgError`, and shapes that are serialized to one native view instead of one native view per shape (so custom components can't be nested inside `<Svg>`).

## License

MIT © 2026 Jon Stuebe. SwiftDraw is zlib-licensed and AndroidSVG Apache 2.0.
