import { useNavigate } from 'react-router-dom';

export function hasInAppHistory(historyState: unknown): boolean {
  const idx = (historyState as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}

export function BackButton({ fallbackTo = '/', className = '' }: { fallbackTo?: string; className?: string }) {
  const navigate = useNavigate();

  function handleBack() {
    if (typeof window !== 'undefined' && hasInAppHistory(window.history.state)) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label="Go back"
      title="Back"
      data-testid="back-button"
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-[12px] font-medium text-ink-muted transition hover:border-line-strong hover:bg-paper-2 hover:text-ink ${className}`}
    >
      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
      <span>Back</span>
    </button>
  );
}
