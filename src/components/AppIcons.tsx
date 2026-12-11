import type { AppId } from '../types/os';

export function MacAppIcon({
  appId,
  size = 48,
  hasDiscardedContent = false,
}: {
  appId: AppId | 'trash';
  size?: number;
  hasDiscardedContent?: boolean;
}) {
  const style = { width: size, height: size };

  switch (appId) {
    case 'finder':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="finderBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#69C0FF" />
              <stop offset="100%" stopColor="#1E73E8" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#finderBg)" />
          <path d="M32 2h16c7.7 0 14 6.3 14 14v32c0 7.7-6.3 14-14 14H32c-4-12-4-48 0-60z" fill="#EEF6FF" />
          <path
            d="M32 2c-3 18-3 40 0 60"
            stroke="#1A4D8F"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            fill="none"
          />
          <rect x="19" y="21" width="3.5" height="8" rx="1.75" fill="#183153" />
          <rect x="42" y="21" width="3.5" height="8" rx="1.75" fill="#183153" />
          <path
            d="M19 42c4.5 5 21.5 5 26 0"
            stroke="#183153"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );

    case 'mail':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="mailBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5AC8FA" />
              <stop offset="100%" stopColor="#0A7AFF" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#mailBg)" />
          <rect x="11" y="18" width="42" height="28" rx="4" fill="#FFFFFF" />
          <path
            d="M12 20l20 15 20-15"
            stroke="#1D88F5"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M12 44l13-11M52 44L39 33"
            stroke="#B6D8FB"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'messages':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="msgBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#65F279" />
              <stop offset="100%" stopColor="#1DB93C" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#msgBg)" />
          <path
            d="M32 15c-11.6 0-20 7.4-20 16.5 0 4.6 2.2 8.7 5.8 11.7-.4 2.5-1.5 5.1-3.3 6.8 3.6-.1 7.2-1.4 9.7-3.1 2.4.7 5 1.1 7.8 1.1 11.6 0 20-7.4 20-16.5S43.6 15 32 15z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'dating':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="datingBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#26262B" />
              <stop offset="100%" stopColor="#121216" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#datingBg)" />
          <path
            d="M32 47.5c-.6 0-1.2-.2-1.7-.6C22 40.3 15.5 34.4 15.5 26.7c0-5.4 4.2-9.7 9.5-9.7 3 0 5.7 1.4 7 3.7 1.3-2.3 4-3.7 7-3.7 5.3 0 9.5 4.3 9.5 9.7 0 7.7-6.5 13.6-14.8 20.2-.5.4-1.1.6-1.7.6z"
            fill="#F4EDE6"
          />
          <circle cx="44" cy="20" r="3.5" fill="#E66454" />
        </svg>
      );

    case 'cover-letter':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="pagesBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFB648" />
              <stop offset="100%" stopColor="#F26F1A" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#pagesBg)" />
          <rect x="16" y="13" width="32" height="38" rx="3" fill="#FFFDF9" />
          <path d="M22 22h20M22 28h20M22 34h14" stroke="#C9B7A2" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M35 38l11-11 4 4-11 11-5 1z" fill="#3B3A36" />
        </svg>
      );

    case 'resume':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="cvBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="100%" stopColor="#DDE3EC" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#cvBg)" />
          <rect x="14" y="11" width="36" height="42" rx="3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="20" y="18" width="16" height="3.2" rx="1.5" fill="#1E293B" />
          <rect x="20" y="25" width="24" height="2" rx="1" fill="#94A3B8" />
          <rect x="20" y="31" width="24" height="2" rx="1" fill="#94A3B8" />
          <rect x="20" y="37" width="19" height="2" rx="1" fill="#94A3B8" />
          <rect x="20" y="43" width="22" height="2" rx="1" fill="#CBD5E1" />
        </svg>
      );

    case 'notes':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <rect x="2" y="2" width="60" height="60" rx="14" fill="#FFFDF6" />
          <path d="M2 16C2 8.3 8.3 2 16 2h32c7.7 0 14 6.3 14 14v4H2v-4z" fill="#FFCA28" />
          <line x1="8" y1="29" x2="56" y2="29" stroke="#E5E0D5" strokeWidth="1.3" />
          <line x1="8" y1="38" x2="56" y2="38" stroke="#E5E0D5" strokeWidth="1.3" />
          <line x1="8" y1="47" x2="56" y2="47" stroke="#E5E0D5" strokeWidth="1.3" />
        </svg>
      );

    case 'artifact':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <rect x="2" y="2" width="60" height="60" rx="14" fill="#F4F1EA" />
          <path d="M16 20h32M16 28h24M16 36h28M16 44h18" stroke="#18181B" strokeWidth="2.2" />
          <path d="M18 28h22" stroke="#DC2626" strokeWidth="1.6" strokeOpacity="0.65" />
        </svg>
      );

    case 'translation-history':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="trHistoryBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F4F5F7" />
              <stop offset="100%" stopColor="#D6DAE2" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#trHistoryBg)" />
          <circle cx="32" cy="32" r="18" fill="#FFFFFF" stroke="#64748B" strokeWidth="2.2" />
          <path
            d="M32 21v12l8 4.5"
            stroke="#1E293B"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="32" cy="32" r="2.2" fill="#007AFF" />
        </svg>
      );

    case 'translation-info':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="trInfoBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5CA8FF" />
              <stop offset="100%" stopColor="#0A66D6" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#trInfoBg)" />
          <circle cx="32" cy="32" r="17" fill="#FFFFFF" fillOpacity="0.18" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="32" cy="22.5" r="2.6" fill="#FFFFFF" />
          <rect x="29.5" y="28.5" width="5" height="16" rx="2.5" fill="#FFFFFF" />
        </svg>
      );

    case 'translation-settings':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <defs>
            <linearGradient id="trSettingsBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A1A7B3" />
              <stop offset="100%" stopColor="#626874" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#trSettingsBg)" />
          <circle cx="32" cy="32" r="13" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeDasharray="5 4.2" />
          <circle cx="32" cy="32" r="11" fill="none" stroke="#E5E7EB" strokeWidth="2.4" />
          <circle cx="32" cy="32" r="4.5" fill="#FFFFFF" />
        </svg>
      );

    case 'trash':
      return (
        <svg viewBox="0 0 64 64" style={style} className="drop-shadow-md">
          <rect x="2" y="2" width="60" height="60" rx="14" fill="#E5E7EB" fillOpacity="0.72" />
          <path
            d="M21 20h22l-2.2 27.5c-.2 2-1.8 3.5-3.8 3.5H27c-2 0-3.6-1.5-3.8-3.5L21 20z"
            fill="#F8FAFC"
            stroke="#94A3B8"
            strokeWidth="1.6"
          />
          {hasDiscardedContent && (
            <g>
              <path
                d="M23 20c1.4-4.5 5-6.2 8.2-4.2 1.8-2.6 5.6-2.4 7.4.4 2.4-.6 4.6 1.2 4.4 3.8z"
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth="1.1"
              />
              <path d="M26 24l4-2.5 3 2.5 4-2.2" stroke="#94A3B8" strokeWidth="1" fill="none" />
            </g>
          )}
          <ellipse cx="32" cy="20" rx="11" ry="2.8" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.4" />
          <path d="M27 27v17M32 27v17M37 27v17" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
}
