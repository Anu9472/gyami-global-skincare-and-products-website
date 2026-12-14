import { useEffect, useState } from 'react';
import { ArrowRight, Droplets, Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import ritualImage from '../../assets/gyami/skincare-ritual-hero-modest.jpg';

type Ingredient = { src: string; alt: string; spot: 'front-left' | 'front-right' | 'back-left' | 'back-right'; flip?: boolean };

type Ritual = {
  name: string;
  shortName: string;
  eyebrow: string;
  promise: string;
  description: string;
  benefits: readonly string[];
  image: string;
  cutout: string;
  ingredients: readonly Ingredient[];
  scene: string;
  href: string;
  tone: string;
};

const rituals: readonly Ritual[] = [
  { name: 'Vitamin C Facewash', shortName: 'Vitamin C', eyebrow: 'Daily radiance ritual', promise: 'Fresh clarity. Naturally luminous skin.', description: 'A bright, refreshing cleanse with vitamin C, orange extract and aloe vera for a comfortable everyday ritual.', benefits: ['Bright-looking skin', 'Fresh daily cleanse', 'Aloe comfort'], image: '/media/gyami-vitamin-c-card.png', cutout: '/media/hero-float/vitamin-c.webp', ingredients: [{ src: '/media/hero-float/orange-half.webp', alt: 'Fresh orange', spot: 'front-left' }, { src: '/media/hero-float/orange-half.webp', alt: '', spot: 'back-right', flip: true }], scene: '/media/gyami-vitamin-c-card.png', href: '/products/vitamin-c-facewash', tone: 'citrus' },
  { name: 'Charcoal Facewash', shortName: 'Charcoal', eyebrow: 'Deep-cleansing ritual', promise: 'A clean reset for busy, urban skin.', description: 'Activated charcoal, neem and aloe vera come together in a balanced cleanse designed for everyday freshness.', benefits: ['Deep cleanse', 'Oil-control care', 'Fresh finish'], image: '/media/gyami-charcoal-card.png', cutout: '/media/hero-float/charcoal.webp', ingredients: [{ src: '/media/hero-float/charcoal-pieces.webp', alt: 'Activated charcoal', spot: 'back-right' }], scene: '/media/gyami-charcoal-card.png', href: '/products/charcoal-facewash', tone: 'charcoal' },
  { name: 'Haldi Chandan Papaya Facewash', shortName: 'Haldi · Chandan', eyebrow: 'Ayurvedic-inspired ritual', promise: 'Tradition, refined for a modern glow.', description: 'Turmeric, sandalwood and papaya-inspired care create a gentle cleansing ritual rooted in familiar botanicals.', benefits: ['Radiance care', 'Smooth-feeling skin', 'Botanical cleanse'], image: '/media/gyami-haldi-card.png', cutout: '/media/hero-float/haldi.webp', ingredients: [{ src: '/media/hero-float/sandalwood.webp', alt: 'Sandalwood (chandan)', spot: 'back-left' }, { src: '/media/hero-float/turmeric-bowl.webp', alt: 'Turmeric (haldi)', spot: 'front-right' }], scene: '/media/gyami-haldi-card.png', href: '/products/haldi-chandan-facewash', tone: 'haldi' },
  { name: 'Gold Kesar Facewash', shortName: 'Gold Kesar', eyebrow: 'Saffron radiance ritual', promise: 'A refined cleanse with a golden touch.', description: 'A premium saffron-inspired daily cleanser presented in GYAMI’s signature royal-purple and champagne-gold design.', benefits: ['Saffron-inspired care', 'Daily radiance', 'Premium ritual'], image: '/media/gyami-gold-kesar-card.png', cutout: '/media/hero-float/gold-kesar.webp', ingredients: [{ src: '/media/hero-float/saffron-flower.webp', alt: 'Saffron (kesar) flower', spot: 'front-left' }, { src: '/media/hero-float/saffron-petal.webp', alt: '', spot: 'back-right' }], scene: '/media/gyami-gold-kesar-card.png', href: '/products/gold-kesar-facewash', tone: 'kesar' },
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
  const cutout = 'cutout' in visual ? visual.cutout : '';
  const ingredients = 'ingredients' in visual ? visual.ingredients : [];
  const ingredientImages = ingredients.map((item, index) => <img key={`${visual.tone}-${index}`} className={`float-stage__ingredient float-stage__ingredient--${item.spot} float-stage__ingredient--${item.src.split('/').pop()?.replace('.webp', '')}${item.flip ? ' is-flipped' : ''}`} src={item.src} alt={item.alt} aria-hidden={item.alt ? undefined : true} decoding="async" />);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % totalSlides), 5000);
    return () => window.clearInterval(timer);
  }, [totalSlides]);

  return (<>
    <section className={`mobile-ritual mobile-ritual--${visual.tone}`} aria-labelledby="mobile-ritual-title">
      <div className="mobile-ritual__heading">
        <span className="mobile-ritual__badge">GYAMI skincare</span>
        <p className="mobile-ritual__eyebrow">{heroCopy.eyebrow}</p>
        <h1 id="mobile-ritual-title">{heroCopy.promise}</h1>
        <span className="mobile-ritual__rule" aria-hidden="true" />
        <p className="mobile-ritual__description">{heroCopy.description}</p>
      </div>
      {isLifestyle ? (
        <div className="mobile-ritual__visual mobile-ritual__visual--portrait">
          <img key={visual.image} src={visual.image} alt={visual.name} decoding="async" />
          <span className="mobile-ritual__caption">{visual.shortName}</span>
        </div>
      ) : (
        <div className="float-stage float-stage--mobile" aria-live="polite">
          <span className="float-stage__glow" aria-hidden="true" />
          <span className="float-stage__ring" aria-hidden="true" />
          <span className="float-stage__shadow" aria-hidden="true" />
          {ingredientImages}
          <img className="float-stage__bottle" key={cutout} src={cutout} alt={visual.name} decoding="async" />
          <span className="float-stage__label"><small>Featured ritual</small><strong>{visual.shortName}</strong></span>
        </div>
      )}
      <div className="mobile-ritual__footer">
        <ul className="mobile-ritual__benefits" aria-label="Charcoal facewash benefits"><li><Sparkles />{heroCopy.benefits[0]}</li><li><Droplets />{heroCopy.benefits[1]}</li><li><Leaf />{heroCopy.benefits[2]}</li></ul>
        <Link className="mobile-ritual__cta" to={heroCopy.href}>Explore {heroCopy.shortName}<ArrowRight size={19} /></Link>
        <div className="mobile-ritual__pagination" aria-label="Choose hero image">{visualSlides.map((slide, index) => <button key={slide.tone} type="button" aria-label={`Show ${slide.shortName}`} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)} />)}</div>
      </div>
    </section>
    <section className={`ritual-hero ritual-hero--${visual.tone} ${isLifestyle ? 'ritual-hero--lifestyle-slide' : 'ritual-hero--float-slide'}`} aria-labelledby="ritual-hero-title">
      <div className="ritual-hero__photography" aria-hidden="true">{isLifestyle && <img key={visual.image} src={visual.image} alt="" fetchPriority="high" decoding="async" />}<div className="ritual-hero__photo-wash" /><div className="ritual-hero__botanicals"><span /><span /><span /></div></div>
      {!isLifestyle && <div className="float-stage float-stage--desktop" aria-live="polite">
        <span className="float-stage__glow" aria-hidden="true" />
        <span className="float-stage__ring" aria-hidden="true" />
        <span className="float-stage__shadow" aria-hidden="true" />
        {ingredientImages}
          <img className="float-stage__bottle" key={cutout} src={cutout} alt={visual.name} decoding="async" />
        <span className="float-stage__label"><small>Featured ritual</small><strong>{visual.shortName}</strong></span>
      </div>}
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
