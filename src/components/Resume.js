import React, { useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Header.css';
import '../styles/Portfolio.css';
import ResumeBackdrop from './ResumeBackdrop';
import ResumeIcon from './ResumeIcon';

const HEADSHOT_SRC = encodeURI('/photos/Website digital/Resume/Headshop-1.jpg');

// By field, A to Z in each; the colors of the tags are in Portfolio.css.
const COURSES = [
  {
    field: 'Finance',
    color: 'finance',
    names: [
      'Corporate Finance',
      'Financial Accounting & Reporting',
      'Financial Risk Management',
      'Investments',
    ],
  },
  {
    field: 'Business and marketing',
    color: 'business',
    names: [
      'Advertising & Brand Promotion',
      'Business Statistics',
      'International Business',
      'Marketing',
      'Strategy in Action',
    ],
  },
  {
    field: 'Design',
    color: 'design',
    names: [
      'Design: Process + Practices',
      'Experience and Interaction',
      'Prototyping with Code',
    ],
  },
  {
    field: 'Law and policy',
    color: 'law',
    names: [
      'Corruption and Integrity',
      'Introduction to Law and Policy',
      'Law II',
    ],
  },
];

function Resume() {
  const navigate = useNavigate();

  useLayoutEffect(() => {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = HEADSHOT_SRC;
    link.setAttribute('fetchpriority', 'high');
    document.head.appendChild(link);
    return () => link.remove();
  }, []);

  return (
    <div className="bg-level-3" style={{ minHeight: '100vh', color: 'white' }}>
      <ResumeBackdrop />
      <div className="header-container">
        <div className="header-nav">
          <button
            className="header-button"
            onClick={() => navigate('/portfolio')}
          >
            Portfolio
          </button>
          <button
            className="header-button"
            onClick={() => navigate('/store')}
          >
            Store
          </button>
        </div>
        <span
          className="header-logo"
          onClick={() => navigate('/')}
        >
          Return Home
        </span>
      </div>
      <div className="resume-container">
        <h1 className="resume-name">David Dylan <span className="resume-name-part">Martínez-Dimnet</span> <span className="resume-name-part">Díaz-Velarde</span></h1>
        <div className="resume-intro">
          <div className="resume-portrait-frame">
            <img
              src={HEADSHOT_SRC}
              alt="David Dylan Martinez-Dimnet"
              className="resume-portrait"
              fetchPriority="high"
              loading="eager"
            />
          </div>
          <div className="contact-section">
            <p className="location">Boston, MA</p>
            <div className="social-links">
              <div>
                <a href="mailto:martinezdimnet.d@northeastern.edu">martinezdimnet.d@northeastern.edu</a>
              </div>
              <div>
                <a className="linkedin-link" href="https://www.linkedin.com/in/david-martinez-dimnet-25b842295/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
              </div>
            </div>
            <p className="resume-bio">I'm pursuing a Bachelor's in Business & Design, concentrating in Marketing and Finance with a minor in Law and Policy. As a problem solver, I apply everything I've learned from the incredible people I'm fortunate to call my friends. Right now, I'm focused on product design, merchandising, and advertising, while learning new software tools and coding languages. My goal is to start an advertising company that creates something the industry hasn't seen before.</p>
          </div>
        </div>

        <section className="resume-section" aria-labelledby="experience-heading">
          <h2 id="experience-heading">Experience</h2>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="jcdecaux" />
              <h3>Photography & Retouching <span className="resume-whole-word">Co-op</span></h3>
              <p className="resume-role-meta"><span>JCDecaux North America ·</span> <span>New York City</span></p>
              <p className="resume-role-dates">July – December 2025</p>
            </header>
            <p className="resume-role-intro">One of the world's largest outdoor advertising companies.</p>
            <ul>
              <li>Produced photography and short-form video for the sales team, delivering 200+ advertising projects across multiple client campaigns.</li>
              <li>Created polished, carefully retouched "beauty shots" of clients' ads in the real world, a post-buy creative service they use to showcase their campaigns in context.</li>
              <li>Covered fast-moving, time-sensitive events, including store openings, live performances, and product launches.</li>
              <li>Handled everything from capture to final edit in Photoshop, Lightroom Classic, and Bridge, working with sales, legal, and social media across all five boroughs.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="huntington" />
              <h3>Photography News Staff & <span className="resume-whole-word">Part-Time</span> Writer</h3>
              <p className="resume-role-meta"><span>The Huntington News ·</span> <span>Boston</span></p>
              <p className="resume-role-dates">December 2024 – Present</p>
            </header>
            <p className="resume-role-intro">The Huntington News is Northeastern University's independent, student-run newspaper.</p>
            <ul>
              <li>Photograph sports games, campus events, concerts, and student activities, with my images published in six articles to date.</li>
              <li>Write and contribute to stories across the Lifestyle, Sports, and City sections, including published articles under my own byline.</li>
              <li>Awarded Photograph of the Month in February 2025.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="bmg" />
              <h3>Design & Production Associate</h3>
              <p className="resume-role-meta"><span>Billboard Media Group ·</span> <span>San Juan, Puerto Rico</span></p>
              <p className="resume-role-dates">August 2021 – Present</p>
            </header>
            <p className="resume-role-intro">BMG is my mother's outdoor advertising company, a small fish in the outdoor media market.</p>
            <ul>
              <li>Was first introduced to graphic design by my mother, who taught me everything she knew in my free time.</li>
              <li>Started out on weekend installations, putting up smaller banners and display tarps, and have since helped across different parts of the business.</li>
              <li>Combined my drone piloting skills and love for photography to capture aerial shots of clients' advertisements, a service I've also provided for other outdoor media companies.</li>
              <li>Helped produce and install 20+ advertisements on digital screens, trivision billboards, and large-format vinyl billboards, iterating on client graphics before installation.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="growthRocket" />
              <h3>Chief Marketing Officer</h3>
              <p className="resume-role-meta"><span>Growth Rocket LLC ·</span> <span>Boston</span></p>
              <p className="resume-role-dates">June – December 2024</p>
            </header>
            <p className="resume-role-intro">Growth Rocket is a friend's startup built around guerrilla-style marketing, helping mom-and-pop shops across the Boston area build a stronger social media presence.</p>
            <ul>
              <li>Co-led a full revitalization of the company's marketing strategy, rethinking how it presented itself in order to accelerate growth.</li>
              <li>Led client outreach, building and delivering pitches tailored to each prospective client's needs to expand the client base and open new business opportunities.</li>
              <li>Launched a client spotlight newsletter featuring businesses that used the company's services.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="sidex" />
              <h3>Industrial Design Intern</h3>
              <p className="resume-role-meta"><span>Sidex Suministros ·</span> <span>Murcia, Spain</span></p>
              <p className="resume-role-dates">Summers 2019 – 2023</p>
            </header>
            <p className="resume-role-intro">Sidex Suministros is my father's industrial design company, specializing in extruded aluminum for all kinds of applications, and an official retailer of Bosch products.</p>
            <ul>
              <li>Learned industrial design software in a real engineering setting, using MTPro as the primary design tool and seeing how designs translate into production.</li>
              <li>Gained hands-on experience with advanced construction methods using extruded aluminum, working in the shop to assemble projects from client blueprints.</li>
              <li>Supported the sales side of the business, seeing projects through from design to completed sale.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="paroma" />
              <h3>Crew Member</h3>
              <p className="resume-role-meta"><span>PAROMA Sailing Team ·</span> <span>San Juan, Puerto Rico</span></p>
              <p className="resume-role-dates">2021 – August 2026</p>
            </header>
            <p className="resume-role-intro">PAROMA is an official sailing team in the Performance Cruiser class, racing aboard a Salona 44.</p>
            <ul>
              <li>Rotated through foredeck, main trimmer, and spinnaker trimmer positions aboard PAROMA, coordinating with the crew under time pressure.</li>
              <li>Have competed in multiple regattas, including the BVI and USVI Spring International Regattas.</li>
              <li>Experienced across a range of smaller boats, including the Optimist, Laser, 420, 470, and Hobie 16.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="luzVerde" />
              <h3><span className="resume-whole-word">Co-Founder,</span> Author & Editor</h3>
              <p className="resume-role-meta"><span>La Luz Verde ·</span> <span>San Juan, Puerto Rico</span></p>
              <p className="resume-role-dates">August 2021 – May 2022</p>
            </header>
            <p className="resume-role-intro">La Luz Verde was an initiative with the Spanish department to bring an all-Spanish newspaper to an American school.</p>
            <ul>
              <li>Co-founded Saint John's School's first all-Spanish newspaper, working directly with the head of the Spanish department to launch it.</li>
              <li>Wrote, edited, and collaborated on numerous articles covering school life and activities.</li>
            </ul>
          </article>
        </section>

        <section className="resume-section" aria-labelledby="education-heading">
          <h2 id="education-heading">Education</h2>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="northeastern" />
              <h3>Northeastern University</h3>
              <p className="resume-role-meta">Boston, MA</p>
              <p className="resume-role-dates">Expected May 2028</p>
            </header>
            <p className="resume-note">D'Amore-McKim School of Business & College of Arts, Media and Design</p>
            <p className="resume-note"><strong>Bachelor of Business Administration and Design</strong></p>
            <p className="resume-note resume-focus">
              <span>Concentrations in Finance and Marketing</span>
              <span>Minor in Law and Policy</span>
            </p>
            <p className="resume-note">Relevant coursework:</p>
            <div className="resume-courses">
              {COURSES.map(({ field, color, names }) => (
                <ul key={field} className={`courses-${color}`} aria-label={field}>
                  {names.map((name) => <li key={name}>{name}</li>)}
                </ul>
              ))}
            </div>
            <p className="resume-note">Activities:</p>
            <p className="resume-note">Northeastern Electric Racing, Case Institute, LATAM Business Club, Club Squash, and Intramural Soccer.</p>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="aup" />
              <h3>The American University of Paris</h3>
              <p className="resume-role-meta">Paris, France</p>
              <p className="resume-role-dates">July – August 2022</p>
            </header>
            <p className="resume-note">Non-degree summer coursework in Political Science and Government · Grade: A</p>
            <ul>
              <li>Completed two 4-credit university courses while still in high school: Europe and Its Discontents (LW2033), taught by Professor Kerstin Bree Carlson, and Photography (AR1061), taught by Professor Paul McCarthy.</li>
              <li>Both courses offered a depth of learning I've rarely encountered, shaped by exceptional teaching and a genuinely engaged classroom environment.</li>
            </ul>
          </article>

          <article className="resume-role">
            <header className="resume-role-head">
              <ResumeIcon of="saintJohns" />
              <h3>Saint John's School</h3>
              <p className="resume-role-meta">San Juan, PR</p>
              <p className="resume-role-dates">June 2023</p>
            </header>
            <p className="resume-note">Honor Roll · Varsity Swim Team (2018–2023) · AP Seminar and Research Certificate · Work-Study Award</p>
          </article>
        </section>

        <section className="resume-section" aria-labelledby="skills-heading">
          <h2 id="skills-heading">Skills</h2>
          <div className="resume-card">
          <div className="skill-group">
            <h3>Photo & video</h3>
            <p>Adobe Photoshop, Lightroom Classic, Bridge, Premiere Pro, After Effects</p>
          </div>
          <div className="skill-group">
            <h3>Design</h3>
            <p>Adobe InDesign, Figma, Canva</p>
          </div>
          <div className="skill-group">
            <h3>Engineering & 3D</h3>
            <p>Autodesk Fusion 360, SolidWorks, MTPro, UltiMaker Cura</p>
          </div>
          <div className="skill-group">
            <h3>Business & marketing</h3>
            <p>Microsoft Office (Advanced Excel), Google Workspace, Google Analytics, Salesforce, Google Ads (certified in Measurement, AI-Powered Performance, and Creative)</p>
          </div>
          <div className="skill-group">
            <h3>Web & tech</h3>
            <p>React, JavaScript, HTML/CSS, Cursor, AI prompt engineering</p>
          </div>
          <div className="skill-group">
            <h3>Languages</h3>
            <p>English and Spanish (native), Portuguese (intermediate)</p>
          </div>
          <div className="skill-group">
            <h3>Other certifications</h3>
            <p>Open Water Diver, Power Squadron</p>
          </div>
          </div>
        </section>

        <section className="resume-section" aria-labelledby="outside-heading">
          <h2 id="outside-heading">Outside of Work</h2>
          <div className="resume-card">
            <p className="outside-copy">I'm into foiling, repairing analog cameras, 3D printing, contract law, Latin American history, and equity research & valuation.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Resume;
