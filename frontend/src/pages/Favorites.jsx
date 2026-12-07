import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api';
import { getFavorites } from '../favoriteStorage';
import LikeButton from '../components/LikeButton';
import './Favorites.css';

const Favorites = () => {
  const [animals, setAnimals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadFavorites = async () => {
      setLoading(true);
      const ids = getFavorites();
      if (!ids.length) {
        setAnimals([]);
        setLoading(false);
        return;
      }

      const results = await Promise.allSettled(ids.map((id) => apiFetch(`/animals/${id}`)));
      setAnimals(results
        .filter((result) => result.status === 'fulfilled')
        .map((result) => result.value.animal)
        .filter(Boolean));
      setLoading(false);
    };

    loadFavorites();
    window.addEventListener('allatborze-favorites-change', loadFavorites);
    return () => window.removeEventListener('allatborze-favorites-change', loadFavorites);
  }, []);

  return (
    <main className="favorites-page">
      <header className="favorites-heading">
        <div>
          <p className="animals-eyebrow">SZEMÉLYES GYŰJTEMÉNY</p>
          <h1>Kedvenceim</h1>
          <p>A kedvencekhez mentett állathirdetések.</p>
        </div>
      </header>

      {loading ? (
        <p className="favorites-status">Hirdetések betöltése...</p>
      ) : animals.length ? (
        <section className="favorites-grid" aria-label="Kedvelt állathirdetések">
          {animals.map((animal) => (
            <article className="favorites-card" key={animal._id}>
              <LikeButton
                animalId={animal._id}
                label={animal.name || 'Állat'}
                className="favorites-kedvenc"
              />
              <Link className="favorites-card-link" to={`/animals/${animal._id}`}>
                {animal.photos?.[0]
                  ? <img src={mediaUrl(animal.photos[0])} alt={animal.name || 'Állat'} />
                  : <img src="/images/no-photo.svg" alt="Nincs feltöltött kép" />}
                <div className="favorites-card-content">
                  <span className="animals-badge">{animal.listingType === 'sold' ? 'Elkelt' : 'Eladó'}</span>
                  <h2>{animal.name || 'Névtelen állat'}</h2>
                  <p>{animal.city || 'Helyszín nincs megadva'}</p>
                  <p>{animal.species || 'Faj nincs megadva'}{animal.breed ? ` - ${animal.breed}` : ''}</p>
                  <strong>{Number(animal.price ?? animal.ar) === 0 ? 'Ingyen elvihető' : `${Number(animal.price ?? animal.ar).toLocaleString('hu-HU')} Ft`}</strong>
                  <span className="favorites-card-cta">Részletes adatlap</span>
                </div>
              </Link>
            </article>
          ))}
        </section>
      ) : (
        <section className="favorites-empty">
          <h2>Még nincs kedvenc hirdetés</h2>
          <p>Böngéssz az állatok között, és kattints a szív ikonra a mentéshez.</p>
          <Link to="/animals">Állatok böngészése</Link>
        </section>
      )}
    </main>
  );
};

export default Favorites;
