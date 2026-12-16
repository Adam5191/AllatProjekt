import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';
import Nav from './components/Nav';
import Auth from './pages/Auth';
import Home from './pages/Home';
import Upload from './pages/Upload';
import Animals from './pages/Animals';
import AnimalDetail from './pages/AnimalDetail';
import MyListings from './pages/MyListings';
import Favorites from './pages/Favorites';
import Account from './pages/Account';

function App() {
  return (
    <div className="app-kontener">
      <BrowserRouter>
        <Nav />
        <Routes>
          <Route
            path="/"
            element={<Home />}
          />
          <Route path="/login" element={<Auth key="login" mode="login" />} />
          <Route path="/register" element={<Auth key="register" mode="register" />} />
          <Route path="/forgot-password" element={<Auth key="forgot-password" mode="forgot-password" />} />
          <Route path="/reset-password" element={<Auth key="reset-password" mode="reset-password" />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/upload/:id" element={<Upload />} />
          <Route path="/my-listings" element={<MyListings />} />
          <Route path="/account" element={<Account />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/animals/:id" element={<AnimalDetail />} />
          <Route path="/animals" element={<Animals />} />
          <Route path="/free-animals" element={<Navigate to="/animals" replace />} />
          <Route path="/stray-animals" element={<Navigate to="/animals" replace />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;