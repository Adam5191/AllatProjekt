import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch, saveAuth } from '../api';
import './Auth.css';

const icons = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  personAdd: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M19 8v6m-3-3h6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.2-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.8 2.1Z" />,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
  enter: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  check: <path d="m5 12 4 4L19 6" />,
};

function AuthIcon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
}

function AuthField({ icon, label, ...inputProps }) {
  const fieldId = `auth-${inputProps.name}`;
  return (
    <label className="auth-field" htmlFor={fieldId}>
      <span className="auth-field-label"><AuthIcon name={icon} />{label}</span>
      <input id={fieldId} {...inputProps} />
    </label>
  );
}

function Auth({ mode }) {
  const isRegister = mode === 'register';
  const isForgotPassword = mode === 'forgot-password';
  const isResetPassword = mode === 'reset-password';
  const [searchParams] = useSearchParams();
  const [resetToken] = useState(() => searchParams.get('token') || '');
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isResetPassword && resetToken) {
      navigate('/reset-password', { replace: true });
    }
  }, [isResetPassword, navigate, resetToken]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    const values = new FormData(event.currentTarget);
    if ((isRegister || isResetPassword) && values.get('password') !== values.get('password-confirmation')) {
      setError('A két jelszó nem egyezik.');
      return;
    }
    if (isResetPassword && !resetToken) {
      setError('A visszaállító hivatkozás hiányzik vagy érvénytelen. Kérj új jelszó-visszaállító e-mailt.');
      return;
    }
    if (isRegister && !values.get('consent')) {
      setError('A regisztrációhoz el kell fogadnod az adatkezelési tájékoztatót.');
      return;
    }

    const endpoint = isForgotPassword
      ? '/auth/forgot-password'
      : isResetPassword
        ? '/auth/reset-password'
        : `/auth/${isRegister ? 'register' : 'login'}`;
    const body = isForgotPassword
      ? { email: values.get('email') }
      : isResetPassword
        ? { token: resetToken, password: values.get('password') }
        : {
          email: values.get('email'),
          password: values.get('password'),
          ...(isRegister ? {
            name: values.get('name'),
            phone: values.get('phone'),
          } : {}),
        };

    setIsSubmitting(true);
    try {
      const result = await apiFetch(endpoint, { method: 'POST', body });
      if (isForgotPassword || isResetPassword) {
        setSuccess(result.message);
      } else {
        saveAuth(result);
        const returnPath = location.state?.from;
        navigate(typeof returnPath === 'string' && returnPath.startsWith('/') && !returnPath.startsWith('//') ? returnPath : '/');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className={`auth-card ${isRegister ? 'auth-card-register' : ''}`} aria-labelledby="auth-title">
        <div className="auth-heading">
          <h1 id="auth-title"><AuthIcon name={isRegister ? 'personAdd' : isForgotPassword ? 'mail' : isResetPassword ? 'lock' : 'enter'} />
            {isRegister ? 'Regisztráció' : isForgotPassword ? 'Elfelejtett jelszó' : isResetPassword ? 'Jelszó visszaállítása' : 'Bejelentkezés'}
          </h1>
          <p>{isRegister
            ? 'Hozz létre egy fiókot, és töltsd fel az első állatod.'
            : isForgotPassword
              ? 'Add meg a fiókodhoz tartozó e-mail címet, és küldünk egy jelszó-visszaállító linket.'
              : isResetPassword
                ? 'Adj meg egy új, legalább 8 karakteres jelszót.'
                : 'Lépj be a hirdetéseid kezeléséhez.'}</p>
        </div>
        {!isForgotPassword && !isResetPassword && (
          <nav className="auth-tabs" aria-label="Fiók műveletek">
            <Link className={!isRegister ? 'is-active' : ''} aria-current={!isRegister ? 'page' : undefined} to="/login">Bejelentkezés</Link>
            <Link className={isRegister ? 'is-active' : ''} aria-current={isRegister ? 'page' : undefined} to="/register">Regisztráció</Link>
          </nav>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && <AuthField icon="user" label="Teljes név" name="name" type="text" autoComplete="name" maxLength="100" required />}
            {!isResetPassword && <AuthField
              icon="mail"
              label="E-mail cím"
              name="email"
              type="email"
              placeholder="pelda@email.com"
              autoComplete="email"
              required
            />}
            {isRegister && <AuthField icon="phone" label="Telefonszám (nem kötelező)" name="phone" type="tel" autoComplete="tel" />}
            {!isForgotPassword && <AuthField icon="lock" label={isResetPassword ? 'Új jelszó' : 'Jelszó'} name="password" type="password" minLength="8" maxLength="72" autoComplete={isRegister || isResetPassword ? 'new-password' : 'current-password'} required />}
            {(isRegister || isResetPassword) && <AuthField icon="lock" label="Jelszó megerősítése" name="password-confirmation" type="password" minLength="8" maxLength="72" autoComplete="new-password" required />}
            {isRegister && <label className="auth-consent"><input type="checkbox" name="consent" /><span>Elfogadom az adatkezelési tájékoztatót</span></label>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {success && <p className="auth-success" role="status">{success}</p>}
            {!(isResetPassword && success) && <button className={`auth-submit ${isRegister ? 'auth-submit-register' : ''}`} type="submit" disabled={isSubmitting}>
              <AuthIcon name={isRegister || isResetPassword ? 'check' : isForgotPassword ? 'mail' : 'enter'} />
              {isSubmitting
                ? 'Feldolgozás...'
                : isRegister
                  ? 'Fiók létrehozása'
                  : isForgotPassword
                    ? 'Visszaállító e-mail kérése'
                    : isResetPassword
                      ? 'Új jelszó mentése'
                      : 'Bejelentkezés'}
            </button>}
        </form>
        <div className="auth-links">
          {!isRegister && !isForgotPassword && !isResetPassword && <Link to="/forgot-password">Elfelejtetted a jelszavad?</Link>}
          {(isForgotPassword || isResetPassword) && <Link to="/login">Vissza a bejelentkezéshez</Link>}
        </div>
      </section>
    </main>
  );
}

export default Auth;