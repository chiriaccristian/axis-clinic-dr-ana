interface LogoProps {
  className?: string;
}

/** Word mark: "Denta" + teal "X" + "Lab", as in the CRM header. */
export function Logo({ className = 'text-[22px]' }: LogoProps) {
  return (
    <span className={`font-extrabold tracking-tight ${className}`}>
      Denta<span className="text-teal">X</span>Lab
    </span>
  );
}
