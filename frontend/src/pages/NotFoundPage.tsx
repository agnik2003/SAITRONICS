import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[#FFFFFF] text-[#252525] px-4 py-12">
      <div className="max-w-md w-full text-center space-y-6 p-8 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9]">
        <div className="w-16 h-16 rounded-[10px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 flex items-center justify-center mx-auto">
          <Compass className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B5122A]">
            404 • Page Not Found
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] mt-1">
            Device Route Not Found
          </h1>
          <p className="text-xs text-[#666666] mt-2 leading-relaxed font-sans">
            The electronics showroom page or flagship model you requested does not exist or has been relocated.
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="btn-primary py-2.5 px-5 text-xs font-semibold inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Showroom
          </Link>
          <Link
            to="/products"
            className="btn-secondary py-2.5 px-5 text-xs font-semibold inline-flex items-center gap-2"
          >
            Explore Catalogue
          </Link>
        </div>
      </div>
    </div>
  );
}
