import { useState } from 'react';
import { useCart } from '../context/CartContext';
import { formatMoney } from '../lib/format';
import type { CartLine } from '../types/shopify';

type CartLineItemProps = {
  line: CartLine;
};

export function CartLineItem({ line }: CartLineItemProps) {
  const { updateQuantity, removeLine, isCartLoading } = useCart();
  const designAttributes = line.attributes.filter((attribute) =>
    ['designId', 'coverTitle', 'albumOption', 'uploadedImages', 'pagesDesigned'].includes(attribute.key)
  );
  const [localQuantity, setLocalQuantity] = useState(line.quantity);

  async function handleQuantityBlur() {
    const safeQuantity = Math.max(1, localQuantity || 1);
    setLocalQuantity(safeQuantity);

    if (safeQuantity !== line.quantity) {
      await updateQuantity(line.id, safeQuantity);
    }
  }

  return (
    <div className="cart-line">
      {line.merchandise.product.featuredImage ? (
        <img
          src={line.merchandise.product.featuredImage.url}
          alt={line.merchandise.product.featuredImage.altText || line.merchandise.product.title}
          className="cart-line-image"
        />
      ) : (
        <div className="cart-line-image placeholder">No image</div>
      )}

      <div className="cart-line-main">
        <h3>{line.merchandise.product.title}</h3>
        <p>{line.merchandise.title}</p>
        <p className="muted">Each: {formatMoney(line.cost.amountPerQuantity)}</p>
        {designAttributes.length ? (
          <dl className="cart-attributes">
            {designAttributes.map((attribute) => (
              <div key={attribute.key}>
                <dt>{attribute.key}</dt>
                <dd>{attribute.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <label className="cart-qty">
        <span>Qty</span>
        <input
          type="number"
          min="1"
          value={localQuantity}
          onChange={(event) => setLocalQuantity(Math.max(1, Number(event.target.value) || 1))}
          onBlur={handleQuantityBlur}
          disabled={isCartLoading}
        />
      </label>

      <div className="cart-line-total">
        <strong>{formatMoney(line.cost.totalAmount)}</strong>
        <button className="text-button" onClick={() => removeLine(line.id)} disabled={isCartLoading}>
          Remove
        </button>
      </div>
    </div>
  );
}
