interface Props {
  src?: string;
  name?: string;
  className?: string;
}

export default function Avatar({ src, name, className = '' }: Props) {
  if (src) return <img src={src} alt="" className={`avatar ${className}`} referrerPolicy="no-referrer" />;
  return (
    <span className={`avatar avatar-fallback ${className}`} aria-hidden="true">
      {name?.[0] ?? '♞'}
    </span>
  );
}
