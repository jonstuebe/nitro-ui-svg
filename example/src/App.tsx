// One screen that uses all of nitro-ui-svg and shows the results: inline
// markup with a tint, a remote drawing, a drawing resized and refitted to
// show it stays sharp, each typed error, and a progress ring and a bar chart
// drawn from shapes in React state.
import { useMemo, useRef, useState } from 'react'
import {
  Circle,
  Ellipse,
  G,
  Line as SvgLine,
  Path,
  Polygon,
  Polyline,
  Rect,
  renderToSvgXml,
  Svg,
  type SvgContentFit,
  SvgError,
  type SvgSize,
  SvgUri,
  SvgXml,
  Text as SvgText,
} from 'nitro-ui-svg'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'

// A single-color star, drawn in black: the tint recolors it.
const starXml =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>'

// Two colors and a curve, wider than tall, so the fit modes differ.
const badgeXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
  <rect x="2" y="2" width="196" height="96" rx="20" fill="#5856d6"/>
  <circle cx="50" cy="50" r="30" fill="#ffcc00"/>
  <path d="M95 70 Q130 10 180 60" stroke="#ffffff" stroke-width="8" fill="none" stroke-linecap="round"/>
</svg>`

// The W3C's SVG logo: a viewBox, percent sizes and <use> references.
const remoteUri = 'https://www.w3.org/Icons/SVG/svg-logo-v.svg'

type BrokenId = 'badXml' | 'notFound' | 'badHost' | 'missingFile' | 'badScheme'
const brokenIds: ReadonlyArray<BrokenId> = ['badXml', 'notFound', 'badHost', 'missingFile', 'badScheme']
const brokenTitles: Record<BrokenId, string> = {
  badXml: 'Bad XML',
  notFound: 'HTTP 404',
  badHost: 'No host',
  missingFile: 'No file',
  badScheme: 'ftp://',
}
const brokenSources: Record<BrokenId, { xml: string } | { uri: string }> = {
  // Not closed: no renderer parses it.
  badXml: { xml: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0 L10 10"' },
  notFound: { uri: 'https://www.w3.org/Icons/SVG/does-not-exist.svg' },
  badHost: { uri: 'https://nitro-ui-svg-no-such-host.invalid/icon.svg' },
  missingFile: { uri: 'file:///nitro-ui-svg-example/missing.svg' },
  badScheme: { uri: 'ftp://example.com/icon.svg' },
}

const sizes = [24, 48, 96, 192, 300] as const
const fits: ReadonlyArray<SvgContentFit> = ['contain', 'cover', 'fill']
const datasets = [
  [3, 7, 4, 9, 5],
  [8, 2, 6, 3, 10],
  [5, 5, 9, 1, 7],
] as const

// Keep the last console.warn so the screen shows <Svg>'s skipped-element warning.
let lastWarning = ''
const originalWarn = console.warn
console.warn = (...args: unknown[]) => {
  lastWarning = args.map(String).join(' ')
  originalWarn(...args)
}

// A custom component: <Svg> skips it (and warns) instead of drawing its circle.
function CustomDot(_props: { fill: string }) {
  return null
}

const describeError = (error: SvgError): string =>
  `${error.code}${error.status === undefined ? '' : ` (${error.status})`}: ${error.message}`

// UI pieces

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = disabled ? () => {} : onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)', opacity: disabled ? 0.5 : 1 }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={15} color="#0a84ff">
        {label}
      </Text>
    </View>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <View layout={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{children}</View>
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 16 }}>
      {title.toUpperCase()}
    </Text>
  )
}

function Line({ text }: { text: string }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={15} color={colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

// The screen

export function App() {
  const insets = useSafeAreaInsets()
  const dark = useColorScheme() === 'dark'
  const label = dark ? 'white' : 'black'
  const accent = dark ? '#ff9f0a' : '#ff3b30'
  const secondaryBackground = dark ? '#1c1c1e' : '#ffffff'

  const [tinted, setTinted] = useState(true)
  const [showStar, setShowStar] = useState(true)
  const [showCustom, setShowCustom] = useState(false)
  const [warning, setWarning] = useState('')
  const [size, setSize] = useState(2)
  const [fit, setFit] = useState<SvgContentFit>('contain')
  const [broken, setBroken] = useState<BrokenId>('badXml')
  const [progress, setProgress] = useState(0.4)
  const [dataset, setDataset] = useState(0)
  // Last load or error text per drawing, by name.
  const [outcomes, setOutcomes] = useState<Record<string, string>>({})

  const track = (which: string) => ({
    onLoad: ({ width, height }: SvgSize) =>
      setOutcomes((o) => ({ ...o, [which]: `onLoad: ${Math.round(width)} × ${Math.round(height)}` })),
    onError: (error: SvgError) =>
      setOutcomes((o) => ({
        ...o,
        [which]: `onError ${error instanceof SvgError ? '(SvgError) ' : ''}${describeError(error)}`,
      })),
  })
  const outcome = (which: string) => <Line text={outcomes[which] ?? 'Loading…'} />

  const box = sizes[size]!
  const brokenSource = brokenSources[broken]

  // The ring: a track, and an arc whose dash is the progress, started at 12 o'clock.
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const bars = datasets[dataset]!
  const max = Math.max(...bars)

  // A shape as markup, to show renderToSvgXml.
  const triangleXml = renderToSvgXml(
    <Polygon
      points={[
        [50, 5],
        [95, 95],
        [5, 95],
      ]}
      fill={accent}
    />,
    '0 0 100 100',
  )

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: dark ? 'black' : '#f2f2f7' }}>
      <ScrollViewContent
        layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 8 }}
      >
        <Text fontSize={28} color={label}>
          nitro-ui-svg
        </Text>
        <Text fontSize={15} color={0x8e8e93ff}>
          SwiftDraw on iOS, AndroidSVG on Android, drawn as vectors at the view's size.
        </Text>

        <Section title="SvgXml, tinted" />
        <Row>
          <SvgXml
            xml={showStar ? starXml : null}
            tintColor={tinted ? accent : undefined}
            layout={{ width: 48, height: 48 }}
            {...track('star')}
          />
          <Text fontSize={15} color={0x8e8e93ff} layout={{ flex: 1 }}>
            {tinted ? 'tintColor: red in light mode, orange in dark mode.' : "Untinted: the SVG's own black."}
          </Text>
        </Row>
        {outcome('star')}
        <Row>
          <Button label={`Tint: ${tinted ? 'on' : 'off'}`} onPress={() => setTinted((t) => !t)} />
          <Button label={`Xml: ${showStar ? 'star' : 'null'}`} onPress={() => setShowStar((v) => !v)} />
        </Row>

        <Section title="SvgUri, remote" />
        <SvgUri uri={remoteUri} layout={{ width: '100%', height: 200 }} {...track('remote')} />
        {outcome('remote')}

        <Section title="Sharp at any size, contentFit" />
        <View layout={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
          <SvgXml
            xml={badgeXml}
            contentFit={fit}
            layout={{ width: box, height: box }}
            style={{ background: secondaryBackground }}
            {...track('scaled')}
          />
        </View>
        <Line text={`Box ${box} × ${box} · contentFit: ${fit}`} />
        {outcome('scaled')}
        <Row>
          <Button label="Smaller" disabled={size === 0} onPress={() => setSize((s) => Math.max(s - 1, 0))} />
          <Button
            label="Bigger"
            disabled={size === sizes.length - 1}
            onPress={() => setSize((s) => Math.min(s + 1, sizes.length - 1))}
          />
          <Button label={`Fit: ${fit}`} onPress={() => setFit((f) => fits[(fits.indexOf(f) + 1) % fits.length]!)} />
        </Row>

        <Section title="Typed errors" />
        <Row>
          {brokenIds.map((id) => (
            <Button
              key={id}
              label={`${id === broken ? '● ' : ''}${brokenTitles[id]}`}
              onPress={() => {
                setOutcomes(({ broken: _, ...rest }) => rest)
                setBroken(id)
              }}
            />
          ))}
        </Row>
        {'xml' in brokenSource ? (
          <SvgXml
            key="xml"
            xml={brokenSource.xml}
            layout={{ width: 48, height: 48 }}
            style={{ background: secondaryBackground, cornerRadius: 8 }}
            {...track('broken')}
          />
        ) : (
          <SvgUri
            key="uri"
            uri={brokenSource.uri}
            layout={{ width: 48, height: 48 }}
            style={{ background: secondaryBackground, cornerRadius: 8 }}
            {...track('broken')}
          />
        )}
        {outcome('broken')}

        <Section title="Svg with shapes from state" />
        <Row>
          <Svg viewBox={[0, 0, 100, 100]} layout={{ width: 120, height: 120 }} {...track('ring')}>
            <Circle cx={50} cy={50} r={radius} fill="none" stroke="rgba(120, 120, 128, 0.2)" strokeWidth={10} />
            <Circle
              cx={50}
              cy={50}
              r={radius}
              fill="none"
              stroke={accent}
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={[circumference * progress, circumference]}
              transform="rotate(-90 50 50)"
            />
            <SvgText x={50} y={57} fontSize={20} fontWeight="bold" textAnchor="middle" fill={label}>
              {`${Math.round(progress * 100)}%`}
            </SvgText>
          </Svg>
          <Svg viewBox="0 0 110 100" layout={{ flex: 1, height: 120 }} {...track('bars')}>
            <SvgLine x1={0} y1={99} x2={110} y2={99} stroke="#8e8e93" strokeWidth={1} />
            <G fill="#0a84ff">
              {bars.map((value, i) => {
                const height = (value / max) * 90
                return <Rect key={i} x={4 + i * 21} y={98 - height} width={16} height={height} rx={3} />
              })}
            </G>
          </Svg>
        </Row>
        <Line text={`Progress ${Math.round(progress * 100)}% · Bars ${bars.join(', ')}`} />
        {outcome('ring')}
        {outcome('bars')}
        <Row>
          <Button
            label="−10%"
            disabled={progress <= 0}
            onPress={() => setProgress((p) => Math.round(Math.max(p - 0.1, 0) * 100) / 100)}
          />
          <Button
            label="+10%"
            disabled={progress >= 1}
            onPress={() => setProgress((p) => Math.round(Math.min(p + 0.1, 1) * 100) / 100)}
          />
          <Button label="Next data" onPress={() => setDataset((d) => (d + 1) % datasets.length)} />
        </Row>

        <Section title="Every shape" />
        <Svg viewBox={[0, 0, 300, 80]} layout={{ width: '100%', aspectRatio: 300 / 80 }} {...track('shapes')}>
          <Rect x={5} y={10} width={50} height={60} rx={8} fill="#34c759" />
          <Ellipse cx={95} cy={40} rx={30} ry={20} fill="#5ac8fa" fillOpacity={0.7} />
          <Path d="M135 70 L160 10 L185 70 Z" fill="none" stroke="#af52de" strokeWidth={4} strokeLinejoin="round" />
          <Polyline
            points="195,70 215,20 235,60 255,15"
            fill="none"
            stroke={accent}
            strokeWidth={3}
            strokeDasharray="6 3"
          />
          <G transform="translate(270 40)" stroke={label} strokeWidth={2}>
            <SvgLine x1={-15} y1={0} x2={15} y2={0} />
            <SvgLine x1={0} y1={-15} x2={0} y2={15} />
          </G>
        </Svg>
        {outcome('shapes')}
        <Svg viewBox={[0, 0, 300, 80]} layout={{ width: '100%', aspectRatio: 300 / 80 }} {...track('shapes2')}>
          <Circle cx={40} cy={40} r={30} fill="#ffcc00" stroke="#ff2d55" strokeWidth={6} />
          <Polygon points={[[90, 70], [120, 10], [150, 70]]} fill="#34c759" stroke={label} strokeWidth={2} />
          <SvgText x={165} y={50} fontSize={24} fontWeight="bold" fill="#0a84ff">
            Svg!
          </SvgText>
          <Rect x={235} y={10} width={60} height={60} fill="none" stroke="#ff9500" strokeWidth={4} opacity={0.5} />
          {showCustom ? <CustomDot fill="red" /> : null}
        </Svg>
        {outcome('shapes2')}
        <Line text={`Custom component: ${showCustom ? 'rendered' : 'off'} · warning: ${warning || 'none'}`} />
        <Row>
          <Button
            label={`Custom: ${showCustom ? 'on' : 'off'}`}
            onPress={() => {
              setShowCustom((v) => !v)
              setTimeout(() => setWarning(lastWarning), 300)
            }}
          />
        </Row>
        <Text fontSize={11} color={0x8e8e93ff}>
          {renderToSvgXml(
            <>
              <Circle cx={40} cy={40} r={30} fill="#ffcc00" stroke="#ff2d55" strokeWidth={6} />
              <Ellipse cx={95} cy={40} rx={30} ry={20} fill="#5ac8fa" fillOpacity={0.7} />
              <Path d="M0 0 L10 10" stroke="rgba(255, 0, 0, 0.5)" strokeLinecap="round" />
              <SvgLine x1={0} y1={0} x2={5} y2={5} stroke="red" />
              <Polyline points="1,2 3,4" fill="none" stroke="blue" strokeDasharray={[6, 3]} />
              <G transform="translate(1 2)" fill="green">
                <Rect width={4} height={4} rx={1} />
              </G>
              <SvgText x={1} y={2} textAnchor="middle">{'a < b & c'}</SvgText>
              <CustomDot fill="red" />
            </>,
            [0, 0, 300, 80],
          )}
        </Text>

        <Section title="renderToSvgXml" />
        <Row>
          <SvgXml xml={triangleXml} layout={{ width: 48, height: 48 }} {...track('triangle')} />
          <Text fontSize={12} color={0x8e8e93ff} layout={{ flex: 1 }}>
            {triangleXml}
          </Text>
        </Row>
        {outcome('triangle')}
      </ScrollViewContent>
    </ScrollView>
  )
}
