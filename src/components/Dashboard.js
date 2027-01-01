import React, {
  useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AllAis } from './dashboard/Ais';
import Codes, { OneCode, ReadyCode } from './dashboard/Codes';
import Colors, { useLook } from './dashboard/Colors';
import Downloads, { AllFiles, Wanted } from './dashboard/Downloads';
import NewCode from './dashboard/NewCode';
import People, { AllCodes, Person } from './dashboard/People';
import Stats from './dashboard/Stats';
import Thing from './dashboard/Thing';
import { AllVisits, Visit } from './dashboard/Visits';
import { YEAR, createNumbers } from './dashboard/numbers';
import { DashContext, Nothing, PeriodPicks } from './dashboard/parts';
import { useDashboard } from './dashboard/useDashboard';
import { useSize } from './dashboard/useSize';
import '../styles/Dashboard.css';

const TABS = [['Stats', Stats], ['Downloads', Downloads], ['People', People], ['Codes', Codes]];
const CODES_TAB = 3;
// The pages inside the tabs, and which of them are about a period.
const VIEWS = {
  wanted: [Wanted, true],
  files: [AllFiles, true],
  codes: [AllCodes, true],
  ais: [AllAis, true],
  visits: [AllVisits, true],
  visit: [Visit],
  thing: [Thing, true],
  person: [Person],
  new: [NewCode],
  ready: [ReadyCode],
  key: [OneCode],
};
const WEEK = 1;

function Login({ act }) {
  const [says, setSays] = useState('');
  const [isBusy, setBusy] = useState(false);
  const fieldRef = useRef(null);
  useEffect(() => { fieldRef.current.focus(); }, []);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (isBusy || !fieldRef.current.value) return;
    setBusy(true);
    const { status } = await act({ do: 'log in', password: fieldRef.current.value });
    if (status === 200) return;
    setBusy(false);
    setSays({
      401: 'That isn\'t the password.',
      429: 'Too many tries. Wait 15 minutes.',
    }[status] || 'It can\'t be checked right now. Try again.');
    fieldRef.current?.select();
  };

  return (
    <form className="login" onSubmit={onSubmit} noValidate>
      <h1>Dashboard</h1>
      {/* so that a browser can keep the password */}
      <input type="text" name="username" value="dashboard" autoComplete="username" readOnly hidden />
      <label htmlFor="dash-password">Password</label>
      <input ref={fieldRef} id="dash-password" className="field" type="password" autoComplete="current-password" aria-invalid={Boolean(says)} />
      <button type="submit" className="main">{isBusy ? 'One moment' : 'Log in'}</button>
      <p role="status">{says}</p>
    </form>
  );
}

// What the mouse or a finger is on in a chart, right above it. data-tip has what it is, and
// on a second line the rest.
const TIP_AWAY = { mouse: 12, touch: 30 };
const TIP_EDGE = 8;
function Tip({ around }) {
  const [tip, setTip] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    const onMove = ({ target, clientX, clientY, pointerType }) => {
      const on = target.closest?.('.dash [data-tip]');
      setTip(on ? {
        words: on.dataset.tip.split('\n'), x: clientX, y: clientY, away: TIP_AWAY[pointerType] || TIP_AWAY.touch,
      } : null);
    };
    const onLeave = ({ pointerType }) => { if (pointerType === 'mouse') setTip(null); };
    const page = document.documentElement;
    page.addEventListener('pointerover', onMove);
    page.addEventListener('pointermove', onMove);
    page.addEventListener('pointerleave', onLeave);
    return () => {
      page.removeEventListener('pointerover', onMove);
      page.removeEventListener('pointermove', onMove);
      page.removeEventListener('pointerleave', onLeave);
    };
  }, []);
  useLayoutEffect(() => {
    if (!tip) return;
    const { offsetWidth: wide, offsetHeight: high, style } = ref.current;
    const frame = around.current.getBoundingClientRect();
    const left = Math.min(Math.max(tip.x - frame.left - wide / 2, TIP_EDGE), frame.width - wide - TIP_EDGE);
    const above = tip.y - tip.away - high;
    const top = above < TIP_EDGE ? tip.y + 2 * TIP_AWAY.mouse : above;
    style.transform = `translate(${Math.round(left)}px, ${Math.round(top - frame.top)}px)`;
  }, [tip, around]);
  if (!tip) return null;
  const [what, more] = tip.words;
  return <div className="tip" ref={ref}><b>{what}</b>{more}</div>;
}

const SAYS = {
  loading: '',
  'not set up': 'The dashboard isn\'t set up yet: it has no database or no password.',
  away: 'The numbers can\'t be reached right now. Trying again.',
};

