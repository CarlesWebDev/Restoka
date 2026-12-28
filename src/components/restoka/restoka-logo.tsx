import Image from "next/image";
import { cn } from "cn";

export interface RestokaLogoProps {
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "r" | "question";
  layout?: "horizontal" | "vertical";
  className?: string;
}

const HORIZONTAL_LOCKUP_HEIGHT = {
  sm: 26,
  md: 32,
  lg: 40,
  xl: 52,
} as const;

const VERTICAL_LOCKUP_HEIGHT = {
  sm: 64,
  md: 88,
  lg: 116,
  xl: 148,
} as const;

const ICON_ONLY_HEIGHT = {
  sm: 24,
  md: 32,
  lg: 48,
  xl: 64,
} as const;

const OTP_ICON_HEIGHT = {
  sm: 28,
  md: 36,
  lg: 56,
  xl: 72,
} as const;

const WORDMARK_TEXT_MAP = {
  sm: "text-lg",
  md: "text-xl",
  lg: "text-2xl",
  xl: "text-3xl",
} as const;

export function RestokaLogo({
  showWordmark = true,
  size = "md",
  variant = "r",
  layout = "horizontal",
  className,
}: RestokaLogoProps) {
  if (variant === "question") {
    const height = OTP_ICON_HEIGHT[size];
    const width = Math.round((height * 144) / 80);

    return (
      <span
        className={cn(
          "inline-flex items-center gap-2 select-none",
          layout === "vertical" && "flex-col",
          className
        )}
      >
        <Image
          src="/images/otplogo.svg"
          alt={showWordmark ? "" : "Restoka"}
          width={width}
          height={height}
          unoptimized
          priority
          className="shrink-0 w-auto"
          style={{ height }}
        />
        {showWordmark && (
          <span
            className={cn(
              "font-brand font-semibold tracking-tight text-[#0F6B6F] leading-none",
              WORDMARK_TEXT_MAP[size]
            )}
          >
            Restoka
          </span>
        )}
      </span>
    );
  }

  if (showWordmark) {
    if (layout === "vertical") {
      const height = VERTICAL_LOCKUP_HEIGHT[size];
      const width = Math.round((height * 236) / 281);

      return (
        <span className={cn("inline-flex items-center select-none", className)}>
          <Image
            src="/images/Logo%20restoka%20Bertumpuk.svg"
            alt="Restoka"
            width={width}
            height={height}
            unoptimized
            priority
            className="shrink-0 w-auto"
            style={{ height }}
          />
        </span>
      );
    }

    const height = HORIZONTAL_LOCKUP_HEIGHT[size];
    const width = Math.round((height * 480) / 118);

    return (
      <span className={cn("inline-flex items-center select-none", className)}>
        <Image
          src="/images/Logo%20Restoka%20Mendatar.svg"
          alt="Restoka"
          width={width}
          height={height}
          unoptimized
          priority
          className="shrink-0 w-auto"
          style={{ height }}
        />
      </span>
    );
  }

  // Icon-only mark (showWordmark={false}, variant="r"):
  // Exact cube + R vector paths from public/images/Logo Restoka Mendatar.svg (transparent background)
  const height = ICON_ONLY_HEIGHT[size];
  const width = Math.round((height * 108) / 118);

  return (
    <span className={cn("inline-flex items-center select-none", className)}>
      <svg
        width={width}
        height={height}
        viewBox="0 0 108 118"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Restoka"
        className="shrink-0"
      >
        <path
          d="M51.4911 0.123013L55.6005 0L106.557 25.0421L107.38 25.5751L107.503 26.0685L107.257 90.9296L106.969 91.3806L53.5465 117.285L0.534337 91.4216L0 90.5195L0.123013 25.6572L1.3557 24.7538L51.4911 0.123013ZM102.859 30.4598L103.681 30.3368L103.805 30.9941L103.681 88.3437L55.8056 111.866L55.5595 111.045L55.6005 53.9834L56.0119 53.5311L102.859 30.4598ZM3.82237 30.2138L46.9704 51.3553L51.7794 53.9834V111.456L51.4911 111.948L3.78008 88.4668L3.82237 30.2138ZM78.2029 16.585L79.0242 16.2979L81.0796 16.913L95.8731 23.8517L101.338 26.8886L53.5465 49.9599L52.3138 49.5908L31.7245 39.6153L31.7655 39.0809L78.2029 16.585ZM53.1352 3.73523L53.9565 3.77624L67.9287 10.3446L73.6821 13.3008L74.3805 13.7518L74.2985 14.1631L27.2461 36.9871L6.65679 26.8886L6.69779 26.4785L8.34181 25.6572L53.1352 3.73523Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill="#0F6B6F"
        />
        <path
          d="M87.6542 55.6074C88.341 55.5216 89.2251 55.6869 89.7095 55.8944C90.1926 56.1033 90.6206 56.4634 90.9422 56.8798C91.2625 57.2963 91.6854 58.2022 91.8456 58.9326C92.0057 59.663 92.0121 60.5843 91.8866 61.3954C91.7623 62.2078 91.055 64.7924 90.2438 66.3223C89.4314 67.851 86.4625 71.248 86.4625 71.248C86.4625 71.248 92.781 77.9509 93.1193 78.2264C93.4576 78.5032 94.2289 78.9248 94.2289 78.9248L95.4616 78.8017L95.5859 79.4591C95.5859 79.4591 88.7369 83.5531 88.4768 83.6454C88.2154 83.7376 87.6542 83.7684 87.6542 83.7684L80.0517 75.7636L79.024 75.6406L77.9566 76.5849C77.9566 76.5849 77.9374 86.4811 78.0387 86.8476C78.1386 87.214 78.614 87.8329 78.614 87.8329C78.614 87.8329 79.4495 87.8586 79.8467 87.7509C80.2439 87.6433 81.0794 87.1346 81.0794 87.1346L81.3254 87.6689L68.7512 95.0177L68.4629 94.6473C68.4629 94.6473 70.5874 93.0738 70.9705 92.5946C71.3524 92.1166 71.6497 91.5477 71.7919 90.9531C71.9341 90.3573 71.8867 68.5122 71.8739 67.9638C71.8611 67.4166 71.9008 66.603 71.7919 66.3223C71.683 66.0404 71.2166 65.624 71.2166 65.624L68.7512 66.2403L68.2989 65.911C68.2989 65.911 80.044 58.8621 81.9007 57.9472C83.7575 57.0323 86.9686 55.6933 87.6542 55.6074ZM81.9007 59.754C82.5594 59.5541 83.9561 59.5489 83.9561 59.5489C83.9561 59.5489 85.0581 60.3857 85.3528 60.9854C85.6475 61.5851 85.7552 62.8908 85.7641 63.8582C85.7731 64.827 85.5373 66.43 85.3528 67.1424C85.1683 67.8562 84.8864 68.5507 84.5314 69.1952C84.1752 69.841 83.6972 70.565 83.1334 71.125C82.5709 71.6849 78.2027 74.6552 78.2027 74.6552L78.0387 61.8067C78.0387 61.8067 81.2421 59.9526 81.9007 59.754Z"
          fillRule="evenodd"
          clipRule="evenodd"
          fill="#0F6B6F"
        />
      </svg>
    </span>
  );
}
