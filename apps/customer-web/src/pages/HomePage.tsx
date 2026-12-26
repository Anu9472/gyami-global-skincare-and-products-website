import { ArrowRight, Car, Crown, Droplets, FlaskConical, Gem, Home, Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import brandBanner from '../assets/gyami/brand-banner.jpeg';
import { GyamiHero } from '../components/home/GyamiHero';
import { HomeCollection } from '../components/home/HomeCollection';
import { ScrollReveal } from '../components/home/ScrollReveal';

export function HomePage() {
  return (
    <>
      <GyamiHero />

      <div className="gyami-brand-ribbon" aria-label="GYAMI brand principles"><div><span>Modern cosmetic science</span><i /> <span>Refined aesthetics</span><i /> <span>Thoughtful beauty</span><i /> <span>Luxury in every touch</span><i /> <span aria-hidden="true">Modern cosmetic science</span><i aria-hidden="true" /> <span aria-hidden="true">Refined aesthetics</span></div></div>

      <ScrollReveal className="home-reveal--cards"><section className="gyami-collection" id="collection" aria-labelledby="collection-title"><div className="shell">
        <div className="gyami-section-heading"><div><p className="gyami-kicker">The opening collection</p><h2 id="collection-title">Nature-led rituals.<br />Care, refined.</h2></div><p>Vitamin C and orange, charcoal and neem, turmeric and sandalwood, plus the new Gold Kesar ritual—unified by the unmistakable GYAMI signature.</p></div>
        <HomeCollection />
        <div className="gyami-collection-action"><Link className="button gyami-button--purple" to="/products">View all products <ArrowRight size={17} /></Link></div>
      </div></section></ScrollReveal>

      <ScrollReveal>
        <section className="gyami-philosophy gyami-philosophy--v2" id="our-philosophy" aria-labelledby="philosophy-title">
          <div className="shell gyami-philosophy-grid">
            <div className="philo-stage">
              <div className="philo-stage__halo" aria-hidden="true" />
              <div className="philo-stage__card">
                <img src={brandBanner} alt="GYAMI Global brand identity and promise: Luxury in Every Touch" loading="lazy" decoding="async" />
              </div>
              <span className="philo-stage__seal" aria-hidden="true"><Crown /><small>Luxury in<br />every touch</small></span>
              <ul className="philo-pillars" aria-label="What GYAMI Global makes">
                <li><span><Sparkles /></span>Cosmetic</li>
                <li><span><Droplets /></span>Skin care</li>
                <li><span><Home /></span>Home care</li>
                <li><span><Car /></span>Car care</li>
              </ul>
            </div>
            <div className="gyami-philosophy-copy">
              <p className="gyami-kicker">Our philosophy</p>
              <h2 id="philosophy-title">Thoughtful beauty. <em>Refined experience.</em></h2>
              <p>Premium beauty should combine modern cosmetic science with thoughtful formulation and exceptional presentation. We communicate with clarity, without exaggerated promises.</p>
              <ul className="philo-principles">
                <li><span><Leaf /></span><div><strong>Selected ingredients</strong><small>Carefully chosen cosmetic ingredients</small></div></li>
                <li><span><FlaskConical /></span><div><strong>Considered formulas</strong><small>Thoughtfully developed formulations</small></div></li>
                <li><span><Gem /></span><div><strong>Premium presentation</strong><small>Packaging that feels like a gift</small></div></li>
                <li><span><ShieldCheck /></span><div><strong>Honest communication</strong><small>Responsible and transparent, always</small></div></li>
              </ul>
              <a className="philo-cta" href="#our-story">Discover our story <ArrowRight size={16} /></a>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal><section className="gyami-pillars" aria-label="GYAMI principles"><div className="shell gyami-pillar-grid"><article><FlaskConical /><span>01</span><h3>Modern science</h3><p>Purposeful products designed around contemporary routines.</p></article><article><Gem /><span>02</span><h3>Refined design</h3><p>Distinctive purple and champagne-gold presentation.</p></article><article><ShieldCheck /><span>03</span><h3>Responsible beauty</h3><p>Clear communication and a commitment to continuous improvement.</p></article><article><Droplets /><span>04</span><h3>Daily ritual</h3><p>Elevating familiar moments of everyday personal care.</p></article></div></section></ScrollReveal>

      <ScrollReveal><section className="gyami-story" id="our-story" aria-labelledby="story-title"><div className="shell gyami-story-grid"><div><p className="gyami-kicker">Indian origin · Global vision</p><h2 id="story-title">A modern Indian beauty house with a world of ambition.</h2></div><div><p>Born in India, GYAMI GLOBAL PRIVATE LIMITED is building a growing portfolio across premium skincare, personal care, haircare, and lifestyle beauty.</p><p>Our journey begins with skincare and continues toward a broader vision of modern luxury beauty—modern, refined, confident, and timeless.</p><Link className="button gyami-button--gold" to="/products">Begin your ritual <Sparkles size={17} /></Link></div></div></section></ScrollReveal>

      <ScrollReveal>
        <section className="gyami-manifesto gyami-manifesto--compact" aria-labelledby="manifesto-title">
          <div className="shell">
            <div className="manifesto-top">
              <div className="gyami-manifesto-heading">
                <p className="gyami-kicker">Where science meets luxury</p>
                <h2 id="manifesto-title">Beauty as a <em>daily ritual.</em></h2>
                <p>GYAMI® is a premium Indian beauty brand bringing together modern cosmetic science, refined aesthetics and the timeless art of personal care.</p>
              </div>
              <div className="manifesto-cards">
                <article><span className="manifesto-cards__icon"><FlaskConical /></span><div><small>01</small><h3>Performance</h3><p>Carefully selected ingredients and considered formulations for modern routines.</p></div></article>
                <article><span className="manifesto-cards__icon"><Gem /></span><div><small>02</small><h3>Elegance</h3><p>Royal purple, champagne-gold accents and contemporary forms.</p></div></article>
                <article><span className="manifesto-cards__icon"><Sparkles /></span><div><small>03</small><h3>Experience</h3><p>Made to look beautiful, feel luxurious and fit everyday care.</p></div></article>
              </div>
            </div>
            <div className="manifesto-promise">
              <blockquote><p>“Thoughtful beauty. <em>Refined experience.</em>”</p><span>GYAMI Global promise</span></blockquote>
              <div className="manifesto-promise__copy">
                <h3>Modern. Refined. Confident. Timeless.</h3>
                <p>Luxury should not be reserved for special occasions. GYAMI turns your morning and evening skincare into something considered, elegant and your own.</p>
                <Link className="manifesto-promise__link" to="/shipping-returns">Read our customer care policy <ArrowRight size={15} /></Link>
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </>
  );
}
