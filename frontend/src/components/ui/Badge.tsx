interface BadgeProps {
  type: 'new' | 'sale' | 'hot' | 'bestseller';
}

const config = {
  new: { label: 'New Launch', className: 'bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20' },
  sale: { label: 'Offer', className: 'bg-[#B5122A] text-white border border-[#B5122A]' },
  hot: { label: 'Flagship', className: 'bg-[#F7F7F7] text-[#252525] border border-[#E9E9E9]' },
  bestseller: { label: 'Best Seller', className: 'bg-[#252525] text-white border border-[#252525]' },
};

export default function Badge({ type }: BadgeProps) {
  const item = config[type] || config.new;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-[5px] text-[10px] font-semibold uppercase tracking-[0.06em] ${item.className}`}>
      {item.label}
    </span>
  );
}
