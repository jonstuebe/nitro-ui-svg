// Declarative shapes. Shapes own no native view: `<Svg>` walks its React
// children, writes them out as one SVG document and hands that markup to a
// single native view. A progress ring is one view however many shapes it has.
import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { processColor, type ColorValue } from 'nitro-ui-renderer'

// Types

/** A fill or stroke: any NitroUI color, or `'none'`. */
export type Paint = ColorValue | 'none'

/** Presentation attributes every shape takes; a `<G>` passes them on to its children. */
export interface PresentationProps {
  /** Defaults to black. */
  fill?: Paint
  fillOpacity?: number
  fillRule?: 'nonzero' | 'evenodd'
  /** Defaults to none. */
  stroke?: Paint
  strokeWidth?: number
  strokeOpacity?: number
  strokeLinecap?: 'butt' | 'round' | 'square'
  strokeLinejoin?: 'miter' | 'round' | 'bevel'
  /** Dash and gap lengths, in viewBox units: `[4, 2]` or `'4 2'`. */
  strokeDasharray?: readonly number[] | string
  strokeDashoffset?: number
  opacity?: number
  /** An SVG transform list, such as `'rotate(-90 50 50)'` or `'translate(10 0) scale(2)'`. */
  transform?: string
}

export interface GProps extends PresentationProps {
  children?: ReactNode
}

export interface PathProps extends PresentationProps {
  /** Path data, such as `'M10 10 L90 90'`. */
  d: string
}

export interface RectProps extends PresentationProps {
  x?: number
  y?: number
  width: number
  height: number
  rx?: number
  ry?: number
}

export interface CircleProps extends PresentationProps {
  cx?: number
  cy?: number
  r: number
}

export interface EllipseProps extends PresentationProps {
  cx?: number
  cy?: number
  rx: number
  ry: number
}

export interface LineProps extends PresentationProps {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Points as `[[x, y], ...]` pairs, or an SVG points string such as `'0,0 10,10'`. */
export type Points = ReadonlyArray<readonly [x: number, y: number]> | string

export interface PolylineProps extends PresentationProps {
  points: Points
}

export interface PolygonProps extends PresentationProps {
  points: Points
}

export interface TextProps extends PresentationProps {
  x?: number
  y?: number
  fontSize?: number
  fontFamily?: string
  fontWeight?: 'normal' | 'bold' | number
  /** Where `x` falls on the text. Defaults to `start`. */
  textAnchor?: 'start' | 'middle' | 'end'
  /** The text: strings and numbers. */
  children?: ReactNode
}

/** The shapes' coordinate system: `[minX, minY, width, height]`, or an SVG viewBox string `'0 0 100 100'`. */
export type ViewBox = readonly [minX: number, minY: number, width: number, height: number] | string

// Components. Each renders nothing on its own: only `<Svg>` reads them.

/** A group: its presentation attributes and transform apply to every child. */
export function G(_props: GProps): null {
  return null
}
export function Path(_props: PathProps): null {
  return null
}
export function Rect(_props: RectProps): null {
  return null
}
export function Circle(_props: CircleProps): null {
  return null
}
export function Ellipse(_props: EllipseProps): null {
  return null
}
export function Line(_props: LineProps): null {
  return null
}
export function Polyline(_props: PolylineProps): null {
  return null
}
export function Polygon(_props: PolygonProps): null {
  return null
}
/** Text at `x`, `y` (its baseline). The fonts are the platform's. */
export function Text(_props: TextProps): null {
  return null
}

const tagNames = new Map<unknown, string>([
  [G, 'g'],
  [Path, 'path'],
  [Rect, 'rect'],
  [Circle, 'circle'],
  [Ellipse, 'ellipse'],
  [Line, 'line'],
  [Polyline, 'polyline'],
  [Polygon, 'polygon'],
  [Text, 'text'],
])

// Serializing

const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Enough precision for any screen, without float noise such as 0.30000000000000004.
const number = (value: number): string => String(Math.round(value * 10000) / 10000)

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/**
 * A paint as SVG 1.1 writes it: `#rrggbb` and a separate opacity, which
 * every renderer reads, where `rgba()` isn't SVG 1.1.
 */
const paint = (value: Paint): { color: string; alpha: number } => {
  if (value === 'none') return { color: 'none', alpha: 1 }
  const rgba = processColor(value) >>> 0
  const hex = (rgba >>> 8).toString(16).padStart(6, '0')
  return { color: `#${hex}`, alpha: (rgba & 0xff) / 255 }
}

const attributes = (props: Readonly<Record<string, unknown>>): string => {
  let out = ''
  const alphas: Record<string, number> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || key === 'children' || key === 'fillOpacity' || key === 'strokeOpacity') {
      continue
    }
    if (key === 'fill' || key === 'stroke') {
      const { color, alpha } = paint(value as Paint)
      out += ` ${key}="${color}"`
      if (alpha < 1) alphas[key] = alpha
      continue
    }
    let text: string
    if (key === 'points' && Array.isArray(value)) {
      text = (value as ReadonlyArray<readonly [number, number]>).map(([x, y]) => `${number(x)},${number(y)}`).join(' ')
    } else if (Array.isArray(value)) {
      text = value.map((item) => (typeof item === 'number' ? number(item) : String(item))).join(' ')
    } else {
      text = typeof value === 'number' ? number(value) : String(value)
    }
    out += ` ${kebab(key)}="${escape(text)}"`
  }
  // A paint's own alpha multiplies with any opacity the shape asked for.
  for (const key of ['fill', 'stroke'] as const) {
    const alpha = alphas[key]
    const own = props[`${key}Opacity`] as number | undefined
    if (alpha === undefined && own === undefined) continue
    out += ` ${key}-opacity="${number((alpha ?? 1) * (own ?? 1))}"`
  }
  return out
}

