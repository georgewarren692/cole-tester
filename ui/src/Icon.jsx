// Line icons, drawn here so nothing is fetched from the internet.
const PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.8-1L15 3.5h-4l-.4 2.6a7 7 0 0 0-1.8 1l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.8 1l.4 2.6h4l.4-2.6a7 7 0 0 0 1.8-1l2.3 1 2-3.4z',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  watch: 'M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM8.5 6l.7-4h5.6l.7 4M8.5 18l.7 4h5.6l.7-4M20 10v3',
  book: 'M6 2h12a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM8.5 6h7M8.5 9.5h7M8.5 13h5M11 19h2',
  stream: 'M3 4h18v12H3zM9 20h6M10.5 7.5v5l4-2.5z',
  speaker: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 11a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 7h.01',
  pad: 'M6.5 8h11a4.5 4.5 0 0 1 4.4 5.4l-.6 3a2.6 2.6 0 0 1-4.5 1.2L15 15.5H9l-1.8 2.1a2.6 2.6 0 0 1-4.5-1.2l-.6-3A4.5 4.5 0 0 1 6.5 8zM7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01',
  laptop: 'M5 5h14a1 1 0 0 1 1 1v9H4V6a1 1 0 0 1 1-1zM2 18h20',
  camera: 'M4 7h3l2-2.5h6L17 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  wheel: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3.5 11h6.6M13.9 11h6.6M12 14v7',
  keyboard: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
  mouse: 'M12 2a6 6 0 0 1 6 6v8a6 6 0 0 1-12 0V8a6 6 0 0 1 6-6zM12 6v4',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
  back: 'M15 18l-6-6 6-6',
  plug: 'M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  drive: 'M4 14h16v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 14l2.5-9h11l2.5 9M16.5 17h.01',
  piano: 'M3 5h18v14H3zM8 5v9M13 5v9M18 5v9M6.5 5v6h3V5M11.5 5v6h3V5M16.5 5v6h3V5',
  webcam: 'M12 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 21h8M12 17v4',
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2',
  print: 'M7 9V3h10v6M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3M7 14h10v7H7z',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  wii: 'M9 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 6v3M10.5 7.5h3M12 13h.01M12 17h.01',
  kinect: 'M3 9h18v6H3zM7 12h.01M12 12a1.5 1.5 0 1 0 0 .01M17 12h.01M9 15l-1 4h8l-1-4',
  portal: 'M12 4c5 0 9 2 9 4.5S17 13 12 13s-9-2-9-4.5S7 4 12 4zM3 8.5V15c0 2.5 4 4.5 9 4.5s9-2 9-4.5V8.5',
  buzz: 'M12 3a6 6 0 0 1 6 6v3H6V9a6 6 0 0 1 6-6zM4 12h16v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9 18v3h6v-3',
  move: 'M12 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10 10h4v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z',
  mat: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  guitar: 'M14 3l7 7M17 6l-6.5 6.5M9.5 10.5a4 4 0 0 0-5.6 0 3.5 3.5 0 0 0 0 5l5 5a3.5 3.5 0 0 0 5 0 4 4 0 0 0 0-5.6',
  fan: 'M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5C9 7 10 3 13 3s3 4-1 7.5M13.5 12c3.5-3 7.5-2 7.5 1s-4 3-7.5-1M12 13.5c3 3.5 2 7.5-1 7.5s-3-4 1-7.5M10.5 12C7 15 3 14 3 11s4-3 7.5 1',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
}

export default function Icon({ name, size = 20, stroke = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
