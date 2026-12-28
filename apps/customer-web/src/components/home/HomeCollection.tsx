import { ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Product } from '../../api/types';
import { useAddProduct } from '../../features/cart/useAddProduct';
import { useProducts } from '../../features/catalogue/hooks';
import { discountPercentage, formatMoney } from '../ui/format';

const HOME_LIMIT = 12;

/** Wording and framing for the opening range. Every other product uses its own details. */
const launchRange = [
  { slug: 'vitamin-c-facewash', name: 'Vitamin C Facewash', family: 'Daily radiance ritual', image: '/media/gyami-vitamin-c-card.png', position: 'portrait', price: '₹199', mrp: '₹249' },
  { slug: 'charcoal-facewash', name: 'Charcoal Facewash', family: 'Deep cleansing ritual', image: '/media/gyami-charcoal-card.png', position: 'portrait', price: '₹199', mrp: '₹249' },
  { slug: 'haldi-chandan-facewash', name: 'Haldi Chandan Facewash', family: 'Ayurvedic-inspired ritual', image: '/media/gyami-haldi-card.png', position: 'portrait', price: '₹199', mrp: '₹249' },
  { slug: 'gold-kesar-facewash', name: 'Gold Kesar Facewash', family: 'Saffron radiance ritual', image: '/media/gyami-gold-kesar-card.png', position: 'portrait', price: '₹199', mrp: '₹249' },
  { slug: 'facewash-trio-combo', name: 'Facewash Trio Combo', family: 'Complete cleansing collection', image: '/media/gyami-facewash-trio-combo-premium.png', position: 'combo', price: '₹549', mrp: '₹747' },
  { slug: 'detergent-liquid', name: 'Detergent Liquid', family: 'Premium home care', image: '/media/gyami-detergent-liquid-premium.png', position: 'detergent', price: '₹299', mrp: '₹399' },
];

interface CardFace {
  slug: string;
  name: string;
  family: string;
  image?: string;
  position: string;
  price: string;
  mrp?: string;
  offer?: string;
}

function cardFace(product: Product): CardFace {
  const launch = launchRange.find((item) => item.slug === product.slug);
  const discount = discountPercentage(product.price, product.mrp);
  return {
    slug: product.slug,
    name: product.name,
    family: launch?.family ?? product.categoryName,
    image: product.images[0] ?? launch?.image,
    position: launch?.position ?? 'portrait',
    price: product.price.amount > 0 ? formatMoney(product.price) : 'Price to be announced',
    mrp: product.mrp && product.mrp.amount > product.price.amount ? formatMoney(product.mrp) : undefined,
    offer: launch || !discount ? undefined : `${discount}% off`,
  };
}

function CardLink({ face, to, soldOut = false }: { face: CardFace; to: string; soldOut?: boolean }) {
  return (
    <Link className="gyami-product-card__link" aria-label={`View ${face.name}`} to={to}>
      <div className={`gyami-product-image gyami-product-image--${face.position}`}>
        {face.image ? <img src={face.image} alt="" loading="lazy" decoding="async" /> : <span className="product-image-empty">No image</span>}
        {face.slug === 'facewash-trio-combo' && <span className="gyami-combo-badge"><small>3 essentials</small><strong>Trio Combo</strong></span>}
        <span className="gyami-product-glow" aria-hidden="true" />
        {soldOut && <span className="gyami-stock-pill">Out of stock</span>}
      </div>
      <div className="gyami-product-info">
        <div>
          <p>{face.family}</p>
          <h3>{face.name}</h3>
          <div className="gyami-product-price"><strong>{face.price}</strong>{face.mrp && <><del>{face.mrp}</del> <span>{face.offer ?? 'Launch offer'}</span></>}</div>
        </div>
      </div>
    </Link>
  );
}

function HomeProductCard({ product }: { product: Product }) {
  const { add, notice, isPending, isError } = useAddProduct(product);
  const soldOut = product.stockStatus === 'OUT_OF_STOCK' || product.availableQuantity < 1;
  const to = `/products/${product.id}`;
  return (
    <article className="gyami-product-card">
      <CardLink face={cardFace(product)} to={to} soldOut={soldOut} />
      <div className="gyami-card-buy">
        {soldOut
          ? <Link className="gyami-card-button gyami-card-button--quiet" to={to} aria-label={`View details of ${product.name}`}>View details</Link>
          : <button className="gyami-card-button" type="button" disabled={isPending} aria-label={`Add ${product.name} to cart`} onClick={() => void add()}><ShoppingBag aria-hidden="true" /> {isPending ? 'Adding…' : 'Add to cart'}</button>}
        {notice && <p className={isError ? 'product-notice form-error' : 'product-notice'} role="status">{notice}</p>}
      </div>
    </article>
  );
}

/**
 * The newest published products, so anything added in the admin shows up here.
 * The opening range stands in while the store server is starting or unreachable.
 */
export function HomeCollection() {
  const catalogue = useProducts({ sort: 'NEWEST', limit: HOME_LIMIT });
  const items = catalogue.data?.items ?? [];
  return (
    <div className="gyami-product-grid" aria-label="GYAMI products">
      {items.length > 0
        ? items.map((product) => <HomeProductCard key={product.slug} product={product} />)
        : launchRange.map((face) => <article className="gyami-product-card" key={face.slug}><CardLink face={face} to="/products" /></article>)}
    </div>
  );
}
