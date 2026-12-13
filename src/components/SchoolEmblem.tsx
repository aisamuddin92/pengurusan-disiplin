import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface SchoolEmblemProps {
  className?: string;
}

export function SchoolEmblem({ className = 'w-10 h-10' }: SchoolEmblemProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${className} rounded-lg bg-[#0F2544] border border-slate-300 flex items-center justify-center text-white shrink-0`}
        aria-label="Lencana Sekolah"
      >
        <ShieldCheck className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={`${import.meta.env.BASE_URL}assets/aistudio/Logo-SK-Sri-Pulai-Perdana-01_51d67197.jpg`}
      alt="Logo Rasmi Sekolah Kebangsaan Sri Pulai Perdana"
      onError={() => setImgError(true)}
      className={`${className} rounded-lg object-contain p-0.5 bg-white border border-slate-200 shrink-0`}
    />
  );
}
