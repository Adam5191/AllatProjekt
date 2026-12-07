import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiFetch, getAuth, mediaUrl } from '../api';
import './AnimalDetail.css';

const statusLabels = {
  sale: 'Eladó',
  sold: 'Elkelt',
};

function formatAge(birthMonth) {
  if (!birthMonth) return 'Nincs megadva';
  const [year, month] = birthMonth.split('-').map(Number);
  if (!year || !month) return 'Nincs megadva';

  const now = new Date();
  const monthsOld = (now.getFullYear() - year) * 12 + now.getMonth() + 1 - month;
  if (monthsOld < 0) return 'Nincs megadva';
  if (monthsOld < 12) return monthsOld === 0 ? '1 hónapnál fiatalabb' : `${monthsOld} hónapos`;

  const years = Math.floor(monthsOld / 12);
  const remainingMonths = monthsOld % 12;
  return remainingMonths ? `${years} éves ${remainingMonths} hónapos` : `${years} éves`;
}

function formatDate(value) {
  if (!value) return 'Nincs megadva';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Nincs megadva' : date.toLocaleDateString('hu-HU');
}

function AnimalDetail() {
  const { id } = useParams();
  const location = useLocation();
  const [animal, setAnimal] = useState(null);
  const [error, setError] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [auth, setAuth] = useState(getAuth);
  const [contact, setContact] = useState(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState('');

  useEffect(() => {
    let cancelled = false;

    apiFetch(`/animals/${encodeURIComponent(id)}`)
      .then((result) => {
        if (!cancelled) {
          setAnimal(result.animal);
          setError('');
          setContact(null);
          setContactError('');
          setSelectedPhoto(0);
          setLightboxOpen(false);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setAnimal(null);
          setError(requestError.message || 'Nem sikerült betölteni a hirdetést.');
        }
      });

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setLightboxOpen(false);
      if (event.key === 'ArrowRight' && animal?.photos?.length > 1) {
        setSelectedPhoto((current) => (current + 1) % animal.photos.length);
      }
      if (event.key === 'ArrowLeft' && animal?.photos?.length > 1) {
        setSelectedPhoto((current) => (current - 1 + animal.photos.length) % animal.photos.length);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [animal, lightboxOpen]);

  useEffect(() => {
    const syncAuth = () => {
      setAuth(getAuth());
      setContact(null);
      setContactError('');
    };
    window.addEventListener('allatborze-auth-change', syncAuth);
    return () => window.removeEventListener('allatborze-auth-change', syncAuth);
  }, []);

  async function revealContact() {
    if (!auth?.token || !animal || animal.listingType === 'sold') return;
    setContactLoading(true);
    setContactError('');
    try {
      const result = await apiFetch(`/animals/${encodeURIComponent(id)}/contact`, { auth: true });
      setContact(result);
    } catch (requestError) {
      setContactError(requestError.message || 'Nem sikerült lekérni a kapcsolatfelvételi adatokat.');
    } finally {
      setContactLoading(false);
    }
  }

  if (error || !animal) {
    return (
      <main className="animal-detail-page">
        <section className="animal-detail-message animal-detail-error" role="alert">
          <h1>A hirdetés nem érhető el</h1>
          <p>{error || 'A keresett hirdetés nem található.'}</p>
          <Link to="/animals">Vissza a hirdetésekhez</Link>
        </section>
      </main>
    );
  }

  const photos = Array.isArray(animal.photos) ? animal.photos : [];
  const currentPhoto = photos[selectedPhoto] ? mediaUrl(photos[selectedPhoto]) : '/images/no-photo.svg';
  const isFree = Number(animal.price ?? animal.ar) === 0;
  const price = Number(animal.price ?? animal.ar);
  const backPath = '/animals';

  return (
    <main className="animal-detail-page">
      <Link className="animal-detail-back" to={backPath}> Vissza a hirdetésekhez</Link>
      <article className="animal-detail-card">
        <section className="animal-detail-gallery" aria-label={`${animal.name || animal.allatnev} képei`}>
          <div className="animal-detail-main-photo">
            <button className="animal-detail-photo-open" type="button" onClick={() => setLightboxOpen(true)} aria-label="Kép megnyitása nagy méretben">
              <img
                src={currentPhoto}
                alt={`${animal.name || animal.allatnev} - kép ${selectedPhoto + 1}`}
                onError={(event) => {
                  if (!event.currentTarget.src.endsWith('/images/no-photo.svg')) {
                    event.currentTarget.src = '/images/no-photo.svg';
                  }
                }}
              />
              <span className="animal-detail-zoom-hint">Kattints a nagyításhoz</span>
            </button>
            <span className={`animal-detail-status ${animal.listingType === 'sold' ? 'is-sold' : ''}`}>
              {statusLabels[animal.listingType] || 'Hirdetés'}
            </span>
          </div>
          {photos.length > 1 && (
            <div className="animal-detail-thumbnails" aria-label="Kép kiválasztása">
              {photos.map((photo, index) => (
                <button
                  className={index === selectedPhoto ? 'is-selected' : ''}
                  type="button"
                  key={`${photo}-${index}`}
                  onClick={() => setSelectedPhoto(index)}
                  aria-label={`${index + 1}. kép megjelenítése`}
                  aria-pressed={index === selectedPhoto}
                >
                  <img src={mediaUrl(photo)} alt="" />
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="animal-detail-content">
          <p className="animals-eyebrow">ÁLLATBÖRZE - HIRDETÉS ADATLAP</p>
          <h1>{animal.name || animal.allatnev || 'Névtelen állat'}</h1>
          <p className="animal-detail-subtitle">{animal.species || animal.leiras?.osztaly || 'Állat'}{(animal.breed || animal.leiras?.faj) ? ` - ${animal.breed || animal.leiras?.faj}` : ''}</p>
          <p className="animal-detail-price">
            {isFree ? 'Ingyen elvihető' : `${Number.isFinite(price) ? price.toLocaleString('hu-HU') : 'Érdeklődj'}${Number.isFinite(price) ? ' Ft' : ''}`}
          </p>

          <section className="animal-detail-section">
            <h2>Az állatról</h2>
            <dl className="animal-detail-facts">
              <div><dt>Faj</dt><dd>{animal.species || animal.leiras?.osztaly || 'Nincs megadva'}</dd></div>
              <div><dt>Fajta</dt><dd>{animal.breed || animal.fajta || animal.leiras?.faj || 'Nincs megadva'}</dd></div>
              <div><dt>Kor</dt><dd>{formatAge(animal.birthMonth)}</dd></div>
              <div><dt>Nem</dt><dd>{{ female: 'Nőstény', male: 'Hím' }[animal.gender] || 'Nincs megadva'}</dd></div>
              <div><dt>Település</dt><dd>{animal.city || animal.telepules || 'Nincs megadva'}</dd></div>
              <div><dt>Feladó</dt><dd>{animal.uploaderName || 'Ismeretlen felhasználó'}</dd></div>
              <div><dt>Hirdetés feladva</dt><dd>{formatDate(animal.createdAt)}</dd></div>
            </dl>
          </section>

          <section className="animal-detail-section">
            <h2>Leírás</h2>
            <p className="animal-detail-description">{animal.description || animal.leiras?.kinezet || 'A hirdető nem adott meg leírást.'}</p>
          </section>

          <section className="animal-detail-contact">
            <h2>Érdeklődnél?</h2>
            {animal.listingType === 'sold' ? (
              <p>Ez a hirdetés már elkelt, ezért a kapcsolatfelvétel nem elérhető.</p>
            ) : !auth?.token ? (
              <><p>A hirdető elérhetőségei bejelentkezés után jelennek meg.</p><Link className="animal-detail-contact-button" to="/login" state={{ from: `${location.pathname}${location.search}` }}>Bejelentkezés a kapcsolatfelvételhez</Link></>
            ) : (
              <>
                {!contact && <button className="animal-detail-contact-button" type="button" onClick={revealContact} disabled={contactLoading}>{contactLoading ? 'Betöltés...' : 'Kapcsolatfelvételi adatok megjelenítése'}</button>}
                {contact?.contactMethod === 'phone' && contact.phone && <a className="animal-detail-contact-button" href={`tel:${contact.phone}`}> {contact.phone}</a>}
                {contact?.contactMethod === 'email' && contact.email && <a className="animal-detail-contact-button" href={`mailto:${contact.email}`}> E-mail írása</a>}
                {contact && !contact.phone && !contact.email && <p>A hirdető nem adott meg elérhetőséget.</p>}
                {contactError && <p className="animal-detail-contact-error" role="alert">{contactError}</p>}
              </>
            )}
            <small>Az elérhetőséget csak bejelentkezett felhasználók kérhetik le.</small>
          </section>
        </div>
      </article>
      {lightboxOpen && (
        <div className="animal-lightbox" role="dialog" aria-modal="true" aria-label="Állatfotó nagy nézetben" onClick={() => setLightboxOpen(false)}>
          <button className="animal-lightbox-close" type="button" onClick={() => setLightboxOpen(false)} aria-label="Bezárás">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          {photos.length > 1 && <button className="animal-lightbox-arrow previous" type="button" onClick={(event) => { event.stopPropagation(); setSelectedPhoto((selectedPhoto - 1 + photos.length) % photos.length); }} aria-label="Előző kép">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
          </button>}
          <img
            className="animal-lightbox-image"
            src={currentPhoto}
            alt={`${animal.name || animal.allatnev} - kép ${selectedPhoto + 1}`}
            onClick={(event) => event.stopPropagation()}
          />
          {photos.length > 1 && <button className="animal-lightbox-arrow next" type="button" onClick={(event) => { event.stopPropagation(); setSelectedPhoto((selectedPhoto + 1) % photos.length); }} aria-label="Következő kép">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
          </button>}
          <span className="animal-lightbox-count">{selectedPhoto + 1} / {photos.length || 1}</span>
        </div>
      )}
    </main>
  );
}

export default AnimalDetail;
