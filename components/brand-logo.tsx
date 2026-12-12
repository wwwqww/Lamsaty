import Image from "next/image";
import Link from "next/link";
import logo from "@/asset/play_store_512.png";

export function BrandLogo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Lamsaty"
      className="inline-flex items-center gap-2"
    >
      <Image
        src={logo}
        alt=""
        priority
        className="h-10 w-10 rounded-xl object-cover"
      />
      <span className="text-sm font-bold uppercase tracking-[.18em] text-teal-700">
        Lamsaty
      </span>
    </Link>
  );
}
