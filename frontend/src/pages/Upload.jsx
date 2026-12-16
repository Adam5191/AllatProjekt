import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch, getAuth, mediaUrl } from '../api';
import './Upload.css';

const MONTHS = ['Január', 'Február', 'Március', 'Április', 'Május', 'Június', 'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'];

const Upload = () => {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [isDraggingPhotos, setIsDraggingPhotos] = useState(false);
  const [contactMethod, setContactMethod] = useState('phone');
  const [priceType, setPriceType] = useState('paid');
  const [birthMenuOpen, setBirthMenuOpen] = useState(false);
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [existingAnimal, setExistingAnimal] = useState(null);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [price, setPrice] = useState('');
  const birthMenuRef = useRef(null);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const years = Array.from({ length: 50 }, (_, index) => currentYear - index);

  const photoPreviewUrls = useMemo(
    () => selectedPhotos.map((photo) => URL.createObjectURL(photo)),
    [selectedPhotos]
  );

  useEffect(() => {
    if (!isEditing) return undefined;
    let cancelled = false;
    apiFetch('/animals/mine', { auth: true })
      .then((result) => {
        const animal = (result.animals || []).find((item) => item._id === id);
        if (cancelled) return;
        if (!animal) {
          setError('A hirdetés nem található a saját hirdetéseid között.');
          return;
        }
        setExistingAnimal(animal);
        setExistingPhotos(animal.photos || []);
        setPrice(animal.priceType === 'free' ? '' : String(animal.price ?? ''));
        setPriceType(animal.priceType || 'paid');
        setContactMethod(animal.contactMethod || 'phone');
        if (animal.birthMonth) {
          const [year, month] = animal.birthMonth.split('-');
          setBirthYear(year || '');
          setBirthMonth(month || '');
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [id, isEditing]);

  useEffect(() => {
    function closeBirthMenu(event) {
      if (birthMenuRef.current && !birthMenuRef.current.contains(event.target)) {
        setBirthMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', closeBirthMenu);
    return () => document.removeEventListener('mousedown', closeBirthMenu);
  }, []);

  useEffect(() => {
    return () => photoPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoPreviewUrls]);

  function handlePhotoFiles(files, input) {
    const newlySelected = Array.from(files || []);
    const combinedPhotos = [...selectedPhotos, ...newlySelected];
    if (existingPhotos.length + combinedPhotos.length > 5) {
      setError('Legfeljebb 5 képet választhatsz ki.');
      if (input) input.value = '';
      return;
    }
    if (combinedPhotos.some((photo) => !photo.type.startsWith('image/') || photo.size > 5 * 1024 * 1024)) {
      setError('Csak képfájl tölthető fel, képenként legfeljebb 5 MB méretben.');
      if (input) input.value = '';
      return;
    }
    setError('');
    setSelectedPhotos(combinedPhotos);
    if (input) input.value = '';
  }

  function handlePhotoChange(event) {
    handlePhotoFiles(event.target.files, event.target);
  }

  function removePhoto(index) {
    setSelectedPhotos((photos) => photos.filter((_photo, photoIndex) => photoIndex !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    setSuccess('');
    if (!getAuth()?.token) {
      setError('A hirdetés feltöltéséhez előbb jelentkezz be.');
      return;
    }

    const values = new FormData(form);
    if (!birthYear || !birthMonth) {
      setError('Válaszd ki az állat születési évét és hónapját.');
      return;
    }

    const payload = new FormData();
    const isFreeListing = priceType === 'free';
    payload.set('listingType', 'sale');
    payload.set('name', values.get('animal-name'));
    payload.set('species', values.get('species'));
    payload.set('breed', values.get('breed'));
    payload.set('birthMonth', `${birthYear}-${birthMonth}`);
    payload.set('price', isFreeListing ? '0' : (values.get('price') ?? ''));
    payload.set('priceType', isFreeListing ? 'free' : (values.get('price-type') || 'paid'));
    payload.set('city', values.get('city'));
    payload.set('description', values.get('description'));
    payload.set('gender', values.get('gender') || '');
    payload.set('contactMethod', contactMethod);
    payload.set('phone', contactMethod === 'phone' ? (values.get('phone') || '') : '');
    payload.set('email', contactMethod === 'email' ? (values.get('email') || '') : '');
    payload.set('vaccinated', String(values.has('vaccinated')));
    payload.set('chipped', String(values.has('chipped')));
    for (const photo of selectedPhotos) {
      payload.append('photos', photo);
    }
    if (isEditing) payload.set('existingPhotos', JSON.stringify(existingPhotos));

    setIsSubmitting(true);
    try {
      await apiFetch(isEditing ? `/animals/${id}` : '/animals', {
        method: isEditing ? 'PATCH' : 'POST',
        body: payload,
        auth: true,
      });
      if (!isEditing) {
        form.reset();
        setSelectedPhotos([]);
        setBirthYear('');
        setBirthMonth('');
        setBirthMenuOpen(false);
        setContactMethod('phone');
      }
      setSuccess(isEditing ? 'A hirdetés módosítása sikeres.' : 'A hirdetés sikeresen felkerült.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="upload-page">
      <div className="upload-container">
        <header className="upload-heading">
          <h1><span aria-hidden="true">⬆️</span> {isEditing ? 'Hirdetés módosítása' : 'Állat feltöltése'}</h1>
          <p>{isEditing ? 'Frissítsd a hirdetés adatait, majd mentsd el a változtatásokat.' : 'Töltsd ki az adatokat, és add fel a hirdetést pár perc alatt.'}</p>
        </header>

        <form className="upload-card" onSubmit={handleSubmit} key={isEditing ? existingAnimal?._id || 'loading' : 'new'}>
          <div className="upload-fields-grid">
            <label className="upload-field"><span> Állat neve</span><input type="text" name="animal-name" defaultValue={existingAnimal?.name || ''} required /></label>
            <label className="upload-field"><span> Faj</span><select name="species" defaultValue={existingAnimal?.species || 'kutya'} required><option value="kutya">Kutya</option><option value="macska">Macska</option><option value="madar">Madár</option><option value="ragcsalo">Rágcsáló</option><option value="hullo">Hüllő</option><option value="egyeb">Egyéb</option></select></label>
            <label className="upload-field"><span> Fajta</span><input type="text" name="breed" defaultValue={existingAnimal?.breed || ''} /></label>
            <label className="upload-field"><span>Állat neme</span><select name="gender" defaultValue={existingAnimal?.gender || ''}><option value="">Nincs megadva</option><option value="female">Nőstény</option><option value="male">Hím</option></select></label>
            <label className="upload-field"><span> Születési év és hónap</span>
              <div className="birth-menu" ref={birthMenuRef}>
                <button
                  type="button"
                  className="birth-menu-trigger"
                  aria-haspopup="dialog"
                  aria-expanded={birthMenuOpen}
                  onClick={() => setBirthMenuOpen((open) => !open)}
                >
                  <span>{birthYear && birthMonth ? `${birthYear}. ${MONTHS[Number(birthMonth) - 1]}` : 'Év és hónap kiválasztása'}</span>
                  <span aria-hidden="true">▾</span>
                </button>
                {birthMenuOpen && (
                  <div className="birth-menu-popover" role="dialog" aria-label="Születési év és hónap kiválasztása">
                    <div className="birth-menu-heading">
                      <strong>Születési idő</strong>
                      <button type="button" aria-label="Bezárás" onClick={() => setBirthMenuOpen(false)}>×</button>
                    </div>
                    <label>
                      <span>Év</span>
                      <select value={birthYear} onChange={(event) => setBirthYear(event.target.value)}>
                        <option value="" disabled>Válassz évet</option>
                        {years.map((year) => <option key={year} value={year}>{year}</option>)}
                      </select>
                    </label>
                    <label>
                      <span>Hónap</span>
                      <div className="birth-month-grid">
                        {MONTHS.map((month, index) => {
                          const monthNumber = String(index + 1).padStart(2, '0');
                          const isFuture = Number(birthYear) === currentYear && index + 1 > currentMonth;
                          return (
                            <button
                              key={month}
                              type="button"
                              className={birthMonth === monthNumber ? 'selected' : ''}
                              disabled={!birthYear || isFuture}
                              onClick={() => setBirthMonth(monthNumber)}
                            >
                              {month}
                            </button>
                          );
                        })}
                      </div>
                    </label>
                    <button
                      type="button"
                      className="birth-menu-confirm"
                      disabled={!birthYear || !birthMonth}
                      onClick={() => setBirthMenuOpen(false)}
                    >
                      Kiválasztás
                    </button>
                  </div>
                )}
              </div>
              <small id="birth-month-hint">A hirdetésen ebből jelenítjük meg az állat korát.</small>
            </label>
            <label className="upload-field"><span> Ár (Ft)</span><div className="upload-price-control"><input type="number" name="price" min="0" placeholder="Összeg" value={priceType === 'free' ? '' : price} onChange={(event) => setPrice(event.target.value)} style={{ display: priceType === 'free' ? 'none' : 'block' }} /><select name="price-type" aria-label="Ár típusa" value={priceType} onChange={(event) => setPriceType(event.target.value)}><option value="paid">Fizetős</option><option value="free">Ingyenes</option></select></div></label>
            <label className="upload-field"><span> Település</span><input type="text" name="city" defaultValue={existingAnimal?.city || ''} required /></label>
          </div>

          <label className="upload-field upload-description"><span> Leírás</span><textarea name="description" rows="4" defaultValue={existingAnimal?.description || ''} required /></label>
          <fieldset className="upload-photos">
            <legend> Fotók</legend>
            <label
              className={`upload-dropzone${isDraggingPhotos ? ' is-dragging' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setIsDraggingPhotos(true); }}
              onDragLeave={() => setIsDraggingPhotos(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDraggingPhotos(false);
                handlePhotoFiles(event.dataTransfer.files);
              }}
            >
              <input type="file" name="photos" accept="image/*" multiple onChange={handlePhotoChange} />
              <span>Húzd ide a képeket, vagy válassz a számítógépedről (legfeljebb 5 darabot)</span>
              <span className="upload-file-button">+ Képek kiválasztása</span>
            </label>
            {isEditing && existingPhotos.length > 0 && (
              <ul className="upload-selected-photos" aria-label="Meglévő képek">
                {existingPhotos.map((photo, index) => (
                  <li className="upload-selected-photo" key={photo}>
                    <img src={mediaUrl(photo)} alt={`Meglévő kép ${index + 1}`} />
                    <span>Mentett kép</span>
                    <button type="button" className="upload-remove-photo" aria-label="Kép eltávolítása" onClick={() => setExistingPhotos((photos) => photos.filter((item) => item !== photo))}>×</button>
                  </li>
                ))}
              </ul>
            )}
            {selectedPhotos.length > 0 && (
              <ul className="upload-selected-photos" aria-live="polite">
                {selectedPhotos.map((photo, index) => (
                  <li key={`${photo.name}-${photo.lastModified}`} className="upload-selected-photo">
                    <img src={photoPreviewUrls[index]} alt={photo.name} />
                    <span>{photo.name}</span>
                    <button type="button" className="upload-remove-photo" onClick={() => removePhoto(index)}>×</button>
                  </li>
                ))}
              </ul>
            )}
            <small>Legfeljebb 5 kép, képenként maximum 5 MB.</small>
          </fieldset>
          <fieldset className="upload-medical">
            <legend> Orvosi adatok</legend>
            <div className="upload-checks">
              <label><input type="checkbox" name="vaccinated" defaultChecked={Boolean(existingAnimal?.vaccinated)} /> Oltva van</label>
              <label><input type="checkbox" name="chipped" defaultChecked={Boolean(existingAnimal?.chipped)} /> Chippel ellátva</label>
            </div>
          </fieldset>
          <fieldset className="upload-contact">
            <legend>Kapcsolatfelvétel módja</legend>
            <div className="upload-contact-options"><label><input type="radio" name="contact-method" value="phone" checked={contactMethod === 'phone'} onChange={() => setContactMethod('phone')} /> Telefonszám</label><label><input type="radio" name="contact-method" value="email" checked={contactMethod === 'email'} onChange={() => setContactMethod('email')} /> E-mail cím</label></div>
            <div className="upload-contact-fields">
              {contactMethod === 'phone' ? (
                <label className="upload-field"><span> Telefonszám</span><input type="tel" name="phone" defaultValue={existingAnimal?.phone || ''} placeholder="+36 30 123 4567" required /></label>
              ) : (
                <label className="upload-field"><span> E-mail cím</span><input type="email" name="email" defaultValue={existingAnimal?.email || ''} placeholder="pelda@email.hu" required /></label>
              )}
            </div>
          </fieldset>
          <div className="upload-bottom-row"><button className="upload-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? (isEditing ? 'Mentés...' : 'Feltöltés...') : (isEditing ? 'Változtatások mentése' : 'Hirdetés feltöltése')}</button></div>
          {error && <p role="alert" className="upload-message upload-message-error">{error} {error.includes('jelentkezz be') && <Link to="/login">Bejelentkezés</Link>}</p>}
          {success && <p role="status" className="upload-message">{success}</p>}
        </form>
      </div>
    </main>
  );
};

export default Upload;