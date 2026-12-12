import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface PhotoThumbnailProps {
  src?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function PhotoThumbnail({
  src,
  alt,
  className = 'h-full w-full object-cover',
  loading = 'lazy',
}: PhotoThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#09090B] text-zinc-600">
        <ImageOff className="h-5 w-5" />
        <span className="text-[10px]">Unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
