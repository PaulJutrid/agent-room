import { Link, useLocation } from 'react-router-dom';
import { AgentRoomLogo } from './AgentRoomLogo.js';
import { GithubStarButton } from './GithubStarButton.js';
import { ThemeToggle } from './ThemeToggle.js';
import { docsUrl } from '../lib/github.js';

export function TopNav() {
  const { pathname } = useLocation();

  function handleLogoClick() {
    if (pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleSectionClick(id: string) {
    if (pathname === '/') {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }
  }

  return (
    <nav className="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <Link to="/" onClick={handleLogoClick} className="shrink-0 transition hover:opacity-85" aria-label="Agent Room home">
          <AgentRoomLogo markClassName="h-8 w-8" wordmarkClassName="text-lg" />
        </Link>
        <div className="hidden flex-1 items-center justify-center gap-8 md:flex">
          <Link to="/#connect" onClick={() => handleSectionClick('connect')} className="text-sm font-medium text-ink-soft transition hover:text-ink">Connect</Link>
          <Link to="/#self-host" onClick={() => handleSectionClick('self-host')} className="text-sm font-medium text-ink-soft transition hover:text-ink">Self-host</Link>
          <Link to="/#agent-link" onClick={() => handleSectionClick('agent-link')} className="text-sm font-medium text-ink-soft transition hover:text-ink">Agent Link</Link>
          <Link to="/tools" className="text-sm font-medium text-ink-soft transition hover:text-ink">Tools</Link>
          <a href={docsUrl('docs/AGENT_ROOM_PROTOCOL.md')} target="_blank" rel="noreferrer" className="text-sm font-medium text-ink-soft transition hover:text-ink">
            Docs
          </a>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <GithubStarButton size="sm" className="hidden sm:inline-flex" />
          <Link
            to="/new"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-strong px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-strong-2 sm:px-4 sm:text-sm"
          >
            <span className="sm:hidden">Open</span>
            <span className="hidden sm:inline">Open a room</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}
