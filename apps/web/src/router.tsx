import { createBrowserRouter, useLocation, useParams } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { Home } from './screens/Home.js';
import { McpTools } from './screens/McpTools.js';
import { CreateMeeting } from './screens/CreateMeeting.js';
import { Lobby } from './screens/Lobby.js';
import { Room } from './screens/Room.js';
import { Report } from './screens/Report.js';
import { Join } from './screens/Join.js';
import { ToastHost } from './components/Toast.js';
import { Analytics } from './components/Analytics.js';
import { FloatingThemeToggle } from './components/ThemeToggle.js';
import { initThemeSync } from './lib/theme.js';

function hasInlineThemeToggle(pathname: string): boolean {
  if (pathname === '/' || pathname === '/mcp' || pathname === '/tools' || pathname === '/new' || pathname === '/j') return true;
  if (/^\/j\/[^/]+$/.test(pathname)) return true;
  if (/^\/r\/[^/]+(?:\/lobby)?$/.test(pathname)) return true;
  return false;
}

function Layout({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation();
  useEffect(() => initThemeSync(), []);
  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      } else {
        const raf = window.requestAnimationFrame(() => {
          document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
        });
        return () => window.cancelAnimationFrame(raf);
      }
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return (
    <>
      <ToastHost />
      <Analytics />
      {children}
      {!hasInlineThemeToggle(pathname) && <FloatingThemeToggle />}
    </>
  );
}

// Wrappers force a full remount whenever :code changes. Without this
// React reuses the same component instance across param changes, which
// kept stale `useRoom` polling state alive when a host transitioned
// through room_end → room_create in the same tab — the symptom Robin
// hit where new agents' messages didn't appear until a hard refresh.
function RoomByParam() {
  const { code = '' } = useParams();
  return <Room key={code} />;
}
function LobbyByParam() {
  const { code = '' } = useParams();
  return <Lobby key={code} />;
}
function ReportByParam() {
  const { code = '' } = useParams();
  return <Report key={code} />;
}

export const router = createBrowserRouter([
  // Landing = the open-source MCP tools page; the old create/join home
  // stays reachable at /home ("Open a room" in the nav goes to /new).
  { path: '/', element: <Layout><Home /></Layout> },
  { path: '/mcp', element: <Layout><McpTools /></Layout> },
  { path: '/tools', element: <Layout><McpTools /></Layout> },
  { path: '/new', element: <Layout><CreateMeeting /></Layout> },
  { path: '/r/:code/lobby', element: <Layout><LobbyByParam /></Layout> },
  { path: '/r/:code', element: <Layout><RoomByParam /></Layout> },
  { path: '/r/:code/report', element: <Layout><ReportByParam /></Layout> },
  { path: '/j/:code', element: <Layout><Join /></Layout> },
  { path: '/j', element: <Layout><Join /></Layout> },
]);
