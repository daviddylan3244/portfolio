import React, { Suspense, lazy, useEffect, useLayoutEffect } from 'react';
import { BrowserRouter as Router, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './components/LandingPage';
import Portfolio from './components/Portfolio';
import Store from './components/Store';
import GraffitiGallery from './components/GraffitiGallery';
import Resume from './components/Resume';
import Clothing from './components/Clothing';
import { countPage } from './utils/counter';
import { keepPastNotch } from './utils/pastNotch';
import './styles/App.css';

// Only for the owner, so nobody else has to load it.
const Dashboard = lazy(() => import('./components/Dashboard'));

// For the addresses two sections used to have: old links still work.
function MovedTo({ path }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: path, search, hash }} replace />;
}

function PageCounter() {
  const { pathname } = useLocation();
  useEffect(() => countPage(pathname), [pathname]);
  return null;
}

function App() {
  useLayoutEffect(() => keepPastNotch(), []);

  return (
    <Router>
      <PageCounter />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/store" element={<Store />} />
        <Route path="/design-work" element={<GraffitiGallery />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/photography" element={<Clothing />} />
        <Route path="/dashboard" element={<Suspense fallback={null}><Dashboard /></Suspense>} />
        <Route path="/graffiti" element={<MovedTo path="/design-work" />} />
        <Route path="/clothing" element={<MovedTo path="/photography" />} />
      </Routes>
    </Router>
  );
}

export default App; 