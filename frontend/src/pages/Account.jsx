import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, clearAuth, getAuth, saveAuth } from '../api';
import './Account.css';

function Account() {
  const navigate = useNavigate();
  const [auth, setAuth] = useState(getAuth);
  const [name, setName] = useState(auth?.user?.name || '');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const token = auth?.token;

  useEffect(() => {
    if (!token) return;

    apiFetch('/auth/account', { auth: true })
      .then((result) => {
        setName(result.user.name);
        setAuth((currentAuth) => {
          const updatedAuth = { ...currentAuth, user: result.user };
          saveAuth(updatedAuth);
          return updatedAuth;
        });
      })
      .catch((requestError) => setError(requestError.message));
  }, [token]);

  async function updateName(event) {
    event.preventDefault();
    setBusy('name');
    setError('');
    setSuccess('');
    try {
      const result = await apiFetch('/auth/account/name', {
        method: 'PATCH',
        body: { name },
        auth: true,
      });
      const updatedAuth = { ...auth, user: result.user };
      saveAuth(updatedAuth);
      setAuth(updatedAuth);
      setSuccess(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setBusy('password');
    setError('');
    setSuccess('');
    const values = new FormData(event.currentTarget);
    const password = values.get('password');
    const confirmation = values.get('password-confirmation');
    if (password !== confirmation) {
      setError('A két új jelszó nem egyezik.');
      setBusy('');
      return;
    }
    try {
      const result = await apiFetch('/auth/account/password', {
        method: 'PATCH',
        body: { currentPassword: values.get('current-password'), password },
        auth: true,
      });
      event.currentTarget.reset();
      setSuccess(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Biztosan törlöd a fiókodat? Minden feltöltött hirdetésed véglegesen törlésre kerül.')) return;
    setIsDeleting(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/auth/account', { method: 'DELETE', auth: true });
      clearAuth();
      navigate('/');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsDeleting(false);
    }
  }

  if (!auth?.token) {
    return (
      <main className="account-page">
        <section className="account-empty">
          <h1>Fiókom</h1>
          <p>A fiókbeállítások kezeléséhez jelentkezz be.</p>
          <Link to="/login">Bejelentkezés</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="account-page">
      <header className="account-heading">
        <p>FIÓKBEÁLLÍTÁSOK</p>
        <h1>Fiókom</h1>
      </header>

      {error && <p className="account-message account-error" role="alert">{error}</p>}
      {success && <p className="account-message account-success" role="status">{success}</p>}

      <div className="account-grid">
        <section className="account-card">
          <h2>Alapadatok</h2>
          <form onSubmit={updateName}>
            <label>
              Teljes név
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength="100" required />
            </label>
            <label>
              E-mail cím
              <input value={auth.user?.email || ''} type="email" disabled />
            </label>
            <button type="submit" disabled={busy === 'name'}>{busy === 'name' ? 'Mentés...' : 'Név mentése'}</button>
          </form>
        </section>

        <section className="account-card">
          <h2>Jelszó módosítása</h2>
          <form onSubmit={changePassword}>
            <label>
              Jelenlegi jelszó
              <input name="current-password" type="password" autoComplete="current-password" required />
            </label>
            <label>
              Új jelszó
              <input name="password" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />
            </label>
            <label>
              Új jelszó megerősítése
              <input name="password-confirmation" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />
            </label>
            <button type="submit" disabled={busy === 'password'}>{busy === 'password' ? 'Mentés...' : 'Jelszó módosítása'}</button>
          </form>
        </section>
      </div>

      <section className="account-danger-zone" aria-labelledby="account-delete-title">
        <div>
          <h2 id="account-delete-title">Fiók törlése</h2>
          <p>A művelet végleges: a fiók és minden feltöltött hirdetés törlődik.</p>
        </div>
        <button type="button" onClick={deleteAccount} disabled={isDeleting}>{isDeleting ? 'Törlés...' : 'Fiókom végleges törlése'}</button>
      </section>
    </main>
  );
}

export default Account;
