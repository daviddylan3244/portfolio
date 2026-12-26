import React, { useLayoutEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import LandingPage from './components/LandingPage';
import Portfolio from './components/Portfolio';
import Store from './components/Store';
import GraffitiGallery from './components/GraffitiGallery';
import Resume from './components/Resume';
import Clothing from './components/Clothing';
import { keepPastNotch } from './utils/pastNotch';
import './styles/App.css';

function App() {
  useLayoutEffect(() => keepPastNotch(), []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/store" element={<Store />} />
        <Route path="/graffiti" element={<GraffitiGallery />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/clothing" element={<Clothing />} />
      </Routes>
    </Router>
  );
}

export default App; 