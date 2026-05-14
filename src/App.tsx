import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Header } from './components/Header';
import { CartProvider } from './context/CartContext';
import { CartPage } from './pages/CartPage';
import { HomePage } from './pages/HomePage';
import { AlbumBuilderPage } from './pages/AlbumBuilderPage';

export default function App() {
  return (
    <BrowserRouter>
      <CartProvider>
        <div className="app-shell">
          <Header />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/album/:handle" element={<AlbumBuilderPage />} />
            <Route path="/cart" element={<CartPage />} />
          </Routes>
        </div>
      </CartProvider>
    </BrowserRouter>
  );
}
