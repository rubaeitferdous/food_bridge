import Image from "next/image";
import Link from "next/link";

const listings = [
  {
    image: "/images/cooked-rice-lentils.png",
    alt: "A bowl of rice and a bowl of lentils",
    title: "Cooked rice and lentils",
    detail: "20 servings · until 5:00 PM",
  },
  {
    image: "/images/vegetable-curry.png",
    alt: "A pot of vegetable curry",
    title: "Vegetable curry",
    detail: "30 servings · until 8:00 PM",
  },
  {
    image: "/images/bread-and-buns.png",
    alt: "Fresh bread and buns",
    title: "Bread and buns",
    detail: "35 servings · until 9:00 AM",
  },
];

const roles = [
  { title: "Donors", items: ["Post surplus food", "Track claims"] },
  { title: "Charities", items: ["Claim nearby food", "Get match suggestions"] },
  { title: "Volunteers", items: ["See assigned pickups", "Update delivery status"] },
];

export default function Home() {
  return (
    <main>
      <section className="home-hero" aria-labelledby="hero-heading">
        <div className="hero-image" aria-hidden="true">
          <Image
            src="/images/hero-community-kitchen.png"
            alt=""
            fill
            priority
            sizes="100vw"
            className="hero-photo"
          />
        </div>
        <div className="hero-content page-container">
          <span className="hero-badge">Surplus food, shared in time</span>
          <h1 id="hero-heading">Good food should reach people,<br />not the bin.</h1>
          <p className="hero-lede">
            Donors post surplus food, verified charities claim it, and volunteers deliver it before it expires.
          </p>
          <div className="hero-buttons">
            <Link className="button button-orange" href="/register?role=donor">Donate food</Link>
            <Link className="button button-white" href="/register?role=charity">Register a charity</Link>
          </div>
        </div>
      </section>

      <section className="content-section how-section page-container" id="how-it-works">
        <h2 className="section-title">How it works</h2>
        <div className="steps-grid">
          <article className="step-card"><h3>1. Post</h3><p>Add the food, servings, expiry and pickup deadline.</p></article>
          <article className="step-card"><h3>2. Claim</h3><p>A verified charity claims an available listing.</p></article>
          <article className="step-card"><h3>3. Deliver</h3><p>A volunteer picks it up and records delivery.</p></article>
        </div>
      </section>

      <section className="content-section listings-section" id="available">
        <div className="page-container">
          <h2 className="section-title">Food available now <span>(sample)</span></h2>
          <div className="listing-grid">
            {listings.map((listing) => (
              <article className="listing-card" key={listing.title}>
                <div className="listing-image">
                  <Image src={listing.image} alt={listing.alt} fill sizes="(max-width: 700px) 100vw, (max-width: 1050px) 50vw, 33vw" />
                </div>
                <h3>{listing.title}</h3>
                <p>{listing.detail}</p>
                <Link className="details-button" href="/dashboard/charity">View details</Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="content-section roles-section" id="about">
        <div className="page-container">
          <h2 className="section-title">Who it is for</h2>
          <div className="roles-grid">
            {roles.map((role) => (
              <article className="role-card" key={role.title}>
                <h3>{role.title}</h3>
                <ul>{role.items.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="content-section faq-section page-container" id="faq">
        <h2 className="section-title">Common questions</h2>
        <div className="faq-grid">
          <article className="faq-card"><h3>Can expired food be claimed?</h3><p>No. Expired listings are blocked.</p></article>
          <article className="faq-card"><h3>Who can claim food?</h3><p>Only verified charities.</p></article>
        </div>
      </section>
    </main>
  );
}
