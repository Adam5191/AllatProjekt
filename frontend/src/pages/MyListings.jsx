import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, getAuth, mediaUrl } from '../api';
import './MyListings.css';

const statusLabels = {
  sale: 'Eladó',
  sold: 'Eladva',
};

function MyListings() {
  const [auth] = useState(getAuth);
  const [animals, setAnimals] = useState([]);
  const [loadedToken, setLoadedToken] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (!auth?.token) return undefined;

    let cancelled = false;
    apiFetch('/animals/mine', { auth: true })
      .then((result) => {
        if (!cancelled) {
          setAnimals(result.animals || []);
          setError('');
          setLoadedToken(auth.token);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setLoadedToken(auth.token);
        }
      });

    return () => { cancelled = true; };
  }, [auth?.token]);

  const loading = Boolean(auth?.token) && loadedToken !== auth.token;

  async function changeStatus(animal) {
    const listingType = animal.listingType === 'sold' ? 'sale' : 'sold';
    setBusyId(animal._id);
    setError('');
    try {
      const result = await apiFetch(`/animals/${animal._id}/status`, {
        method: 'PATCH',
        body: { listingType },
        auth: true,
      });
      setAnimals((current) => current.map((item) => item._id === animal._id ? result.animal : item));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  async function deleteListing(animal) {
    if (!window.confirm(`Biztosan törlöd ezt a hirdetést: ${animal.name}?`)) return;
    setBusyId(animal._id);
    setError('');
    try {
      await apiFetch(`/animals/${animal._id}`, { method: 'DELETE', auth: true });
      setAnimals((current) => current.filter((item) => item._id !== animal._id));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  if (!auth?.token) {
    return (
      <main className="my-listings-page">
        <section className="my-listings-empty">
          <h1>Hirdetéseim</h1>
          <p>A saját hirdetéseid kezeléséhez jelentkezz be.</p>
          <Link to="/login">Bejelentkezés</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="my-listings-page">
      <header className="my-listings-heading">
        <div><p className="animals-eyebrow">FIÓK - KEZELÉS</p><h1>Hirdetéseim</h1><p>Itt csak a saját hirdetéseidet módosíthatod vagy törölheted.</p></div>
        <Link to="/upload">+ Új hirdetés</Link>
      </header>
      {error && <p className="my-listings-error" role="alert">{error}</p>}
      {loading ? <p className="my-listings-message">Hirdetések betöltése...</p> : (
        !animals.length && !error && <p className="my-listings-message">Még nincs saját hirdetésed. <Link to="/upload">Adj fel egyet.</Link></p>
      )}
      {!loading && <section className="my-listings-grid" aria-label="Saját hirdetések">
        {animals.map((animal) => (
          <article className={`my-listing-card ${animal.listingType === 'sold' ? 'is-sold' : ''}`} key={animal._id}>
            {animal.photos?.[0] ? <img src={mediaUrl(animal.photos[0])} alt={animal.name} /> : <img src="/images/no-photo.svg" alt="Nincs feltöltött kép" />}
            <div className="my-listing-content">
              <span className="animals-badge">{statusLabels[animal.listingType] || 'Hirdetés'}</span>
              <h2>{animal.name}</h2>
              <p>{animal.species}{animal.breed ? ` - ${animal.breed}` : ''}</p>
              <p>{animal.city}</p>
              <div className="my-listing-actions">
                <Link to={`/upload/${animal._id}`} className="my-listing-status">Módosít</Link>
                <Link to={`/animals/${animal._id}`} className="my-listing-status">Részletek</Link>
                <button type="button" className="my-listing-status" onClick={() => changeStatus(animal)} disabled={busyId === animal._id}>
                  {busyId === animal._id ? 'Mentés...' : animal.listingType === 'sold' ? ' Újra eladóként' : ' Eladva jelölése'}
                </button>
                <button type="button" className="my-listing-delete" onClick={() => deleteListing(animal)} disabled={busyId === animal._id}>
                  Törlés
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>}
    </main>
  );
}

export default MyListings;
