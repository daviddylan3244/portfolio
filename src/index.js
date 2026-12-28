import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/App.css';
import App from './App';

const start = () => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
};

// Safari runs this before it uses the site's own styles: it holds them back until
// the fonts from Google have arrived. The pages measure themselves as they start,
// so they wait until the styles are in use, but never longer than about 8 seconds.
const ownStyles = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(
  (link) => link.href.startsWith(`${window.location.origin}/`)
);
const stylesInUse = () => {
  const inUse = [...document.styleSheets].map((sheet) => sheet.ownerNode);
  return ownStyles.every((link) => inUse.includes(link));
};
const startWithStyles = (tries) => {
  if (stylesInUse() || !tries) start();
  else setTimeout(startWithStyles, 16, tries - 1);
};

startWithStyles(500);
