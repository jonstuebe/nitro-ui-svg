import { createElement, useMemo, type ReactNode } from 'react'
import { processColor, registerView, viewPropsSetters, type ColorValue, type SharedViewProps } from 'nitro-ui-renderer'
import { SvgView as NativeSvgView } from './SvgView.nitro'
import type { SvgContentFit, SvgError as NativeSvgError, SvgSize } from './types/SvgTypes'
import { renderToSvgXml, type ViewBox } from './shapes'

export * from './shapes'
export type { SvgContentFit, SvgSize }

// Errors

/**
 * - `INVALID_SVG`: the markup isn't SVG the platform's renderer can parse.
 * - `LOAD_FAILED`: the URI couldn't be read: no network, an HTTP error (see
 *   `status`), a missing file or an unsupported scheme.
 */
export type SvgErrorCode = 'INVALID_SVG' | 'LOAD_FAILED'

/** Why a drawing didn't draw. Passed to `onError`; never thrown. */
export class SvgError extends Error {
  readonly code: SvgErrorCode
  /** The HTTP status, when the server answered with an error. */
  readonly status: number | undefined
  /** The URI that failed, for `<SvgUri>`. */
  readonly uri: string | undefined

  constructor(code: SvgErrorCode, message: string, options: { status?: number; uri?: string } = {}) {
    super(message)
    this.name = 'SvgError'
    this.code = code
    this.status = options.status
    this.uri = options.uri
  }
}

const toError = ({ kind, message, status }: NativeSvgError, uri: string | undefined): SvgError =>
  kind === 'loadFailed'
    ? new SvgError('LOAD_FAILED', message, { status, uri })
    : new SvgError('INVALID_SVG', message, { uri })

// Props

/** Props every SVG view takes: NitroUI's `layout` and `style`, fit, tint and events. */
export interface SvgViewProps extends Omit<SharedViewProps, 'children'> {
  /**
   * How the drawing fills the view, as expo-image's `contentFit`:
   * - `contain` (default): the whole drawing, keeping its aspect ratio, centred.
   * - `cover`: fills the view keeping its aspect ratio, cropping the edges.
   * - `fill`: fills the view, stretching the drawing.
   */
  contentFit?: SvgContentFit
  /**
   * Paints every non-transparent pixel in this color, keeping its alpha, for
   * single-color icons. Omit to draw the SVG's own colors.
   */
  tintColor?: ColorValue
  /** The source parsed and is drawing. Gets the drawing's own size, from its `width`/`height` or else its `viewBox`. */
  onLoad?: (size: SvgSize) => void
  /** The source didn't parse or couldn't be read. The view draws nothing until the source changes. */
  onError?: (error: SvgError) => void
}

export interface SvgXmlProps extends SvgViewProps {
  /** SVG markup, parsed on the main thread as it's set. `null` or `undefined` draws nothing. */
  xml: string | null | undefined
}

export interface SvgUriProps extends SvgViewProps {
  /** An `https://`, `http://` or `file://` URI of an SVG document, read off the main thread. */
  uri: string | null | undefined
}

export interface SvgProps extends SvgViewProps {
  /** The shapes' coordinate system. Defaults to `[0, 0, 100, 100]`. */
  viewBox?: ViewBox
  /** Shape elements: `G`, `Path`, `Rect`, `Circle`, `Ellipse`, `Line`, `Polyline`, `Polygon`, `Text`, fragments and arrays. */
  children?: ReactNode
}

// Native view

interface NativeProps extends Omit<SvgViewProps, 'onError'> {
  xml?: string
  uri?: string
  onError?: (error: NativeSvgError) => void
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    NitroUISvgView: { view: NativeSvgView; props: NativeProps }
  }
}

const NativeSvgViewHost = registerView('NitroUISvgView', () => new NativeSvgView(), {
  ...viewPropsSetters,
  xml: (view, xml) => {
    if (view.xml !== xml) view.xml = xml
  },
  uri: (view, uri) => {
    if (view.uri !== uri) view.uri = uri
  },
  contentFit: (view, fit) => {
    view.contentFit = fit ?? 'contain'
  },
  tintColor: (view, tint) => {
    view.tintColor = tint === undefined || tint === null ? undefined : processColor(tint)
  },
  onLoad: (view, onLoad) => {
    view.onLoad = onLoad === undefined ? undefined : ({ width, height }) => onLoad({ width, height })
  },
  onError: (view, onError) => {
    view.onError = onError === undefined ? undefined : (error) => onError(error)
  },
})

const useNativeOnError = (onError: SvgViewProps['onError'], uri: string | undefined) =>
  useMemo(
    () => (onError === undefined ? undefined : (error: NativeSvgError) => onError(toError(error, uri))),
    [onError, uri],
  )

// Components

/**
 * Draws SVG markup as vectors, redrawn at the view's size and the screen's
 * scale: SwiftDraw on iOS, AndroidSVG on Android. As react-native-svg's
 * `SvgXml`. It has no intrinsic size: give it one through `layout`.
 */
export function SvgXml({ xml, onError, ...props }: SvgXmlProps) {
  return createElement(NativeSvgViewHost, {
    ...props,
    xml: xml ?? undefined,
    onError: useNativeOnError(onError, undefined),
  })
}

/**
 * Reads an SVG document from an `https://` or `file://` URI off the main
 * thread and draws it as vectors. As react-native-svg's `SvgUri`. It has no
 * intrinsic size: give it one through `layout`. A new URI clears the old
 * drawing straight away; a slow load of an old URI is dropped.
 */
export function SvgUri({ uri, onError, ...props }: SvgUriProps) {
  const source = uri ?? undefined
  return createElement(NativeSvgViewHost, {
    ...props,
    uri: source,
    onError: useNativeOnError(onError, source),
  })
}

/**
 * Draws shape children (`Path`, `Rect`, `Circle`, ...) in a `viewBox`, as
 * react-native-svg's `Svg`. The shapes are written out as one SVG document
 * for one native view each render, so only shape elements, fragments and
 * arrays count as children: call your own components as functions.
 */
export function Svg({ viewBox, children, onError, ...props }: SvgProps) {
  return createElement(NativeSvgViewHost, {
    ...props,
    xml: renderToSvgXml(children, viewBox),
    onError: useNativeOnError(onError, undefined),
  })
}
