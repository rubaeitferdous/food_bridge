import Link from "next/link";

export function Navbar() {
  return (
    <header className="site-header">
      <div className="page-container header-inner">
        <Link className="brand" href="/" aria-label="FoodBridge home">FoodBridge</Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="#how-it-works">How it works</Link>
          <Link href="#about">About</Link>
          <Link href="/login">Log in</Link>
          <Link className="join-button" href="/register">Join FoodBridge</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-container footer-inner">
        <Link className="footer-brand" href="/">FoodBridge</Link>
        <Link href="#about">About</Link>
        <a href="mailto:hello@foodbridge.org">Contact</a>
        <Link href="#privacy">Privacy</Link>
        <Link href="#terms">Terms</Link>
      </div>
    </footer>
  );
}
