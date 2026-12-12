import type { PhotoCategory } from '../types/physique';

interface CategoryBadgeProps {
  category: PhotoCategory;
  size?: 'sm' | 'md';
}

const CATEGORY_STYLES: Record<PhotoCategory, string> = {
  Front: 'border-[#22E58A]/25 bg-[#22E58A]/10 text-[#22E58A]',
  Back: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  Side: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  Other: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-300',
};

export function CategoryBadge({ category, size = 'sm' }: CategoryBadgeProps) {
  const padding = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span
      className={`inline-flex items-center rounded-md border font-medium tracking-wide ${padding} ${CATEGORY_STYLES[category]}`}
    >
      {category}
    </span>
  );
}