// The numbers of the site, for its owner only. The page itself has none: they come from
// the server once the password is right.
function Dashboard() {
  const {
    state, isLive, data, act, loadYear,
  } = useDashboard();
  const size = useSize();
  const [look, setLook] = useLook();
  const navigate = useNavigate();
  // Which tab and which page in it: kept with the address, so going back works.
  const { key, state: at } = useLocation();
  const { tab = 0, views = [] } = at || {};
  const view = views.at(-1);
  // With enough room what is opened stands beside the tab, and otherwise in its place.
  const isBeside = size > 0;
  const [period, setPeriod] = useState(WEEK);
  // The one that was clicked, which is shown once its days are here.
  const [picked, setPicked] = useState(WEEK);
  const pickedRef = useRef(WEEK);
  const [folds, setFolds] = useState({});
  const pageRef = useRef(null);
  const numbers = useMemo(() => data && createNumbers(data), [data]);

  useEffect(() => {
    // The icon on a phone's home screen is to open this page and not the site.
    const manifest = document.querySelector('link[rel="manifest"]');
    const [title, address] = [document.title, manifest?.href];
    document.title = 'Dashboard';
    if (manifest) manifest.href = '/dashboard.json';
    return () => {
      document.title = title;
      if (manifest) manifest.href = address;
    };
  }, []);

  // Going back leads to where the page was left.
  const place = isBeside ? tab : key;
  const scrolled = useRef({});
  useLayoutEffect(() => {
    const kept = scrolled.current;
    window.scrollTo(0, kept[place] || 0);
    const onScroll = () => { kept[place] = window.scrollY; };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [place]);

  const show = (next, options) => navigate('/dashboard', { ...options, state: { tab, views, ...next } });
  const close = () => show({ views: [] });
  const dash = {
    data,
    numbers,
    size,
    period,
    picked,
    setPeriod: async (one) => {
      pickedRef.current = one;
      setPicked(one);
      if (one === YEAR) await loadYear();
      if (pickedRef.current === one) setPeriod(one);
    },
    folds,
    setFold: (name, isOpen) => setFolds((old) => ({ ...old, [name]: isOpen })),
    act,
    open: (one) => show({ views: [one] }, { replace: isBeside && Boolean(view) }),
    goTo: (one) => show({ tab: one, views: [] }),
  };

  const closeRef = useRef(close);
  closeRef.current = close;
  const isPanel = isBeside && Boolean(view);
  useEffect(() => {
    if (!isPanel) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.target.closest?.('input, textarea')) closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isPanel]);

  const tabs = (
    <div className="tabs" role="tablist">
      {TABS.map(([name], i) => (
        <button key={name} type="button" role="tab" aria-selected={i === tab} onClick={() => dash.goTo(i)}>{name}</button>
      ))}
    </div>
  );
  const live = <span className={`state${isLive ? '' : ' out'}`}>{isLive ? 'Live' : 'Not connected'}</span>;
  const back = <button type="button" className="back" onClick={() => navigate(-1)}>‹ Back</button>;
  const newCode = <button type="button" className="main small" onClick={() => dash.open({ kind: 'new' })}>New code</button>;
  const colors = <Colors look={look} onPick={setLook} />;
  const logOut = <button type="button" className="log-out" onClick={() => act({ do: 'log out' })}>Log out</button>;

  const [, Page] = TABS[tab];
  const [View, hasPeriod] = view ? VIEWS[view.kind] : [];
  const opened = view && (
    // In here one page leads to the next.
    <DashContext.Provider value={{ ...dash, open: (one) => show({ views: [...views, one] }) }}>
      <View
        key={JSON.stringify(view)}
        {...view}
        {...(view.kind === 'new' ? { onMade: (code) => show({ views: [{ kind: 'ready', code }] }, { replace: true }) } : {})}
      />
    </DashContext.Provider>
  );

  const page = () => {
    if (state === 'login') return <Login act={act} />;
    if (state !== 'ready') return <div className="grow"><Nothing>{SAYS[state]}</Nothing></div>;
    if (isBeside) {
      return (
        <>
          <header>
            {tabs}
            {live}
            {tab === CODES_TAB ? newCode : <PeriodPicks />}
            {colors}
            {logOut}
          </header>
          <div className={`frame${view ? ' has-panel' : ''}`}>
            <Page key={tab} />
            {view ? (
              <aside key={JSON.stringify(view)} className="panel" aria-label="Details">
                <div className="row">
                  {views.length > 1 ? back : <span />}
                  <button type="button" className="close" aria-label="Close" onClick={close}>×</button>
                </div>
                {opened}
              </aside>
            ) : null}
          </div>
        </>
      );
    }
    return (
      <>
        {tabs}
        <div className="row">
          {view ? back : live}
          {(view ? hasPeriod : tab !== CODES_TAB) ? <PeriodPicks /> : null}
          {!view && tab === CODES_TAB ? newCode : null}
        </div>
        {opened || <Page key={tab} />}
        {view ? null : <div className="row">{colors}{logOut}</div>}
      </>
    );
  };

  return (
    <DashContext.Provider value={dash}>
      <div className={`dash${['', ' is-wide is-half', ' is-wide is-full'][size]}`} data-look={look} ref={pageRef}>
        <main>{page()}</main>
        <Tip around={pageRef} />
      </div>
    </DashContext.Provider>
  );
}

export default Dashboard;
