import React, { useLayoutEffect } from 'react';
import { BrowserRouter as Router, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './components/LandingPage';
import Portfolio from './components/Portfolio';
import Store from './components/Store';
import GraffitiGallery from './components/GraffitiGallery';
import Resume from './components/Resume';
import Clothing from './components/Clothing';
import { keepPastNotch } from './utils/pastNotch';
import './styles/App.css';

// For the addresses two sections used to have: old links still work.
function MovedTo({ path }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: path, search, hash }} replace />;
}

function App() {
  useLayoutEffect(() => keepPastNotch(), []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/store" element={<Store />} />
        <Route path="/design-work" element={<GraffitiGallery />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/photography" element={<Clothing />} />
        <Route path="/graffiti" element={<MovedTo path="/design-work" />} />
        <Route path="/clothing" element={<MovedTo path="/photography" />} />
      </Routes>
    </Router>
  );
}

export default App; 