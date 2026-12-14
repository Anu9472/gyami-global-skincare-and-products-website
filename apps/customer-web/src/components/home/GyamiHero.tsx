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
  image: string;
  scene: string;
  href: string;
  tone: string;
  ingredient: { image: string; name: string; note: string };
};

const rituals: readonly Ritual[] = [
  { name: 'Vitamin C Facewash', shortName: 'Vitamin C', eyebrow: 'Daily radiance ritual', promise: 'Fresh clarity. Naturally luminous skin.', description: 'A bright, refreshing cleanse with vitamin C, orange extract and aloe vera for a comfortable everyday ritual.', benefits: ['Bright-looking skin', 'Fresh daily cleanse', 'Aloe comfort'], image: '/media/gyami-vitamin-c-card.png', scene: '/media/gyami-vitamin-c-card.png', href: '/products/vitamin-c-facewash', tone: 'citrus', ingredient: { image: '/media/ingredients/orange.webp', name: 'Fresh orange', note: 'with vitamin C & aloe vera' } },
  { name: 'Charcoal Facewash', shortName: 'Charcoal', eyebrow: 'Deep-cleansing ritual', promise: 'A clean reset for busy, urban skin.', description: 'Activated charcoal, neem and aloe vera come together in a balanced cleanse designed for everyday freshness.', benefits: ['Deep cleanse', 'Oil-control care', 'Fresh finish'], image: '/media/gyami-charcoal-card.png', scene: '/media/gyami-charcoal-card.png', href: '/products/charcoal-facewash', tone: 'charcoal', ingredient: { image: '/media/ingredients/charcoal.webp', name: 'Activated charcoal', note: 'with neem & aloe vera' } },
  { name: 'Haldi Chandan Papaya Facewash', shortName: 'Haldi · Chandan', eyebrow: 'Ayurvedic-inspired ritual', promise: 'Tradition, refined for a modern glow.', description: 'Turmeric, sandalwood and papaya-inspired care create a gentle cleansing ritual rooted in familiar botanicals.', benefits: ['Radiance care', 'Smooth-feeling skin', 'Botanical cleanse'], image: '/media/gyami-haldi-card.png', scene: '/media/gyami-haldi-card.png', href: '/products/haldi-chandan-facewash', tone: 'haldi', ingredient: { image: '/media/ingredients/haldi.webp', name: 'Haldi & chandan', note: 'turmeric, sandalwood & papaya' } },
  { name: 'Gold Kesar Facewash', shortName: 'Gold Kesar', eyebrow: 'Saffron radiance ritual', promise: 'A refined cleanse with a golden touch.', description: 'A premium saffron-inspired daily cleanser presented in GYAMI’s signature royal-purple and champagne-gold design.', benefits: ['Saffron-inspired care', 'Daily radiance', 'Premium ritual'], image: '/media/gyami-gold-kesar-card.png', scene: '/media/gyami-gold-kesar-card.png', href: '/products/gold-kesar-facewash', tone: 'kesar', ingredient: { image: '/media/ingredients/kesar.webp', name: 'Kesar (saffron)', note: 'a golden saffron touch' } },
];

const lifestyleCopy = rituals[1]!;

const visualSlides = [
  { name: 'The GYAMI cleansing ritual', shortName: 'The ritual', image: ritualImage, tone: 'lifestyle' },
  ...rituals,
] as const;

function IngredientNote({ ritual, className }: { ritual: Ritual; className: string }) {
  return <span className={className} key={ritual.tone}><img src={ritual.ingredient.image} alt="" width="120" height="120" decoding="async" /><span><small>Key ingredient</small><strong>{ritual.ingredient.name}</strong><em>{ritual.ingredient.note}</em></span></span>;
}

/** Sets the end of the headline (the second sentence, or the last two words) in gold italics. */
function HeroPromise({ text }: { text: string }) {
  const sentence = text.indexOf('. ');
  const words = text.split(' ');
  const [lead, accent] = sentence > 0
    ? [text.slice(0, sentence + 1), text.slice(sentence + 2)]
    : [words.slice(0, -2).join(' '), words.slice(-2).join(' ')];
  return <>{lead} <em className="hero-accent">{accent}</em></>;
}

