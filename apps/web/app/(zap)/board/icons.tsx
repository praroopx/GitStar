// Not named icon.tsx, because Next.js makes a page icon out of any file with that name.
const paths = {
  plus: 'M8 2.5v11M2.5 8h11',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  move: 'M2.5 8h10M8.5 4l4 4-4 4',
  fold: 'M13.5 3v10M10.5 8H2.5M6 4.5L2.5 8L6 11.5',
  left: 'M10 3L5 8l5 5',
  right: 'M6 3l5 5-5 5',
  phone: 'M3.2 2.5h2.6l1.2 3-1.6 1.2a8 8 0 0 0 3.9 3.9l1.2-1.6 3 1.2v2.6c0 .4-.3.7-.7.7A10.6 10.6 0 0 1 2.5 3.2c0-.4.3-.7.7-.7z',
  email: 'M2 3.5h12v9H2zM2 4l6 5 6-5',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
