import { Link } from 'react-router-dom';
import { formatMoney } from '../lib/format';
import type { Product } from '../types/shopify';

type ProductCardProps = {
  product: Product;
};

function getStartingPrice(product: Product) {
  const availableVariants = product.variants.filter((variant) => variant.availableForSale);
  const variants = availableVariants.length ? availableVariants : product.variants;
  const cheapest = variants.reduce((currentCheapest, variant) => {
    if (!currentCheapest) return variant;
    return Number(variant.price.amount) < Number(currentCheapest.price.amount) ? variant : currentCheapest;
  }, variants[0]);

  return cheapest?.price;
}

export function ProductCard({ product }: ProductCardProps) {
  const productImage = product.featuredImage ?? product.images[0];
  const startingPrice = getStartingPrice(product);
  const hasAvailableVariant = product.variants.some((variant) => variant.availableForSale);

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        {productImage ? (
          <img src={productImage.url} alt={productImage.altText || product.title} className="product-image" />
        ) : (
          <div className="product-image placeholder">No image</div>
        )}
      </div>

      <div className="product-content">
        <div>
          <h2>{product.title}</h2>
          <p className="product-description">{product.description || 'No description added in Shopify yet.'}</p>
        </div>

        {startingPrice ? <p className="price">From {formatMoney(startingPrice)}</p> : <p className="price muted">No price found</p>}

        <div className="product-meta-list">
          <span>{product.variants.length} options</span>
          <span>{hasAvailableVariant ? 'Available' : 'Out of stock'}</span>
        </div>

        <Link className={`primary-button ${!hasAvailableVariant ? 'disabled-link' : ''}`} to={`/album/${product.handle}`}>
          Start designing
        </Link>
      </div>
    </article>
  );
}