export function GyamiHero() {
  const [activeSlide, setActiveSlide] = useState(0);
  const totalSlides = visualSlides.length;
  const visual = visualSlides[activeSlide] ?? visualSlides[0];
  const isLifestyle = visual.tone === 'lifestyle';
  // Product slides describe the product shown; the lifestyle slide keeps its original copy.
  const heroCopy = isLifestyle ? lifestyleCopy : (rituals.find((ritual) => ritual.tone === visual.tone) ?? lifestyleCopy);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % totalSlides), 5000);
    return () => window.clearInterval(timer);
  }, [totalSlides]);

  return (<>
    <section className="mobile-ritual" aria-labelledby="mobile-ritual-title">
      <div className="mobile-ritual__heading" key={heroCopy.tone}>
        <span className="mobile-ritual__badge">GYAMI skincare</span>
        <p className="mobile-ritual__eyebrow">{heroCopy.eyebrow}</p>
        <h1 id="mobile-ritual-title"><HeroPromise text={heroCopy.promise} /></h1>
        <span className="mobile-ritual__rule" aria-hidden="true" />
        <p className="mobile-ritual__description">{heroCopy.description}</p>
      </div>
      <div className={`mobile-ritual__visual ${isLifestyle ? 'mobile-ritual__visual--portrait' : ''}`}>
        {!isLifestyle && <img className="mobile-ritual__backdrop" src={visual.image} alt="" aria-hidden="true" decoding="async" />}
        <img className="mobile-ritual__subject" key={visual.image} src={visual.image} alt={visual.name} decoding="async" />
        {isLifestyle ? <span className="mobile-ritual__caption">{visual.shortName}</span> : <IngredientNote ritual={heroCopy} className="mobile-ritual__ingredient" />}
      </div>
      <div className="mobile-ritual__footer">
        <ul className="mobile-ritual__benefits" aria-label={`${heroCopy.name} benefits`}><li><Sparkles />{heroCopy.benefits[0]}</li><li><Droplets />{heroCopy.benefits[1]}</li><li><Leaf />{heroCopy.benefits[2]}</li></ul>
        <Link className="mobile-ritual__cta" to={heroCopy.href}>Explore {heroCopy.shortName}<ArrowRight size={19} /></Link>
        <div className="mobile-ritual__pagination" aria-label="Choose hero image">{visualSlides.map((slide, index) => <button key={slide.tone} type="button" aria-label={`Show ${slide.shortName}`} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)} />)}</div>
      </div>
    </section>
    <section className={`ritual-hero ritual-hero--${visual.tone} ${isLifestyle ? 'ritual-hero--lifestyle-slide' : 'ritual-hero--product-slide'}`} aria-labelledby="ritual-hero-title">
      <div className="ritual-hero__photography" aria-hidden="true">{isLifestyle && <img key={visual.image} src={visual.image} alt="" fetchPriority="high" decoding="async" />}<div className="ritual-hero__photo-wash" /><div className="ritual-hero__botanicals"><span /><span /><span /></div></div>
      {!isLifestyle && <div className={`ritual-hero__featured-product ritual-hero__featured-product--${visual.tone}`} aria-live="polite"><span className="ritual-hero__featured-glow" aria-hidden="true" /><img className="ritual-hero__product-backdrop" src={visual.image} alt="" aria-hidden="true" decoding="async" /><img className="ritual-hero__product-subject" key={visual.image} src={visual.image} alt={visual.name} decoding="async" /></div>}
      {!isLifestyle && <IngredientNote ritual={heroCopy} className="ritual-hero__ingredient" />}
      <div className="shell ritual-hero__layout">
        <div className="ritual-hero__copy" key={heroCopy.tone}>
          <p className="ritual-hero__edition"><span>GYAMI skincare</span><i />Made for your daily ritual</p>
          <p className="ritual-hero__eyebrow">{heroCopy.eyebrow}</p>
          <h1 id="ritual-hero-title"><HeroPromise text={heroCopy.promise} /></h1>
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
