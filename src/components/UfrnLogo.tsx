interface UfrnLogoProps {
  inverted?: boolean;
  className?: string;
}

export function UfrnLogo({ inverted = false, className = '' }: UfrnLogoProps) {
  const mainColor = inverted ? '#FFFFFF' : '#0056B3';
  const subColor = inverted ? '#E2E8F0' : '#003366';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="104"
        height="34"
        viewBox="0 0 120 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Geometric UFRN-inspired institutional logotype */}
        <path
          d="M4 6H12V22C12 25.3137 14.6863 28 18 28C21.3137 28 24 25.3137 24 22V6H32V22C32 29.732 25.732 36 18 36C10.268 36 4 29.732 4 22V6Z"
          fill={mainColor}
        />
        <path
          d="M37 6H60V13H45V18H58V25H45V35H37V6Z"
          fill={mainColor}
        />
        <path
          d="M64 6H79C85.0751 6 90 10.9249 90 17C90 21.4564 87.3496 25.2939 83.5364 27.0228L91 35H80.5L74.2 27.8H72V35H64V6ZM72 13V21H78.5C80.9853 21 83 18.9853 83 16.5C83 14.0147 80.9853 12 78.5 12H72V13Z"
          fill={mainColor}
        />
        <path
          d="M95 6H103L112 21V6H120V35H112L103 20V35H95V6Z"
          fill={mainColor}
        />
        <rect x="4" y="37.5" width="116" height="2" rx="1" fill={subColor} opacity="0.85" />
      </svg>
      <span className="sr-only">UFRN – Universidade Federal do Rio Grande do Norte</span>
    </div>
  );
}

export function LibrasHandsMark({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="48" cy="48" r="45" fill="white" fillOpacity="0.12" stroke="white" strokeOpacity="0.25" strokeWidth="1.5" />
      {/* Stylized two-hands Libras emblem */}
      <path
        d="M36 22C38.2 22 40 23.8 40 26V44H42V20C42 17.8 43.8 16 46 16C48.2 16 50 17.8 50 20V44H52V22C52 19.8 53.8 18 56 18C58.2 18 60 19.8 60 22V46H62V30C62 27.8 63.8 26 66 26C68.2 26 70 27.8 70 30V54C70 67.2548 59.2548 78 46 78C36.6 78 28.4 72.6 24.5 64.7L18.2 51.4C17.2 49.4 18 47 20 46C22 45 24.4 45.8 25.4 47.8L31 58V26C31 23.8 32.8 22 35 22H36Z"
        fill="white"
      />
      <path
        d="M52 50C56.4183 50 60 53.5817 60 58C60 62.4183 56.4183 66 52 66H40C36.6863 66 34 63.3137 34 60C34 56.6863 36.6863 54 40 54H46"
        stroke="#004A99"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
