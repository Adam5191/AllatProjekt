import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearAuth, getAuth } from '../api';
import './Nav.css';

const Nav = () => {
  const navigate = useNavigate();
  const [auth, setAuth] = useState(getAuth);

  const handleLogout = () => {
    clearAuth();
    navigate('/');
  };

  useEffect(() => {
    const updateAuth = () => setAuth(getAuth());
    window.addEventListener('allatborze-auth-change', updateAuth);
    return () => window.removeEventListener('allatborze-auth-change', updateAuth);
  }, []);

  return (
    <>
      <div className="nav-felso-sav">
        <span> info@allatborze.hu</span>
        <span> +36 30 123 4567</span>
        <div>
          {auth?.user ? <><Link to="/account">Szia, {auth.user.name}!</Link><button type="button" onClick={handleLogout}>Kilépés</button></> : <><Link to="/login">Belépés</Link><Link to="/register">Regisztráció</Link></>}
        </div>
      </div>
      <header className="nav-kontener">
        <Link className="nav-logo" to="/">🐾 Állatbörze</Link>
        <nav aria-label="Fő navigáció">
          <Link to="/">Főoldal</Link>
          <Link to="/animals">Eladó állatok</Link>
          <Link to="/favorites">Kedvencek</Link>
        </nav>
        <div className="nav-muveletek">
          {auth?.user ? <><Link className="nav-bejelentkezes" to="/my-listings">Hirdetéseim</Link><Link className="nav-bejelentkezes" to="/account">Fiókom</Link><button className="nav-bejelentkezes" type="button" onClick={handleLogout}>Kilépés</button></> : <><Link className="nav-bejelentkezes" to="/login">Bejelentkezés</Link><Link className="nav-regisztracio" to="/register">Regisztráció</Link></>}
          <Link className="nav-feltoltes" to="/upload">+ Állat feltöltése</Link>
        </div>
      </header>
    </>
  );
};

export default Nav;