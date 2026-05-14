import { useEffect, useState } from 'react';
import { ProductCard } from '../components/ProductCard';
import { getProducts } from '../lib/shopify';
import type { Product } from '../types/shopify';

export function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadProducts() {
      try {
        setIsLoading(true);
        setError(null);
        const nextProducts = await getProducts();
        setProducts(nextProducts);
      } catch (error) {
        console.error(error);
        setError(error instanceof Error ? error.message : 'Unable to load products.');
      } finally {
        setIsLoading(false);
      }
    }

    void loadProducts();
  }, []);

  return (
    <main>
      <section className="hero">
        <div>
          <p className="eyebrow">Headless Shopify + Vercel ready</p>
          <h1>Create and order custom photo albums</h1>
          <p>
            Browse Shopify album products, start a guided design flow, then send the finished custom album to
            Shopify cart and checkout.
          </p>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <h2>Albums</h2>
          <p>Select an album to choose options, upload images, design the cover and preview spreads.</p>
        </div>
      </section>

      {isLoading ? <p className="state-card">Loading products...</p> : null}
      {error ? <p className="state-card error">{error}</p> : null}

      {!isLoading && !error && !products.length ? (
        <div className="state-card">
          <h2>No products found</h2>
          <p>
            Check that your Shopify products are active and published to the Headless sales channel.
          </p>
        </div>
      ) : null}

      <div className="product-grid">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </main>
  );
}
