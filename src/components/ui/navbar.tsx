import Image from "next/image";
import Link from "next/link";
import { NavAuthLinks } from "@/components/ui/nav-auth-links";

export function Navbar() {
  return (
    <header className="site-header">
      <div className="page-container header-inner">
        <Link className="brand" href="/" aria-label="FoodBridge home">
          <Image
            src="/images/foodbridge-logo.svg"
            alt="FoodBridge"
            width={520}
            height={128}
            priority
            unoptimized
            className="brand-logo"
          />
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/#about">About</Link>
          <NavAuthLinks />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-container footer-inner">
        <Link className="footer-brand" href="/" aria-label="FoodBridge home">
          <Image
            src="/images/foodbridge-icon.svg"
            alt=""
            width={128}
            height={128}
            unoptimized
            className="footer-brand-icon"
          />
          <span>FoodBridge</span>
        </Link>
        <Link href="#about">About</Link>
        <a href="mailto:hello@foodbridge.org">Contact</a>
        <Link href="#privacy">Privacy</Link>
        <Link href="#terms">Terms</Link>
      </div>
    </footer>
  );
}