let warned = false

const serializeChildren = (node: ReactNode, inText: boolean): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'bigint') {
    return inText ? escape(String(node)) : ''
  }
  if (Array.isArray(node)) return node.map((child) => serializeChildren(child, inText)).join('')
  if (!isValidElement(node)) return ''
  const element = node as ReactElement<Record<string, unknown>>
  if (element.type === Fragment) return serializeChildren(element.props.children as ReactNode, inText)
  const name = tagNames.get(element.type)
  if (name === undefined) {
    if (!warned) {
      warned = true
      console.warn(
        "nitro-ui-svg: <Svg> only reads shape elements (G, Path, Rect, Circle, Ellipse, Line, Polyline, Polygon, Text), fragments and arrays. Other elements are skipped; call your own components as functions instead.",
      )
    }
    return ''
  }
  const children = serializeChildren(element.props.children as ReactNode, name === 'text')
  return `<${name}${attributes(element.props)}>${children}</${name}>`
}

const parseViewBox = (viewBox: ViewBox): readonly [number, number, number, number] => {
  if (typeof viewBox !== 'string') return viewBox
  const parts = viewBox.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new Error(`nitro-ui-svg: invalid viewBox "${viewBox}"; expected four numbers.`)
  }
  return parts as unknown as readonly [number, number, number, number]
}

/**
 * Shape elements as an SVG document: what `<Svg>` draws. Colors are
 * resolved now, so pass the ones for the current color scheme.
 *
 * @example renderToSvgXml(<Circle cx={50} cy={50} r={40} fill="red" />, [0, 0, 100, 100])
 */
export function renderToSvgXml(shapes: ReactNode, viewBox: ViewBox = [0, 0, 100, 100]): string {
  const [x, y, width, height] = parseViewBox(viewBox)
  // width and height too, so both renderers know its size without guessing.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${number(x)} ${number(y)} ${number(width)} ${number(height)}"` +
    ` width="${number(width)}" height="${number(height)}">${serializeChildren(shapes, false)}</svg>`
  )
}
