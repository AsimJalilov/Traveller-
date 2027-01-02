import { logoAspect } from '@travelapp/brand';

/**
 * The platform logo, served from the single brand source at `/brand/logo.svg` (never a copy).
 * Fixed height, width from the artwork's aspect ratio (any logo shape fits). Server component.
 */
export function BrandLogo({
  height = 40,
  className = '',
}: {
  height?: number;
  className?: string;
}) {
  const width = Math.round(height * logoAspect());
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/logo.svg"
      alt="freevisly"
      width={width}
      height={height}
      className={className}
      style={{ height, width: 'auto', maxWidth: '100%' }}
    />
  );
}
