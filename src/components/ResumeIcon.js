import React from 'react';
import jcdecaux from '../assets/resume-icons/jcdecaux.png';
import huntington from '../assets/resume-icons/huntington.png';
import bmg from '../assets/resume-icons/bmg.png';
import growthRocket from '../assets/resume-icons/growth-rocket.png';
import sidex from '../assets/resume-icons/sidex.png';
import northeastern from '../assets/resume-icons/northeastern.png';
import aup from '../assets/resume-icons/aup.png';
import saintJohns from '../assets/resume-icons/saint-johns.png';

const logo = (src, width) => <img src={src} alt="" style={{ width }} />;

// Billboard Media Group has no link: Chrome warns people away from bmgpr.com,
// which has no valid certificate.
const ICONS = {
  jcdecaux: { name: 'JCDecaux', url: 'https://www.jcdecauxna.com/', background: '#003452', content: logo(jcdecaux, 46) },
  huntington: { name: 'The Huntington News', url: 'https://huntnewsnu.com/', background: '#000', outlined: true, content: logo(huntington, 54) },
  bmg: { background: '#10487f', content: logo(bmg, 44) },
  growthRocket: { name: 'Growth Rocket', url: 'https://www.growthrocket.io/', background: '#4169d8', content: logo(growthRocket, 48) },
  sidex: { name: 'Sidex', url: 'https://www.sidex.es/', background: '#b71628', content: logo(sidex, 46) },
  // The "P" of the sailing team, drawn after the one on its sail.
  paroma: {
    name: 'PAROMA',
    url: 'https://www.paroma.biz/mike-wilkinson/#:~:text=In%202021%20during%20Covid,Participation%20Trophies%20in%20the%20Caribbean',
    background: '#3257e0',
    content: (
      <svg viewBox="-339 -339 678 678" width="44" height="44">
        <circle r="339" fill="#fff" />
        <g transform="translate(-70 -174) skewX(-24)">
          <path fill="#3457d5" d="M0 0h60v346H0z" />
          <path fill="#ee3f55" d="M75 0h171a45 45 0 0 1 45 45v157a45 45 0 0 1-45 45H75v-39h150V37H75z" />
        </g>
      </svg>
    ),
  },
  // No logo of the newspaper is online, so its initials stand in.
  luzVerde: { background: '#1d5b3a', content: <span>LLV</span> },
  northeastern: { name: 'Northeastern University', url: 'https://www.northeastern.edu/', background: '#fff', content: logo(northeastern, 40) },
  aup: { name: 'The American University of Paris', url: 'https://www.aup.edu/', background: '#fff', content: logo(aup, 45) },
  saintJohns: { name: 'Saint John\'s School', url: 'https://www.sjspr.org/', background: '#fff', content: logo(saintJohns, 52) },
};

// Opens the company's or school's own site, where there is one.
function ResumeIcon({ of }) {
  const { name, url, background, outlined, content } = ICONS[of];
  const className = `resume-icon${outlined ? ' is-outlined' : ''}`;
  if (!url) {
    return <div className={className} style={{ background }} aria-hidden="true">{content}</div>;
  }
  return (
    <a
      className={className}
      style={{ background }}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`About ${name}`}
    >
      {content}
    </a>
  );
}

export default ResumeIcon;
