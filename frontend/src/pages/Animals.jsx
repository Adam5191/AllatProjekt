// Public listings page: reads the animal search endpoint and supports the existing navigation links.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api';
import LikeButton from '../components/LikeButton';
import './Animals.css';

function formatAge(birthMonth) {
  if (!birthMonth) return 'Kor nincs megadva';
  const [year, month] = birthMonth.split('-').map(Number);
  if (!year || !month) return 'Kor nincs megadva';

  const now = new Date();
  const monthsOld = (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month;
  if (monthsOld < 0) return 'Kor nincs megadva';
  if (monthsOld < 12) return monthsOld === 0 ? '1 hónapnál fiatalabb' : `${monthsOld} hónapos`;

  const years = Math.floor(monthsOld / 12);
  const remainingMonths = monthsOld % 12;
  return remainingMonths ? `${years} éves ${remainingMonths} hónapos` : `${years} éves`;
}

const Animals = () => {
  const location = useLocation();
  const [animals, setAnimals] = useState([]);
  const [loadedSearch, setLoadedSearch] = useState(null);
  const [error, setError] = useState('');
  const queryParams = new URLSearchParams(location.search);
  const loading = loadedSearch !== location.search;

  useEffect(() => {
    const search = location.search;
    const params = new URLSearchParams(search);
    params.delete('listingType');
    let cancelled = false;

    apiFetch(`/animals${params.size ? `?${params}` : ''}`)
      .then((result) => {
        if (cancelled) return;
        setAnimals((result.animals || []).filter((animal) => animal.listingType !== 'sold'));
        setError('');
        setLoadedSearch(search);
      })
      .catch((requestError) => {
        if (cancelled) return;
        setAnimals([]);
        setError(requestError.message);
        setLoadedSearch(search);
      });

    return () => { cancelled = true; };
  }, [location.search]);

  return (
    <main className="animals-page">
      <header className="animals-heading"><div><p className="animals-eyebrow">ÁLLATBÖRZE - HIRDETÉSEK</p><h1>Eladó állatok</h1></div><Link to="/upload">+ Hirdetés feladása</Link></header>
      <form className="animals-search" action="/animals" method="get">
        <label>Állatfajta<select name="species" defaultValue={queryParams.get('species') || queryParams.get('fajta') || ''}><option value="">Minden faj</option><option value="kutya">Kutya</option><option value="macska">Macska</option><option value="madar">Madár</option><option value="ragcsalo">Rágcsáló</option><option value="hullo">Hüllő</option><option value="egyeb">Egyéb</option></select></label>
        <label>Település<input name="city" defaultValue={queryParams.get('city') || queryParams.get('hely') || ''} placeholder="Város" /></label>
        <fieldset className="animals-price-options">
          <legend>Ár</legend>
          <label><input type="radio" name="priceType" value="free" defaultChecked={queryParams.get('priceType') === 'free'} onChange={(event) => { if (event.target.checked) event.currentTarget.form.elements.maxPrice.disabled = true; }} />Ingyenes</label>
          <label><input type="radio" name="priceType" value="paid" defaultChecked={queryParams.get('priceType') === 'paid'} onChange={(event) => { if (event.target.checked) event.currentTarget.form.elements.maxPrice.disabled = false; }} />Pénzbe kerül</label>
        </fieldset>
        <label className="animals-max-price">Max ár (Ft)<input name="maxPrice" type="number" min="0" step="1" defaultValue={queryParams.get('maxPrice') || ''} placeholder="Nincs maximum" disabled={queryParams.get('priceType') === 'free'} /></label>
        <div className="animals-search-actions">
          <button type="submit">Szűrés</button>
          <a href="/animals">Szűrők törlése</a>
        </div>
      </form>
      {error && <p className="animals-status" role="alert">{error}</p>}
      {loading ? <p className="animals-status">Hirdetések betöltése...</p> : (
        <>
        <p className="animals-results-count" role="status">Találatok: {animals.length}</p>
        <section className="animals-grid" aria-label="Állathirdetések">
          {animals.map((animal) => (
            <article className="animals-card" key={animal._id}>
              <LikeButton
                animalId={animal._id}
                label={animal.name || animal.allatnev || 'Állat'}
                className="animals-kedvenc"
              />
              <Link className="animals-card-link" to={`/animals/${animal._id}`}>
                {animal.photos?.[0]
                  ? <img src={mediaUrl(animal.photos[0])} alt={animal.name || animal.allatnev} />
                  : <img src="/images/no-photo.svg" alt="Nincs feltöltött kép" />}
                <div>
                  <span className={`animals-badge ${animal.listingType === 'sold' ? 'is-sold' : ''}`}>{{ sale: 'Eladó', sold: 'Elkelt' }[animal.listingType] || 'Hirdetés'}</span>
                  <h2>{animal.name || animal.allatnev}</h2>
                  <p>{animal.species || animal.leiras?.osztaly}{animal.breed ? ` - ${animal.breed}` : ''}</p>
                  <p> {animal.city || animal.telepules}</p>
                  <p className="animals-uploader">Feladó: {animal.uploaderName || 'Ismeretlen felhasználó'}</p>
                  <p> Kor: {formatAge(animal.birthMonth)}</p>
                  <p className="animals-description">{animal.description || animal.leiras?.kinezet}</p>
                  <strong>{Number(animal.price ?? animal.ar) === 0 ? 'Ingyen elvihető' : `${Number(animal.price ?? animal.ar).toLocaleString('hu-HU')} Ft`}</strong>
                  <span className="animals-card-cta">Részletes adatlap <span aria-hidden="true"></span></span>
                </div>
              </Link>
            </article>
          ))}
          {!animals.length && !error && <p className="animals-status">Még nincs ilyen hirdetés.</p>}
        </section>
        </>
      )}
    </main>
  );
};

export default Animals;
