export function AurisLogoMark({ className = 'w-12 h-8' }: { className?: string }) {
  return (
    <span
      className={`${className} relative inline-flex items-center justify-center rounded-xl bg-black ring-1 ring-black/15 dark:ring-white/20 shadow-md overflow-hidden shrink-0`}
    >
      <img
        src="/assets/aistudio/Aykloo_Orbital_Play_Logo_f14bfa25.png"
        alt="Aykloo logo"
        className="w-full h-full object-contain p-0.5"
      />
    </span>
  );
}
