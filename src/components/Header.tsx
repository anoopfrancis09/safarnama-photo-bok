import { Link, NavLink } from 'react-router-dom';
import { useCart } from '../context/CartContext';

export function Header() {
  const { cart } = useCart();

  return (
    <header className="site-header">
      <Link to="/" className="brand">
        <span className="brand-mark">S</span>
        <span>
          <strong>Safarnama Books</strong>
          <small>Custom photo albums</small>
        </span>
      </Link>

      <nav className="nav-links">
        <NavLink to="/">Products</NavLink>
        <NavLink to="/cart" className="cart-link">
          Cart
          {cart?.totalQuantity ? <span className="cart-badge">{cart.totalQuantity}</span> : null}
        </NavLink>
      </nav>
    </header>
  );
}
