import { Link } from 'react-router-dom';
import { CartLineItem } from '../components/CartLineItem';
import { useCart } from '../context/CartContext';
import { formatMoney } from '../lib/format';

export function CartPage() {
  const { cart, isCartLoading, cartError } = useCart();
  const lines = cart?.lines ?? [];

  function handleCheckout() {
    if (!cart?.checkoutUrl) return;
    window.location.href = cart.checkoutUrl;
  }

  if (!cart || !lines.length) {
    return (
      <main>
        <div className="state-card large">
          <h1>Your cart is empty</h1>
          <p>Add a photo album from the product list before checkout.</p>
          <Link to="/" className="primary-link">
            Continue shopping
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main>
      <section className="section-heading">
        <div>
          <h1>Your cart</h1>
          <p>Update quantities here. Checkout will redirect to Shopify’s hosted checkout URL.</p>
        </div>
      </section>

      {cartError ? <p className="state-card error">{cartError}</p> : null}

      <div className="cart-layout">
        <section className="cart-items">
          {lines.map((line) => (
            <CartLineItem key={line.id} line={line} />
          ))}
        </section>

        <aside className="cart-summary">
          <h2>Order summary</h2>
          <div className="summary-row">
            <span>Total items</span>
            <strong>{cart.totalQuantity}</strong>
          </div>
          <div className="summary-row">
            <span>Subtotal</span>
            <strong>{formatMoney(cart.cost.subtotalAmount)}</strong>
          </div>
          <div className="summary-row total">
            <span>Total</span>
            <strong>{formatMoney(cart.cost.totalAmount)}</strong>
          </div>

          <button className="primary-button full" onClick={handleCheckout} disabled={isCartLoading}>
            {isCartLoading ? 'Updating...' : 'Checkout with Shopify'}
          </button>

          <Link to="/" className="secondary-link">
            Continue shopping
          </Link>
        </aside>
      </div>
    </main>
  );
}
