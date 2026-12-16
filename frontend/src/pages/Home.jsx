import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api';
import LikeButton from '../components/LikeButton';
import './Home.css';

const Home = () => {
  const [hirdetesek, setHirdetesek] = useState([]);
  const [hirdetesekBetoltese, setHirdetesekBetoltese] = useState(true);

  useEffect(() => {
    apiFetch('/animals?limit=4')
      .then(({ animals }) => {
        setHirdetesek((animals || [])
          .filter((animal) => animal.listingType !== 'sold')
          .slice(0, 4)
          .map((animal) => ({
          azonosito: animal._id,
          nev: animal.name || animal.allatnev,
          hely: animal.city || animal.telepules,
          fajta: `${animal.species || animal.leiras?.osztaly || ''}${animal.breed ? ` (${animal.breed})` : ''}`,
          kor: animal.birthMonth || '',
          ar: animal.priceType === 'paid' || animal.ar > 0 ? `${Number(animal.price ?? animal.ar).toLocaleString('hu-HU')} Ft` : 'Ingyen elvihető',
          cimke: animal.listingType === 'sold' ? 'Elkelt' : animal.listingType === 'adoption' ? 'Gazdit keres' : 'Eladó',
          kep: mediaUrl(animal.photos?.[0]) || '/images/no-photo.svg',
        })));
      })
      .catch(() => {
        setHirdetesek([]);
      })
      .finally(() => {
        setHirdetesekBetoltese(false);
      });
  }, []);

  return (
    <div className="home-kontener">
      <main>
        <section className="home-hero">
          <div className="home-hero-szoveg">
            <h1>Új családtag vár<span>valahol</span></h1>
            <p>Találj rá a hozzád illő állatra, vagy segíts egy állatnak szerető otthont találni.</p>
            <div className="home-gombok">
              <a className="home-gomb home-gomb-kiemelt home-gomb-kereses" href="/animals"> Állatok keresése</a>
            </div>
          </div>
          <img className="home-hero-kep" src="/images/hero-animals.jpg" alt="Kutya és macska együtt" />
        </section>

        <section className="home-kategoriak" aria-label="Kiemelt lehetőségek">
          <article className="home-kategoria home-kategoria-zold"><div><h2>Eladó állatok</h2><p>Találd meg a családod új kedvencét.</p><a href="/animals">Megnézem </a></div><img src="/images/category-dog.jpg" alt="Kutya" /></article>
          <article className="home-kategoria home-kategoria-barack"><div><h2>Ingyenes állatok</h2><p>Ismerd meg a gazdira váró állatokat.</p><a href="/animals?priceType=free">Megnézem </a></div><img src="/images/macska-kartya.jpg" alt="Macska" /></article>
          <article className="home-kategoria home-kategoria-kek"><div><h2>Hirdetés feladása</h2><p>Segíts egy állatnak új otthont találni.</p><a href="/upload">Új hirdetés </a></div><img src="/images/teknos-kartya.jpg" alt="Teknős" /></article>
        </section>

        <section id="hirdetesek" className="home-hirdetesek">
          <div className="home-szakaszcim"><h2>Kiemelt hirdetések</h2><a href="/animals">Összes hirdetés megtekintése </a></div>
          <div className="home-kartyak">
            {hirdetesek.length ? hirdetesek.map((allat) => (
              <article className="home-kartya" key={allat.azonosito}>
                <div className="home-kephely">
                  <Link className="home-kartya-kep-link" to={allat.azonosito ? `/animals/${allat.azonosito}` : '/animals'} aria-label={`${allat.nev} adatlapjának megnyitása`}>
                    <img src={allat.kep} alt={allat.nev} />
                    <span className="home-cimke">{allat.cimke}</span>
                  </Link>
                  <LikeButton
                    animalId={allat.azonosito || allat.nev}
                    label={allat.nev}
                    className="home-kedvenc"
                  />
                </div>
                <div className="home-kartya-tartalom">
                  <Link className="home-kartya-adatlap-link" to={allat.azonosito ? `/animals/${allat.azonosito}` : '/animals'}>
                    <h3>{allat.nev}</h3>
                    <p> {allat.hely}</p>
                    <p> {allat.fajta}</p>
                    <p> {allat.kor}</p>
                    <strong>{allat.ar}</strong>
                    <span>Részletek </span>
                  </Link>
                </div>
              </article>
            )) : Array.from({ length: 4 }, (_, index) => (
              <article className="home-kartya home-kartya-placeholder" key={`placeholder-${index}`} aria-hidden={hirdetesekBetoltese}>
                <div className="home-kephely home-placeholder-kep" />
                <div className="home-kartya-tartalom">
                  <span className="home-placeholder-sor home-placeholder-cim" />
                  <span className="home-placeholder-sor" />
                  <span className="home-placeholder-sor home-placeholder-rovid" />
                  {!hirdetesekBetoltese && <p className="home-placeholder-uzenet">Új hirdetés helye</p>}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="home-lepesek">
          <h2>Hogyan működik?</h2>
          <p className="home-lepesek-bevezeto">Néhány lépés, hogy megtaláld és hazavihesd új családtagodat.</p>
          <ol>
            <li><span className="home-lepes-szam">1</span><span className="home-lepes-ikon"></span><h3>Válaszd ki új társadat</h3><p>Böngészd át a hirdetéseket, és találd meg a családodhoz illő állatot.</p></li>
            <li><span className="home-lepes-szam">2</span><span className="home-lepes-ikon"></span><h3>Ismerd meg az állatot</h3><p>Kérdezz a hirdetőtől az egészségéről, természetéről és az átadás részleteiről.</p></li>
            <li><span className="home-lepes-szam">3</span><span className="home-lepes-ikon"></span><h3>Készülj a hazaköltözésére</h3><p>Egyeztessetek a találkozóról, készítsd elő az otthonát, és fogadd szeretettel új családtagodat.</p></li>
          </ol>
        </section>

        <section className="home-cta">
          <div>
            <h2>Van egy állatod,<br />akit gazdához juttatnál?</h2>
            <p>Regisztrálj, és tedd fel a hirdetésed pár perc alatt.</p>
            <a className="home-gomb home-gomb-kiemelt" href="/upload">+ Hirdetés feladása</a>
          </div>
          <img src="/images/allatborze-banner-kutya-macska.jpg" alt="Kutya és macska szerető otthonban" />
        </section>
      </main>
    </div>
  );
};

export default Home;
