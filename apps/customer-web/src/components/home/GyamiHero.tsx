import { useEffect, useState } from 'react';
import { ArrowRight, Droplets, Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import ritualImage from '../../assets/gyami/skincare-ritual-hero-modest.jpg';

type Ritual = {
  name: string;
  shortName: string;
  eyebrow: string;
  promise: string;
  description: string;
  benefits: readonly string[];
  ingredients: readonly string[];
  image: string;
  scene: string;
  href: string;
  tone: string;
};

const rituals: readonly Ritual[] = [
  { name: 'Vitamin C Facewash', shortName: 'Vitamin C', eyebrow: 'Daily radiance ritual', promise: 'Fresh clarity. Naturally luminous skin.', description: 'A bright, refreshing cleanse with vitamin C, orange extract and aloe vera for a comfortable everyday ritual.', benefits: ['Bright-looking skin', 'Fresh daily cleanse', 'Aloe comfort'], image: '/media/gyami-vitamin-c-card.png', scene: '/media/gyami-vitamin-c-card.png', href: '/products/vitamin-c-facewash', tone: 'citrus', ingredients: ['Orange extract', 'Vitamin C', 'Aloe vera'] },
  { name: 'Charcoal Facewash', shortName: 'Charcoal', eyebrow: 'Deep-cleansing ritual', promise: 'A clean reset for busy, urban skin.', description: 'Activated charcoal, neem and aloe vera come together in a balanced cleanse designed for everyday freshness.', benefits: ['Deep cleanse', 'Oil-control care', 'Fresh finish'], image: '/media/gyami-charcoal-card.png', scene: '/media/gyami-charcoal-card.png', href: '/products/charcoal-facewash', tone: 'charcoal', ingredients: ['Activated charcoal', 'Neem', 'Aloe vera'] },
  { name: 'Haldi Chandan Papaya Facewash', shortName: 'Haldi · Chandan', eyebrow: 'Ayurvedic-inspired ritual', promise: 'Tradition, refined for a modern glow.', description: 'Turmeric, sandalwood and papaya-inspired care create a gentle cleansing ritual rooted in familiar botanicals.', benefits: ['Radiance care', 'Smooth-feeling skin', 'Botanical cleanse'], image: '/media/gyami-haldi-card.png', scene: '/media/gyami-haldi-card.png', href: '/products/haldi-chandan-facewash', tone: 'haldi', ingredients: ['Haldi', 'Chandan', 'Papaya'] },
  { name: 'Gold Kesar Facewash', shortName: 'Gold Kesar', eyebrow: 'Saffron radiance ritual', promise: 'A refined cleanse with a golden touch.', description: 'A premium saffron-inspired daily cleanser presented in GYAMI’s signature royal-purple and champagne-gold design.', benefits: ['Saffron-inspired care', 'Daily radiance', 'Premium ritual'], image: '/media/gyami-gold-kesar-card.png', scene: '/media/gyami-gold-kesar-card.png', href: '/products/gold-kesar-facewash', tone: 'kesar', ingredients: ['Kesar (saffron)'] },
];

const heroCopy = rituals[1]!;

const visualSlides = [
  { name: 'The GYAMI cleansing ritual', shortName: 'The ritual', image: ritualImage, tone: 'lifestyle' },
  ...rituals,
] as const;

export function GyamiHero() {
  const [activeSlide, setActiveSlide] = useState(0);
  const totalSlides = visualSlides.length;
  const visual = visualSlides[activeSlide] ?? visualSlides[0];
  const isLifestyle = visual.tone === 'lifestyle';
  const ingredients: readonly string[] = 'ingredients' in visual ? visual.ingredients : [];

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % totalSlides), 5000);
    return () => window.clearInterval(timer);
  }, [totalSlides]);

  return (<>
    <section className="mobile-ritual" aria-labelledby="mobile-ritual-title">
      <div className="mobile-ritual__heading">
        <span className="mobile-ritual__badge">GYAMI skincare</span>
        <p className="mobile-ritual__eyebrow">{heroCopy.eyebrow}</p>
        <h1 id="mobile-ritual-title">{heroCopy.promise}</h1>
        <span className="mobile-ritual__rule" aria-hidden="true" />
        <p className="mobile-ritual__description">{heroCopy.description}</p>
      </div>
      <div className={`mobile-ritual__visual ${isLifestyle ? 'mobile-ritual__visual--portrait' : `mobile-ritual__visual--spotlight mobile-ritual__visual--${visual.tone}`}`}>
        {!isLifestyle && <><span className="mobile-ritual__light" aria-hidden="true" /><span className="mobile-ritual__ring" aria-hidden="true" /></>}
        <img key={visual.image} src={visual.image} alt={visual.name} decoding="async" />
        <span className="mobile-ritual__caption">{isLifestyle ? visual.shortName : <><small>Featured ritual</small>{visual.shortName}</>}</span>
        {ingredients.length > 0 && <ul className="mobile-ritual__ingredients" aria-label={`${visual.name} natural ingredients`}>{ingredients.map((item) => <li key={item}>{item}</li>)}</ul>}
      </div>
      <div className="mobile-ritual__footer">
        <ul className="mobile-ritual__benefits" aria-label="Charcoal facewash benefits"><li><Sparkles />{heroCopy.benefits[0]}</li><li><Droplets />{heroCopy.benefits[1]}</li><li><Leaf />{heroCopy.benefits[2]}</li></ul>
        <Link className="mobile-ritual__cta" to={heroCopy.href}>Explore {heroCopy.shortName}<ArrowRight size={19} /></Link>
        <div className="mobile-ritual__pagination" aria-label="Choose hero image">{visualSlides.map((slide, index) => <button key={slide.tone} type="button" aria-label={`Show ${slide.shortName}`} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)} />)}</div>
      </div>
    </section>
    <section className={`ritual-hero ritual-hero--${visual.tone} ${isLifestyle ? 'ritual-hero--lifestyle-slide' : 'ritual-hero--product-slide'}`} aria-labelledby="ritual-hero-title">
      <div className="ritual-hero__photography" aria-hidden="true">{isLifestyle && <img key={visual.image} src={visual.image} alt="" fetchPriority="high" decoding="async" />}<div className="ritual-hero__photo-wash" /><div className="ritual-hero__botanicals"><span /><span /><span /></div></div>
      {!isLifestyle && (
        <figure className={`ritual-spotlight ritual-spotlight--${visual.tone}`} aria-live="polite">
          <div className="ritual-spotlight__stage">
            <span className="ritual-spotlight__light" aria-hidden="true" />
            <span className="ritual-spotlight__ring" aria-hidden="true" />
            <img className="ritual-spotlight__photo" key={visual.image} src={visual.image} alt={visual.name} decoding="async" />
          </div>
          <figcaption className="ritual-spotlight__tag"><small>Featured ritual</small><strong>{visual.shortName}</strong></figcaption>
          <ul className="ritual-spotlight__ingredients" aria-label={`${visual.name} natural ingredients`}>{ingredients.map((item) => <li key={item}>{item}</li>)}</ul>
        </figure>
      )}
      <div className="shell ritual-hero__layout">
        <div className="ritual-hero__copy">
          <p className="ritual-hero__edition"><span>GYAMI skincare</span><i />Made for your daily ritual</p>
          <p className="ritual-hero__eyebrow">{heroCopy.eyebrow}</p>
          <h1 id="ritual-hero-title">{heroCopy.promise}</h1>
          <p className="ritual-hero__description">{heroCopy.description}</p>
          <ul className="ritual-hero__benefits" aria-label={`${heroCopy.name} benefits`}>
            <li><Sparkles aria-hidden="true" />{heroCopy.benefits[0]}</li><li><Droplets aria-hidden="true" />{heroCopy.benefits[1]}</li><li><Leaf aria-hidden="true" />{heroCopy.benefits[2]}</li>
          </ul>
          <div className="ritual-hero__actions"><Link className="button ritual-hero__primary" to={heroCopy.href}>Explore {heroCopy.shortName}</Link><a className="ritual-hero__secondary" href="#collection">Shop all rituals</a></div>
          <p className="ritual-hero__assurance"><ShieldCheck aria-hidden="true" /> Official GYAMI Global product</p>
        </div>
      </div>
    </section></>
  );
}
