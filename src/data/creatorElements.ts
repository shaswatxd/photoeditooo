export type ElementCategory =
  | 'All'
  | 'Social & Creator'
  | 'Gaming & Streaming'
  | 'Sale & Badges'
  | 'Seals & Stamps'
  | 'UI & Callouts'
  | 'Typography & Titles'
  | 'Mockups & Devices'
  | 'Arrows & Pointers'
  | 'Geometric & Shapes'
  | 'VFX & Emojis'
  | 'Festive & Lifestyle'
  | 'Frames & Ribbons';

export interface CreatorElement {
  id: string;
  title: string;
  category: ElementCategory;
  tags: string[];
  width: number;
  height: number;
  svg: string;
  /** Optional remote SVG URL for live unlimited Iconify vector assets. */
  svgUrl?: string;
  /** Marks elements loaded dynamically from the online vector catalog. */
  isOnline?: boolean;
}

export const ELEMENT_CATEGORIES: ElementCategory[] = [
  'All',
  'Social & Creator',
  'Gaming & Streaming',
  'Sale & Badges',
  'Seals & Stamps',
  'UI & Callouts',
  'Typography & Titles',
  'Mockups & Devices',
  'Arrows & Pointers',
  'Geometric & Shapes',
  'VFX & Emojis',
  'Festive & Lifestyle',
  'Frames & Ribbons',
];

export const CREATOR_ELEMENTS: CreatorElement[] = [
  // ==========================================
  // 1. Social & Creator Platforms
  // ==========================================
  {
    id: 'yt-subscribe',
    title: 'YouTube Subscribe Button',
    category: 'Social & Creator',
    tags: ['youtube', 'subscribe', 'button', 'video', 'creator'],
    width: 320,
    height: 90,
    svg: `<svg viewBox="0 0 320 90" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ytGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ff0000"/>
          <stop offset="100%" stop-color="#cc0000"/>
        </linearGradient>
        <filter id="ytShadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <rect x="5" y="5" width="310" height="80" rx="40" fill="url(#ytGrad)" filter="url(#ytShadow)"/>
      <path d="M 42 30 L 42 60 L 68 45 Z" fill="#ffffff"/>
      <text x="85" y="53" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="28" letter-spacing="1">SUBSCRIBE</text>
    </svg>`,
  },
  {
    id: 'yt-play-badge',
    title: 'YouTube Play Button Badge',
    category: 'Social & Creator',
    tags: ['youtube', 'play', 'video', 'icon', 'social'],
    width: 140,
    height: 100,
    svg: `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="playShadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.5"/>
        </filter>
      </defs>
      <rect x="10" y="10" width="120" height="80" rx="24" fill="#ff0000" filter="url(#playShadow)"/>
      <path d="M 54 32 L 54 68 L 94 50 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'insta-badge',
    title: 'Instagram Gradient Icon',
    category: 'Social & Creator',
    tags: ['instagram', 'insta', 'social', 'photo', 'story'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="igGrad" x1="10%" y1="100%" x2="90%" y2="0%">
          <stop offset="0%" stop-color="#ffd521"/>
          <stop offset="25%" stop-color="#f50000"/>
          <stop offset="60%" stop-color="#b900b4"/>
          <stop offset="100%" stop-color="#4e00c2"/>
        </linearGradient>
        <filter id="igShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <rect x="10" y="10" width="100" height="100" rx="28" fill="url(#igGrad)" filter="url(#igShadow)"/>
      <rect x="26" y="26" width="68" height="68" rx="18" fill="none" stroke="#ffffff" stroke-width="7"/>
      <circle cx="60" cy="60" r="17" fill="none" stroke="#ffffff" stroke-width="7"/>
      <circle cx="78" cy="42" r="4.5" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'verified-tick',
    title: 'Verified Creator Badge',
    category: 'Social & Creator',
    tags: ['verified', 'check', 'blue tick', 'official', 'creator', 'badge'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="vfGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#00b4d8"/>
          <stop offset="100%" stop-color="#0077b6"/>
        </linearGradient>
        <filter id="vfShadow">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000000" flood-opacity="0.3"/>
        </filter>
      </defs>
      <path d="M 60 12 L 72 20 L 86 18 L 92 31 L 105 37 L 104 51 L 112 60 L 104 69 L 105 83 L 92 89 L 86 102 L 72 100 L 60 108 L 48 100 L 34 102 L 28 89 L 15 83 L 16 69 L 8 60 L 16 51 L 15 37 L 28 31 L 34 18 L 48 20 Z" fill="url(#vfGrad)" filter="url(#vfShadow)"/>
      <path d="M 38 60 L 52 74 L 84 42" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'tiktok-badge',
    title: 'TikTok Neon Icon',
    category: 'Social & Creator',
    tags: ['tiktok', 'reels', 'shorts', 'video', 'social'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="104" height="104" rx="26" fill="#010101"/>
      <path d="M 72 32 C 67 25 64 20 63 15 L 51 15 L 51 72 C 51 80 44 86 36 85 C 28 84 22 77 23 69 C 24 61 31 55 39 56 L 39 44 C 24 43 12 55 11 70 C 10 85 22 98 37 98 C 52 98 63 87 63 72 L 63 45 C 72 52 82 54 89 54 L 89 42 C 82 42 75 38 72 32 Z" fill="#25f4ee"/>
      <path d="M 76 34 C 71 27 68 22 67 17 L 55 17 L 55 74 C 55 82 48 88 40 87 C 32 86 26 79 27 71 C 28 63 35 57 43 58 L 43 46 C 28 45 16 57 15 72 C 14 87 26 100 41 100 C 56 100 67 89 67 74 L 67 47 C 76 54 86 56 93 56 L 93 44 C 86 44 79 40 76 34 Z" fill="#fe2c55"/>
      <path d="M 74 33 C 69 26 66 21 65 16 L 53 16 L 53 73 C 53 81 46 87 38 86 C 30 85 24 78 25 70 C 26 62 33 56 41 57 L 41 45 C 26 44 14 56 13 71 C 12 86 24 99 39 99 C 54 99 65 88 65 73 L 65 46 C 74 53 84 55 91 55 L 91 43 C 84 43 77 39 74 33 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'thumbs-up-like',
    title: 'Thumbs Up Like Button',
    category: 'Social & Creator',
    tags: ['like', 'thumbs up', 'social', 'creator', 'agree'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="likeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
        <filter id="likeShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
        </filter>
      </defs>
      <circle cx="60" cy="60" r="50" fill="url(#likeGrad)" filter="url(#likeShadow)"/>
      <path d="M 34 56 L 46 56 L 46 90 L 34 90 Z M 52 90 L 76 90 C 81 90 85 86 86 82 L 91 61 C 92 56 88 52 83 52 L 67 52 L 70 36 C 70 31 66 27 61 27 C 58 27 55 29 54 31 L 52 56 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'bell-notification',
    title: 'Notification Bell Alert',
    category: 'Social & Creator',
    tags: ['bell', 'notification', 'alert', 'youtube', 'subscribe'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bellGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
        <filter id="bellShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <circle cx="60" cy="60" r="50" fill="url(#bellGrad)" filter="url(#bellShadow)"/>
      <path d="M 60 28 C 51 28 44 35 44 44 L 44 58 L 36 68 L 36 74 L 84 74 L 84 68 L 76 58 L 76 44 C 76 35 69 28 60 28 Z M 53 78 C 54 82 57 85 60 85 C 63 85 66 82 67 78 Z" fill="#ffffff"/>
      <circle cx="82" cy="36" r="10" fill="#ef4444" stroke="#ffffff" stroke-width="2.5"/>
    </svg>`,
  },
  {
    id: 'x-twitter-logo',
    title: 'X Logo Badge',
    category: 'Social & Creator',
    tags: ['x', 'twitter', 'social', 'logo', 'post'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="100" height="100" rx="24" fill="#000000" stroke="#333333" stroke-width="2"/>
      <path d="M 40 34 L 56 57 L 36 82 L 44 82 L 60 62 L 72 82 L 84 82 L 67 56 L 86 34 L 78 34 L 63 51 L 52 34 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'whatsapp-badge',
    title: 'WhatsApp Contact Badge',
    category: 'Social & Creator',
    tags: ['whatsapp', 'chat', 'message', 'contact', 'social'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <circle cx="60" cy="60" r="50" fill="#25d366"/>
      <path d="M 60 25 C 41 25 25 41 25 60 C 25 66 27 72 30 78 L 26 94 L 43 90 C 48 93 54 95 60 95 C 79 95 95 79 95 60 C 95 41 79 25 60 25 Z" fill="#ffffff"/>
      <path d="M 60 29 C 43 29 29 43 29 60 C 29 66 31 71 34 76 L 31 87 L 42 84 C 47 87 53 89 60 89 C 77 89 91 75 91 60 C 91 43 77 29 60 29 Z" fill="#25d366"/>
    </svg>`,
  },

  // ==========================================
  // 2. Gaming & Streaming Overlays
  // ==========================================
  {
    id: 'live-stream-rec',
    title: 'LIVE REC Broadcast Pill',
    category: 'Gaming & Streaming',
    tags: ['live', 'rec', 'stream', 'twitch', 'broadcast', 'gaming'],
    width: 180,
    height: 60,
    svg: `<svg viewBox="0 0 180 60" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="recGlow">
          <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#ff0000" flood-opacity="0.8"/>
        </filter>
      </defs>
      <rect x="5" y="5" width="170" height="50" rx="25" fill="#111118" stroke="#ff0044" stroke-width="2.5"/>
      <circle cx="32" cy="30" r="10" fill="#ff0033" filter="url(#recGlow)"/>
      <text x="60" y="38" fill="#ffffff" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="24" letter-spacing="2">LIVE REC</text>
    </svg>`,
  },
  {
    id: 'twitch-glitch-badge',
    title: 'Twitch Streamer Badge',
    category: 'Gaming & Streaming',
    tags: ['twitch', 'stream', 'glitch', 'gaming', 'purple', 'chat'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="100" height="100" rx="24" fill="#9146ff"/>
      <polygon points="30,22 90,22 90,74 74,74 62,88 62,74 46,74 30,58" fill="#ffffff"/>
      <polygon points="36,28 84,28 84,68 70,68 58,80 58,68 36,68" fill="#9146ff"/>
      <rect x="50" y="40" width="7" height="18" rx="2" fill="#ffffff"/>
      <rect x="68" y="40" width="7" height="18" rx="2" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'discord-clyde-badge',
    title: 'Discord Community Badge',
    category: 'Gaming & Streaming',
    tags: ['discord', 'chat', 'community', 'gaming', 'voice'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="100" height="100" rx="24" fill="#5865f2"/>
      <path d="M 85 36 C 79 33 73 31 66 30 C 65 32 64 34 63 36 C 56 35 48 35 41 36 C 40 34 39 32 38 30 C 31 31 25 33 19 36 C 9 51 6 66 8 80 C 16 86 24 90 32 92 C 34 89 36 86 37 83 C 34 82 32 80 29 78 C 30 77 31 76 31 75 C 47 83 65 83 81 75 C 81 76 82 77 83 78 C 80 80 78 82 75 83 C 76 86 78 89 80 92 C 88 90 96 86 104 80 C 106 63 100 48 85 36 Z M 44 68 C 39 68 35 64 35 59 C 35 54 39 50 44 50 C 49 50 53 54 53 59 C 53 64 49 68 44 68 Z M 76 68 C 71 68 67 64 67 59 C 67 54 71 50 76 50 C 81 50 85 54 85 59 C 85 64 81 68 76 68 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'gamepad-neon-controller',
    title: 'Pro Gamepad Controller',
    category: 'Gaming & Streaming',
    tags: ['gamepad', 'controller', 'gaming', 'esports', 'playstation', 'xbox'],
    width: 140,
    height: 100,
    svg: `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="padGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3a0ca3"/>
          <stop offset="100%" stop-color="#4361ee"/>
        </linearGradient>
      </defs>
      <!-- Controller body -->
      <path d="M 40 25 C 25 25 10 40 10 65 C 10 82 22 92 36 90 L 52 75 L 88 75 L 104 90 C 118 92 130 82 130 65 C 130 40 115 25 100 25 Z" fill="url(#padGrad)" stroke="#4cc9f0" stroke-width="3" stroke-linejoin="round"/>
      <!-- D-Pad Left -->
      <rect x="30" y="46" width="6" height="18" rx="1.5" fill="#4cc9f0"/>
      <rect x="24" y="52" width="18" height="6" rx="1.5" fill="#4cc9f0"/>
      <!-- Action Buttons Right -->
      <circle cx="106" cy="48" r="4" fill="#f72585"/>
      <circle cx="114" cy="55" r="4" fill="#4cc9f0"/>
      <circle cx="98" cy="55" r="4" fill="#fee440"/>
      <circle cx="106" cy="62" r="4" fill="#06d6a0"/>
      <!-- Joysticks -->
      <circle cx="56" cy="60" r="8" fill="#111122" stroke="#4cc9f0" stroke-width="2"/>
      <circle cx="84" cy="60" r="8" fill="#111122" stroke="#4cc9f0" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'badge-gg-gamer',
    title: 'GG Good Game Sticker',
    category: 'Gaming & Streaming',
    tags: ['gg', 'good game', 'gamer', 'victory', 'esports'],
    width: 140,
    height: 100,
    svg: `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg">
      <polygon points="70,5 130,25 130,75 70,95 10,75 10,25" fill="#ff0055" stroke="#ffffff" stroke-width="4"/>
      <text x="70" y="65" fill="#ffffff" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="52" text-anchor="middle" letter-spacing="2">GG</text>
    </svg>`,
  },
  {
    id: 'badge-level-up',
    title: 'LEVEL UP Cyber Ribbon',
    category: 'Gaming & Streaming',
    tags: ['level up', 'game', 'rank', 'badge', 'neon', 'award'],
    width: 220,
    height: 80,
    svg: `<svg viewBox="0 0 220 80" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="lvlGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#ffd166"/>
          <stop offset="100%" stop-color="#06d6a0"/>
        </linearGradient>
      </defs>
      <polygon points="20,10 200,10 185,70 35,70" fill="#0d1117" stroke="url(#lvlGrad)" stroke-width="4"/>
      <text x="110" y="50" fill="url(#lvlGrad)" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="28" letter-spacing="2" text-anchor="middle">LEVEL UP!</text>
    </svg>`,
  },

  // ==========================================
  // 3. Sale & E-Commerce Badges
  // ==========================================
  {
    id: 'badge-50-off',
    title: '50% OFF Sale Badge',
    category: 'Sale & Badges',
    tags: ['50% off', 'sale', 'discount', 'badge', 'promo', 'offer'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="offGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ff0055"/>
          <stop offset="100%" stop-color="#ff5500"/>
        </linearGradient>
        <filter id="badgeShadow">
          <feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000000" flood-opacity="0.45"/>
        </filter>
      </defs>
      <polygon points="75,5 92,20 115,15 125,35 145,45 143,68 153,90 138,107 135,130 113,135 100,150 78,143 58,150 45,135 23,130 20,107 5,90 15,68 13,45 33,35 43,15 66,20" fill="url(#offGrad)" filter="url(#badgeShadow)"/>
      <circle cx="75" cy="75" r="50" fill="#ffffff"/>
      <text x="75" y="66" fill="#e60000" font-family="Arial, sans-serif" font-weight="900" font-size="34" text-anchor="middle">50%</text>
      <text x="75" y="96" fill="#111111" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="2" text-anchor="middle">OFF</text>
    </svg>`,
  },
  {
    id: 'badge-70-off-burst',
    title: '70% OFF Cyber Burst',
    category: 'Sale & Badges',
    tags: ['70% off', 'sale', 'discount', 'burst', 'mega'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <polygon points="75,2 96,18 122,12 132,36 150,48 146,74 154,98 136,116 130,140 106,144 90,158 68,148 46,156 32,138 8,130 8,104 0,80 12,58 10,32 34,24 48,6 72,14" fill="#ffee00" stroke="#000000" stroke-width="4"/>
      <circle cx="75" cy="75" r="48" fill="#e60000"/>
      <text x="75" y="68" fill="#ffee00" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="40" text-anchor="middle">70%</text>
      <text x="75" y="100" fill="#ffffff" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="24" letter-spacing="2" text-anchor="middle">OFF</text>
    </svg>`,
  },
  {
    id: 'badge-mega-sale',
    title: 'MEGA SALE Banner Ribbon',
    category: 'Sale & Badges',
    tags: ['sale', 'mega sale', 'banner', 'ribbon', 'discount'],
    width: 280,
    height: 90,
    svg: `<svg viewBox="0 0 280 90" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="saleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#ffbe0b"/>
          <stop offset="50%" stop-color="#fb5607"/>
          <stop offset="100%" stop-color="#ff006e"/>
        </linearGradient>
        <filter id="ribbonShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <polygon points="10,25 35,10 35,70 10,55 22,40" fill="#990033"/>
      <polygon points="270,25 245,10 245,70 270,55 258,40" fill="#990033"/>
      <polygon points="25,12 255,12 245,68 35,68" fill="url(#saleGrad)" filter="url(#ribbonShadow)"/>
      <polygon points="28,15 252,15 243,65 37,65" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="4,3"/>
      <text x="140" y="48" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="28" letter-spacing="3" text-anchor="middle" filter="drop-shadow(0 2px 2px rgba(0,0,0,0.5))">MEGA SALE</text>
    </svg>`,
  },
  {
    id: 'badge-hot',
    title: 'HOT Deal Flame Badge',
    category: 'Sale & Badges',
    tags: ['hot', 'flame', 'fire', 'deal', 'trending'],
    width: 140,
    height: 140,
    svg: `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fireGrad" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#d00000"/>
          <stop offset="50%" stop-color="#ff6000"/>
          <stop offset="100%" stop-color="#ffdd00"/>
        </linearGradient>
        <filter id="hotShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <circle cx="70" cy="70" r="58" fill="url(#fireGrad)" filter="url(#hotShadow)"/>
      <circle cx="70" cy="70" r="48" fill="#111111"/>
      <path d="M 70 30 C 73 45 85 52 85 64 C 85 78 72 82 72 82 C 72 82 78 74 74 68 C 70 62 62 66 62 74 C 62 82 68 88 70 90 C 58 88 52 78 52 68 C 52 54 62 45 70 30 Z" fill="url(#fireGrad)"/>
      <text x="70" y="112" fill="#ffdd00" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="2" text-anchor="middle">HOT</text>
    </svg>`,
  },
  {
    id: 'badge-limited-edition',
    title: 'Limited Edition Gold Crest',
    category: 'Sale & Badges',
    tags: ['limited edition', 'gold', 'crest', 'exclusive', 'badge'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <circle cx="75" cy="75" r="68" fill="#181a20" stroke="#f59f00" stroke-width="4"/>
      <circle cx="75" cy="75" r="58" fill="none" stroke="#f59f00" stroke-width="2" stroke-dasharray="4,3"/>
      <text x="75" y="58" fill="#f59f00" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="16" letter-spacing="2" text-anchor="middle">LIMITED</text>
      <text x="75" y="80" fill="#ffffff" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="18" letter-spacing="2" text-anchor="middle">EDITION</text>
      <polygon points="75,92 78,100 87,100 80,105 82,113 75,108 68,113 70,105 63,100 72,100" fill="#f59f00"/>
    </svg>`,
  },
  {
    id: 'badge-best-seller',
    title: 'Best Seller Gold Medal',
    category: 'Sale & Badges',
    tags: ['best seller', 'gold', 'medal', 'ribbon', 'award', 'badge'],
    width: 140,
    height: 160,
    svg: `<svg viewBox="0 0 140 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffe066"/>
          <stop offset="50%" stop-color="#fab005"/>
          <stop offset="100%" stop-color="#e67700"/>
        </linearGradient>
      </defs>
      <polygon points="50,90 35,150 55,140 70,150 65,95" fill="#c92a2a"/>
      <polygon points="90,90 105,150 85,140 70,150 75,95" fill="#a61e1e"/>
      <circle cx="70" cy="65" r="52" fill="url(#goldGrad)" stroke="#ffffff" stroke-width="3"/>
      <circle cx="70" cy="65" r="42" fill="none" stroke="#ffe066" stroke-width="2" stroke-dasharray="3,2"/>
      <text x="70" y="56" fill="#5c3b00" font-family="Arial, sans-serif" font-weight="900" font-size="13" letter-spacing="1" text-anchor="middle">BEST</text>
      <text x="70" y="74" fill="#5c3b00" font-family="Arial, sans-serif" font-weight="900" font-size="13" letter-spacing="1" text-anchor="middle">SELLER</text>
      <polygon points="70,25 73,34 82,34 75,39 77,48 70,43 63,48 65,39 58,34 67,34" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'badge-new-arrival',
    title: 'NEW Neon Starburst',
    category: 'Sale & Badges',
    tags: ['new', 'arrival', 'starburst', 'badge', 'badge'],
    width: 130,
    height: 130,
    svg: `<svg viewBox="0 0 130 130" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="newGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#00f5d4"/>
          <stop offset="100%" stop-color="#7b2cbf"/>
        </linearGradient>
      </defs>
      <polygon points="65,5 78,25 100,18 103,42 125,50 115,72 128,92 108,103 105,125 82,118 70,128 55,118 35,125 32,103 10,92 22,72 12,50 32,42 35,18 57,25" fill="url(#newGrad)"/>
      <text x="65" y="75" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="30" letter-spacing="2" text-anchor="middle">NEW</text>
    </svg>`,
  },

  // ==========================================
  // 4. Arrows & Creator Pointers
  // ==========================================
  {
    id: 'yt-red-curved-arrow',
    title: 'YouTube Thumbnail Curved Arrow',
    category: 'Arrows & Pointers',
    tags: ['arrow', 'youtube', 'thumbnail', 'red arrow', 'pointer', 'curved'],
    width: 180,
    height: 140,
    svg: `<svg viewBox="0 0 180 140" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="arrShadow">
          <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#000000" flood-opacity="0.6"/>
        </filter>
      </defs>
      <path d="M 25 115 C 40 40 100 25 125 35 L 120 15 L 165 45 L 130 85 L 130 62 C 105 52 55 65 42 118 Z" fill="#ffffff" stroke="#000000" stroke-width="6" stroke-linejoin="round" filter="url(#arrShadow)"/>
      <path d="M 28 112 C 43 43 98 28 123 38 L 118 20 L 158 45 L 128 78 L 128 58 C 102 48 56 62 44 114 Z" fill="#e60000"/>
    </svg>`,
  },
  {
    id: 'neon-cyan-pointer',
    title: 'Neon Cyan Glow Arrow',
    category: 'Arrows & Pointers',
    tags: ['arrow', 'neon', 'cyan', 'glow', 'tech', 'pointer'],
    width: 160,
    height: 100,
    svg: `<svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="neonArrGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#00f5d4"/>
          <feDropShadow dx="0" dy="0" stdDeviation="12" flood-color="#00bbf9"/>
        </filter>
      </defs>
      <path d="M 20 50 L 95 50 L 95 30 L 145 50 L 95 70 L 95 50 Z" fill="#00f5d4" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" filter="url(#neonArrGlow)"/>
    </svg>`,
  },
  {
    id: 'comic-hand-pointer',
    title: 'Hand Finger Click Pointer',
    category: 'Arrows & Pointers',
    tags: ['hand', 'pointer', 'click', 'finger', 'comic', 'cursor'],
    width: 140,
    height: 140,
    svg: `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="handShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <path d="M 55 18 C 50 18 46 22 46 28 L 46 68 C 43 65 38 64 34 66 C 30 68 28 73 30 78 L 42 108 C 46 118 56 125 68 125 L 94 125 C 106 125 116 115 116 103 L 116 78 C 116 72 111 68 105 68 C 104 68 102 68 100 70 C 99 65 94 61 88 61 C 86 61 85 62 84 63 C 82 58 77 55 72 55 L 64 55 L 64 28 C 64 22 60 18 55 18 Z" fill="#ffffff" stroke="#111111" stroke-width="7" stroke-linejoin="round" filter="url(#handShadow)"/>
      <line x1="52" y1="110" x2="52" y2="124" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
      <line x1="70" y1="110" x2="70" y2="124" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
      <line x1="88" y1="110" x2="88" y2="124" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'comic-sketch-arrow',
    title: 'Yellow Comic Scribble Arrow',
    category: 'Arrows & Pointers',
    tags: ['arrow', 'comic', 'yellow', 'sketch', 'doodle', 'highlight'],
    width: 170,
    height: 120,
    svg: `<svg viewBox="0 0 170 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="scribbleShadow">
          <feDropShadow dx="2" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.5"/>
        </filter>
      </defs>
      <path d="M 20 95 Q 60 20 115 45 L 105 25 L 155 45 L 130 90 L 122 68 Q 75 45 32 105 Z" fill="#ffee32" stroke="#222222" stroke-width="6" stroke-linejoin="round" filter="url(#scribbleShadow)"/>
    </svg>`,
  },
  {
    id: 'arrow-target-reticle',
    title: 'Target Crosshair Focus',
    category: 'Arrows & Pointers',
    tags: ['target', 'crosshair', 'focus', 'arrow', 'aim', 'bullseye'],
    width: 130,
    height: 130,
    svg: `<svg viewBox="0 0 130 130" xmlns="http://www.w3.org/2000/svg">
      <circle cx="65" cy="65" r="50" fill="none" stroke="#e03131" stroke-width="5"/>
      <circle cx="65" cy="65" r="30" fill="none" stroke="#e03131" stroke-width="4"/>
      <circle cx="65" cy="65" r="8" fill="#e03131"/>
      <line x1="65" y1="5" x2="65" y2="30" stroke="#e03131" stroke-width="5"/>
      <line x1="65" y1="100" x2="65" y2="125" stroke="#e03131" stroke-width="5"/>
      <line x1="5" y1="65" x2="30" y2="65" stroke="#e03131" stroke-width="5"/>
      <line x1="100" y1="65" x2="125" y2="65" stroke="#e03131" stroke-width="5"/>
    </svg>`,
  },

  // ==========================================
  // 5. VFX & Emojis
  // ==========================================
  {
    id: 'vfx-fire-flame',
    title: 'Blazing Fire Flame VFX',
    category: 'VFX & Emojis',
    tags: ['fire', 'flame', 'vfx', 'hot', 'lit', 'burst'],
    width: 120,
    height: 150,
    svg: `<svg viewBox="0 0 120 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="flameOut" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#d00000"/>
          <stop offset="50%" stop-color="#ff7b00"/>
          <stop offset="100%" stop-color="#ffea00"/>
        </linearGradient>
        <linearGradient id="flameIn" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#ff9e00"/>
          <stop offset="100%" stop-color="#ffffff"/>
        </linearGradient>
      </defs>
      <path d="M 60 10 C 70 35 95 50 95 85 C 95 115 80 140 60 140 C 40 140 25 115 25 85 C 25 55 45 40 50 25 C 42 45 50 65 60 70 C 60 55 52 40 60 10 Z" fill="url(#flameOut)" stroke="#330000" stroke-width="2"/>
      <path d="M 60 65 C 68 80 80 90 80 110 C 80 128 70 138 60 138 C 50 138 40 128 40 110 C 40 95 52 85 55 75 C 52 85 57 95 60 98 C 60 90 56 80 60 65 Z" fill="url(#flameIn)"/>
    </svg>`,
  },
  {
    id: 'vfx-lightning-bolt',
    title: 'Electric Lightning Bolt',
    category: 'VFX & Emojis',
    tags: ['lightning', 'bolt', 'electric', 'energy', 'power', 'flash'],
    width: 110,
    height: 160,
    svg: `<svg viewBox="0 0 110 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="boltGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fff066"/>
          <stop offset="50%" stop-color="#ffd60a"/>
          <stop offset="100%" stop-color="#ff9100"/>
        </linearGradient>
        <filter id="boltGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#ffea00" flood-opacity="0.8"/>
        </filter>
      </defs>
      <polygon points="65,10 20,80 55,80 35,150 95,65 60,65" fill="url(#boltGrad)" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" filter="url(#boltGlow)"/>
    </svg>`,
  },
  {
    id: 'vfx-golden-sparkles',
    title: 'Golden Magic Sparkles',
    category: 'VFX & Emojis',
    tags: ['sparkles', 'stars', 'magic', 'shine', 'glow', 'gold'],
    width: 140,
    height: 140,
    svg: `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="starGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="40%" stop-color="#ffd166"/>
          <stop offset="100%" stop-color="#ff9e00"/>
        </linearGradient>
      </defs>
      <path d="M 70 20 Q 70 65 25 70 Q 70 70 70 115 Q 70 70 115 70 Q 70 65 70 20 Z" fill="url(#starGrad)"/>
      <path d="M 110 15 Q 110 32 93 35 Q 110 35 110 52 Q 110 35 127 35 Q 110 32 110 15 Z" fill="url(#starGrad)"/>
      <path d="M 35 95 Q 35 107 23 110 Q 35 110 35 122 Q 35 110 47 110 Q 35 107 35 95 Z" fill="url(#starGrad)"/>
    </svg>`,
  },
  {
    id: 'vfx-crown-gold',
    title: 'Royal Golden Crown',
    category: 'VFX & Emojis',
    tags: ['crown', 'king', 'queen', 'royal', 'gold', 'winner'],
    width: 160,
    height: 110,
    svg: `<svg viewBox="0 0 160 110" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="crownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fff3bf"/>
          <stop offset="40%" stop-color="#ffd43b"/>
          <stop offset="100%" stop-color="#f59f00"/>
        </linearGradient>
        <filter id="crownShadow">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.4"/>
        </filter>
      </defs>
      <path d="M 20 85 L 25 35 L 55 60 L 80 20 L 105 60 L 135 35 L 140 85 Z" fill="url(#crownGrad)" stroke="#d9480f" stroke-width="3" stroke-linejoin="round" filter="url(#crownShadow)"/>
      <rect x="20" y="85" width="120" height="15" rx="4" fill="#f59f00" stroke="#d9480f" stroke-width="2"/>
      <circle cx="25" cy="35" r="5" fill="#e03131"/>
      <circle cx="80" cy="20" r="6" fill="#1971c2"/>
      <circle cx="135" cy="35" r="5" fill="#e03131"/>
      <circle cx="50" cy="92" r="3.5" fill="#ffffff"/>
      <circle cx="80" cy="92" r="3.5" fill="#ffffff"/>
      <circle cx="110" cy="92" r="3.5" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'vfx-100-percent',
    title: '100 Score Sticker',
    category: 'VFX & Emojis',
    tags: ['100', 'score', 'perfect', 'emoji', 'sticker', 'red'],
    width: 140,
    height: 100,
    svg: `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="scoreShadow">
          <feDropShadow dx="2" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.45"/>
        </filter>
      </defs>
      <text x="70" y="62" fill="#e03131" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="62" text-anchor="middle" letter-spacing="-2" filter="url(#scoreShadow)">100</text>
      <line x1="20" y1="76" x2="120" y2="76" stroke="#e03131" stroke-width="6" stroke-linecap="round"/>
      <line x1="20" y1="88" x2="120" y2="88" stroke="#e03131" stroke-width="6" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'emoji-cool-sunglasses',
    title: 'Cool Sunglasses Emoji',
    category: 'VFX & Emojis',
    tags: ['sunglasses', 'cool', 'emoji', 'boss', 'smile'],
    width: 130,
    height: 130,
    svg: `<svg viewBox="0 0 130 130" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="faceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffe066"/>
          <stop offset="100%" stop-color="#f59f00"/>
        </linearGradient>
      </defs>
      <circle cx="65" cy="65" r="54" fill="url(#faceGrad)" stroke="#e67700" stroke-width="3"/>
      <path d="M 40 85 C 48 102 82 102 90 85 Z" fill="#212529"/>
      <path d="M 43 85 C 50 92 80 92 87 85 Z" fill="#ffffff"/>
      <path d="M 18 52 C 28 50 56 50 62 55 C 64 55 66 55 68 55 C 74 50 102 50 112 52 C 114 53 115 56 114 59 L 106 75 C 103 82 92 86 82 82 L 67 63 L 63 63 L 48 82 C 38 86 27 82 24 75 L 16 59 C 15 56 16 53 18 52 Z" fill="#111111" stroke="#000000" stroke-width="3"/>
      <line x1="32" y1="58" x2="52" y2="72" stroke="#ffffff" stroke-width="2.5" opacity="0.6"/>
      <line x1="78" y1="58" x2="98" y2="72" stroke="#ffffff" stroke-width="2.5" opacity="0.6"/>
    </svg>`,
  },
  {
    id: 'emoji-skull-dead',
    title: 'Skull Dead Meme Sticker',
    category: 'VFX & Emojis',
    tags: ['skull', 'dead', 'laugh', 'meme', 'emoji', 'white'],
    width: 130,
    height: 130,
    svg: `<svg viewBox="0 0 130 130" xmlns="http://www.w3.org/2000/svg">
      <path d="M 65 15 C 38 15 20 35 20 65 C 20 85 35 95 40 105 L 90 105 C 95 95 110 85 110 65 C 110 35 92 15 65 15 Z" fill="#ffffff" stroke="#111111" stroke-width="6" stroke-linejoin="round"/>
      <!-- Eyes -->
      <ellipse cx="45" cy="58" rx="12" ry="16" fill="#111111"/>
      <ellipse cx="85" cy="58" rx="12" ry="16" fill="#111111"/>
      <!-- Nose -->
      <polygon points="65,72 58,84 72,84" fill="#111111"/>
      <!-- Teeth -->
      <line x1="45" y1="105" x2="45" y2="120" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
      <line x1="58" y1="105" x2="58" y2="120" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
      <line x1="72" y1="105" x2="72" y2="120" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
      <line x1="85" y1="105" x2="85" y2="120" stroke="#111111" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'vfx-comic-wow',
    title: 'Comic WOW Speech Burst',
    category: 'VFX & Emojis',
    tags: ['wow', 'comic', 'action', 'burst', 'pop art'],
    width: 170,
    height: 120,
    svg: `<svg viewBox="0 0 170 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="wowShadow">
          <feDropShadow dx="3" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.5"/>
        </filter>
      </defs>
      <polygon points="85,8 102,28 128,15 130,42 158,45 145,72 165,92 138,98 132,118 105,108 85,118 65,108 38,118 32,98 5,92 25,72 12,45 40,42 42,15 68,28" fill="#ffd43b" stroke="#111111" stroke-width="6" stroke-linejoin="round" filter="url(#wowShadow)"/>
      <text x="85" y="74" fill="#e03131" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="44" letter-spacing="1" text-anchor="middle" stroke="#ffffff" stroke-width="2">WOW!</text>
    </svg>`,
  },

  // ==========================================
  // 6. Frames & Ribbons
  // ==========================================
  {
    id: 'frame-cyberpunk-hud',
    title: 'Cyberpunk HUD Corner Frame',
    category: 'Frames & Ribbons',
    tags: ['frame', 'cyberpunk', 'hud', 'tech', 'border', 'neon'],
    width: 200,
    height: 200,
    svg: `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="hudGlow">
          <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#00f5d4"/>
        </filter>
      </defs>
      <path d="M 15 50 L 15 15 L 50 15 M 15 25 L 35 25" fill="none" stroke="#00f5d4" stroke-width="4" stroke-linecap="square" filter="url(#hudGlow)"/>
      <rect x="20" y="20" width="6" height="6" fill="#00f5d4"/>
      <path d="M 150 15 L 185 15 L 185 50 M 165 25 L 185 25" fill="none" stroke="#00f5d4" stroke-width="4" stroke-linecap="square" filter="url(#hudGlow)"/>
      <rect x="174" y="20" width="6" height="6" fill="#00f5d4"/>
      <path d="M 15 150 L 15 185 L 50 185 M 15 175 L 35 175" fill="none" stroke="#00f5d4" stroke-width="4" stroke-linecap="square" filter="url(#hudGlow)"/>
      <rect x="20" y="174" width="6" height="6" fill="#00f5d4"/>
      <path d="M 150 185 L 185 185 L 185 150 M 165 175 L 185 175" fill="none" stroke="#00f5d4" stroke-width="4" stroke-linecap="square" filter="url(#hudGlow)"/>
      <rect x="174" y="174" width="6" height="6" fill="#00f5d4"/>
      <line x1="85" y1="15" x2="115" y2="15" stroke="#00f5d4" stroke-width="2" stroke-dasharray="4,4"/>
      <line x1="85" y1="185" x2="115" y2="185" stroke="#00f5d4" stroke-width="2" stroke-dasharray="4,4"/>
    </svg>`,
  },
  {
    id: 'speech-bubble-comic',
    title: 'Comic Speech Balloon',
    category: 'Frames & Ribbons',
    tags: ['speech', 'bubble', 'balloon', 'comic', 'dialogue', 'chat'],
    width: 180,
    height: 130,
    svg: `<svg viewBox="0 0 180 130" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="bubbleShadow">
          <feDropShadow dx="2" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.35"/>
        </filter>
      </defs>
      <path d="M 25 20 C 15 20 10 28 10 40 L 10 75 C 10 88 18 95 30 95 L 45 95 L 35 120 L 70 95 L 150 95 C 162 95 170 88 170 75 L 170 40 C 170 28 162 20 150 20 Z" fill="#ffffff" stroke="#111111" stroke-width="6" stroke-linejoin="round" filter="url(#bubbleShadow)"/>
    </svg>`,
  },
  {
    id: 'neon-badge-pill',
    title: 'Futuristic Neon Pill Frame',
    category: 'Frames & Ribbons',
    tags: ['frame', 'pill', 'neon', 'badge', 'border', 'purple'],
    width: 240,
    height: 80,
    svg: `<svg viewBox="0 0 240 80" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="pillGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f72585"/>
          <stop offset="100%" stop-color="#7209b7"/>
        </linearGradient>
        <filter id="pillGlow">
          <feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#f72585" flood-opacity="0.8"/>
        </filter>
      </defs>
      <rect x="8" y="8" width="224" height="64" rx="32" fill="#0d0d1a" stroke="url(#pillGrad)" stroke-width="4" filter="url(#pillGlow)"/>
      <circle cx="32" cy="40" r="6" fill="#f72585"/>
      <circle cx="208" cy="40" r="6" fill="#7209b7"/>
    </svg>`,
  },

  // ==========================================
  // 7. Pro Seals & Stamps
  // ==========================================
  {
    id: 'seal-4k-ultra-hd',
    title: '4K ULTRA HD Studio Badge',
    category: 'Seals & Stamps',
    tags: ['4k', 'ultra hd', 'video', 'resolution', 'cinema', 'badge', 'pro'],
    width: 220,
    height: 90,
    svg: `<svg viewBox="0 0 220 90" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="8" width="212" height="74" rx="10" fill="#0f1117" stroke="#eab308" stroke-width="3"/>
      <rect x="12" y="16" width="84" height="58" rx="6" fill="#eab308"/>
      <text x="54" y="56" fill="#0f1117" font-family="Arial, sans-serif" font-weight="900" font-size="38" text-anchor="middle">4K</text>
      <text x="152" y="42" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="19" letter-spacing="1.5" text-anchor="middle">ULTRA HD</text>
      <rect x="108" y="52" width="88" height="16" rx="3" fill="#1e293b"/>
      <text x="152" y="64" fill="#eab308" font-family="Arial, sans-serif" font-weight="700" font-size="10" letter-spacing="2" text-anchor="middle">HDR 60FPS</text>
    </svg>`,
  },
  {
    id: 'seal-approved-stamp',
    title: 'APPROVED Grungy Rubber Stamp',
    category: 'Seals & Stamps',
    tags: ['approved', 'stamp', 'verified', 'official', 'seal', 'green'],
    width: 220,
    height: 100,
    svg: `<svg viewBox="0 0 220 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-6 110 50)">
        <rect x="10" y="14" width="200" height="72" rx="10" fill="none" stroke="#10b981" stroke-width="6"/>
        <rect x="18" y="22" width="184" height="56" rx="5" fill="none" stroke="#10b981" stroke-width="2" stroke-dasharray="6,3"/>
        <text x="110" y="60" fill="#10b981" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="34" letter-spacing="4" text-anchor="middle">APPROVED</text>
      </g>
    </svg>`,
  },
  {
    id: 'seal-confidential-stamp',
    title: 'TOP SECRET Confidential Stamp',
    category: 'Seals & Stamps',
    tags: ['top secret', 'confidential', 'classified', 'stamp', 'red', 'alert'],
    width: 220,
    height: 100,
    svg: `<svg viewBox="0 0 220 100" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-5 110 50)">
        <rect x="8" y="14" width="204" height="72" rx="8" fill="#ef4444" fill-opacity="0.12" stroke="#ef4444" stroke-width="6"/>
        <rect x="16" y="22" width="188" height="56" rx="4" fill="none" stroke="#ef4444" stroke-width="2"/>
        <text x="110" y="60" fill="#ef4444" font-family="'Impact', Arial, sans-serif" font-weight="900" font-size="32" letter-spacing="3" text-anchor="middle">TOP SECRET</text>
      </g>
    </svg>`,
  },
  {
    id: 'seal-award-laurel',
    title: 'Editors Choice Laurel Wreath',
    category: 'Seals & Stamps',
    tags: ['award', 'laurel', 'wreath', 'winner', 'gold', 'editors choice', 'cinema'],
    width: 180,
    height: 150,
    svg: `<svg viewBox="0 0 180 150" xmlns="http://www.w3.org/2000/svg">
      <path d="M 65 125 C 30 110 18 72 28 32 C 36 45 42 75 65 115 Z" fill="#f59e0b" opacity="0.9"/>
      <path d="M 115 125 C 150 110 162 72 152 32 C 144 45 138 75 115 115 Z" fill="#f59e0b" opacity="0.9"/>
      <circle cx="90" cy="30" r="5" fill="#fbbf24"/>
      <polygon points="90,42 94,50 103,50 96,55 98,64 90,59 82,64 84,55 77,50 86,50" fill="#fbbf24"/>
      <text x="90" y="84" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="14" letter-spacing="2" text-anchor="middle">OFFICIAL</text>
      <text x="90" y="102" fill="#fbbf24" font-family="Arial, sans-serif" font-weight="900" font-size="16" letter-spacing="1.5" text-anchor="middle">SELECTION</text>
      <line x1="55" y1="114" x2="125" y2="114" stroke="#fbbf24" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'seal-five-stars',
    title: '5-Star Verified Rating Bar',
    category: 'Seals & Stamps',
    tags: ['5 stars', 'rating', 'review', 'stars', 'gold', 'trust', 'badge'],
    width: 240,
    height: 70,
    svg: `<svg viewBox="0 0 240 70" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="6" width="232" height="58" rx="29" fill="#111827" stroke="#374151" stroke-width="2.5"/>
      <g fill="#fbbf24" transform="translate(22, 19)">
        <polygon points="16,2 20,11 30,12 22,19 24,29 16,24 8,29 10,19 2,12 12,11"/>
        <polygon points="56,2 60,11 70,12 62,19 64,29 56,24 48,29 50,19 42,12 52,11"/>
        <polygon points="96,2 100,11 110,12 102,19 104,29 96,24 88,29 90,19 82,12 92,11"/>
        <polygon points="136,2 140,11 150,12 142,19 144,29 136,24 128,29 130,19 122,12 132,11"/>
        <polygon points="176,2 180,11 190,12 182,19 184,29 176,24 168,29 170,19 162,12 172,11"/>
      </g>
    </svg>`,
  },
  {
    id: 'seal-100-original',
    title: '100% Authentic Seal',
    category: 'Seals & Stamps',
    tags: ['authentic', '100%', 'original', 'guarantee', 'quality', 'seal'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <circle cx="75" cy="75" r="66" fill="#0f172a" stroke="#38bdf8" stroke-width="4"/>
      <circle cx="75" cy="75" r="56" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5,3"/>
      <text x="75" y="64" fill="#38bdf8" font-family="Arial, sans-serif" font-weight="900" font-size="28" text-anchor="middle">100%</text>
      <text x="75" y="88" fill="#ffffff" font-family="Arial, sans-serif" font-weight="800" font-size="14" letter-spacing="2" text-anchor="middle">AUTHENTIC</text>
      <text x="75" y="106" fill="#94a3b8" font-family="Arial, sans-serif" font-weight="700" font-size="10" letter-spacing="1.5" text-anchor="middle">STUDIO GRADE</text>
    </svg>`,
  },
  {
    id: 'seal-pro-badge',
    title: 'PRO Edition Metallic Pill',
    category: 'Seals & Stamps',
    tags: ['pro', 'edition', 'premium', 'vip', 'badge', 'tag'],
    width: 160,
    height: 70,
    svg: `<svg viewBox="0 0 160 70" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="proPill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#6366f1"/>
        </linearGradient>
      </defs>
      <rect x="6" y="8" width="148" height="54" rx="14" fill="url(#proPill)" stroke="#ffffff" stroke-width="2.5"/>
      <text x="80" y="45" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="30" letter-spacing="4" text-anchor="middle">PRO</text>
    </svg>`,
  },

  // ==========================================
  // 8. UI, Wireframes & Callouts
  // ==========================================
  {
    id: 'ui-audio-waveform',
    title: 'Podcast Audio Waveform Player',
    category: 'UI & Callouts',
    tags: ['audio', 'waveform', 'music', 'podcast', 'sound', 'player', 'ui'],
    width: 260,
    height: 80,
    svg: `<svg viewBox="0 0 260 80" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="8" width="252" height="64" rx="32" fill="#0f172a" stroke="#334155" stroke-width="2.5"/>
      <circle cx="38" cy="40" r="20" fill="#3b82f6"/>
      <polygon points="33,30 33,50 49,40" fill="#ffffff"/>
      <g fill="#38bdf8">
        <rect x="74" y="30" width="4" height="20" rx="2"/>
        <rect x="84" y="22" width="4" height="36" rx="2"/>
        <rect x="94" y="28" width="4" height="24" rx="2"/>
        <rect x="104" y="18" width="4" height="44" rx="2"/>
        <rect x="114" y="25" width="4" height="30" rx="2"/>
        <rect x="124" y="32" width="4" height="16" rx="2"/>
        <rect x="134" y="20" width="4" height="40" rx="2"/>
        <rect x="144" y="26" width="4" height="28" rx="2"/>
      </g>
      <g fill="#475569">
        <rect x="154" y="30" width="4" height="20" rx="2"/>
        <rect x="164" y="24" width="4" height="32" rx="2"/>
        <rect x="174" y="32" width="4" height="16" rx="2"/>
        <rect x="184" y="28" width="4" height="24" rx="2"/>
        <rect x="194" y="34" width="4" height="12" rx="2"/>
      </g>
      <text x="224" y="44" fill="#94a3b8" font-family="monospace" font-weight="700" font-size="13" text-anchor="middle">02:45</text>
    </svg>`,
  },
  {
    id: 'ui-search-bar',
    title: 'Modern Search Bar Pill',
    category: 'UI & Callouts',
    tags: ['search', 'bar', 'google', 'input', 'ui', 'prompt', 'web'],
    width: 280,
    height: 70,
    svg: `<svg viewBox="0 0 280 70" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="10" width="268" height="50" rx="25" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
      <circle cx="34" cy="33" r="9" fill="none" stroke="#64748b" stroke-width="3"/>
      <line x1="41" y1="40" x2="48" y2="47" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
      <text x="62" y="40" fill="#334155" font-family="Arial, sans-serif" font-weight="600" font-size="16">Search anything...</text>
      <rect x="218" y="18" width="48" height="34" rx="17" fill="#2563eb"/>
      <path d="M 236 35 L 248 35 M 243 30 L 248 35 L 243 40" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'ui-location-pin',
    title: 'Map Location Check-In Pin',
    category: 'UI & Callouts',
    tags: ['location', 'map', 'pin', 'gps', 'travel', 'place', 'marker'],
    width: 120,
    height: 150,
    svg: `<svg viewBox="0 0 120 150" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="60" cy="136" rx="24" ry="6" fill="#000000" opacity="0.35"/>
      <path d="M 60 12 C 32 12 12 32 12 60 C 12 94 60 134 60 134 C 60 134 108 94 108 60 C 108 32 88 12 60 12 Z" fill="#ef4444" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="60" cy="58" r="18" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'ui-price-callout',
    title: 'Product Price Callout Tag',
    category: 'UI & Callouts',
    tags: ['price', 'tag', 'callout', 'shop', 'product', 'ecommerce', 'label'],
    width: 200,
    height: 90,
    svg: `<svg viewBox="0 0 200 90" xmlns="http://www.w3.org/2000/svg">
      <circle cx="20" cy="45" r="8" fill="#38bdf8" stroke="#ffffff" stroke-width="3"/>
      <line x1="28" y1="45" x2="54" y2="45" stroke="#ffffff" stroke-width="2.5"/>
      <rect x="54" y="14" width="138" height="62" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2.5"/>
      <text x="68" y="36" fill="#94a3b8" font-family="Arial, sans-serif" font-weight="700" font-size="11" letter-spacing="1">NEW RELEASE</text>
      <text x="68" y="62" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="24">$49.99</text>
    </svg>`,
  },
  {
    id: 'ui-macos-window',
    title: 'Desktop App Window Frame',
    category: 'UI & Callouts',
    tags: ['window', 'macos', 'browser', 'mockup', 'frame', 'ui', 'code'],
    width: 260,
    height: 170,
    svg: `<svg viewBox="0 0 260 170" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="248" height="158" rx="12" fill="#0f172a" stroke="#334155" stroke-width="3"/>
      <path d="M 6 18 C 6 11 11 6 18 6 L 242 6 C 249 6 254 11 254 18 L 254 34 L 6 34 Z" fill="#1e293b"/>
      <circle cx="22" cy="20" r="5" fill="#ef4444"/>
      <circle cx="38" cy="20" r="5" fill="#f59e0b"/>
      <circle cx="54" cy="20" r="5" fill="#10b981"/>
      <line x1="6" y1="34" x2="254" y2="34" stroke="#334155" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'ui-notification-toast',
    title: 'Social Notification Alert Card',
    category: 'UI & Callouts',
    tags: ['notification', 'alert', 'message', 'toast', 'social', 'ui'],
    width: 260,
    height: 84,
    svg: `<svg viewBox="0 0 260 84" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="248" height="68" rx="14" fill="#1e293b" stroke="#475569" stroke-width="2"/>
      <circle cx="38" cy="42" r="18" fill="#10b981"/>
      <path d="M 30 42 L 36 48 L 48 36" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="68" y="37" fill="#ffffff" font-family="Arial, sans-serif" font-weight="800" font-size="14">Payment Received</text>
      <text x="68" y="55" fill="#94a3b8" font-family="Arial, sans-serif" font-weight="500" font-size="12">+$1,250.00 deposited just now</text>
    </svg>`,
  },

  // ==========================================
  // 9. Geometric, Brutalist & Bauhaus Shapes
  // ==========================================
  {
    id: 'geo-brutalist-star',
    title: 'Neo-Brutalist 12-Point Starburst',
    category: 'Geometric & Shapes',
    tags: ['brutalist', 'starburst', 'geometric', 'y2k', 'spark', 'shape', 'abstract'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <polygon points="75,5 88,45 125,18 103,55 145,55 110,78 145,102 102,98 122,135 86,108 75,145 64,108 28,135 48,98 5,102 40,78 5,55 47,55 25,18 62,45" fill="#a855f7" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'geo-swiss-crosshair',
    title: 'Swiss Design Grid Crosshair',
    category: 'Geometric & Shapes',
    tags: ['swiss', 'grid', 'crosshair', 'geometric', 'minimal', 'tech', 'hud'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <circle cx="75" cy="75" r="56" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
      <circle cx="75" cy="75" r="32" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4,4"/>
      <line x1="8" y1="75" x2="142" y2="75" stroke="#38bdf8" stroke-width="2"/>
      <line x1="75" y1="8" x2="75" y2="142" stroke="#38bdf8" stroke-width="2"/>
      <rect x="69" y="69" width="12" height="12" fill="none" stroke="#ffffff" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'geo-wireframe-globe',
    title: 'Y2K Cyber Wireframe Globe',
    category: 'Geometric & Shapes',
    tags: ['globe', 'wireframe', 'y2k', 'cyber', 'world', 'grid', 'geometric'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <circle cx="75" cy="75" r="62" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <ellipse cx="75" cy="75" rx="36" ry="62" fill="none" stroke="#38bdf8" stroke-width="2"/>
      <ellipse cx="75" cy="75" rx="14" ry="62" fill="none" stroke="#38bdf8" stroke-width="1.5"/>
      <ellipse cx="75" cy="75" rx="62" ry="36" fill="none" stroke="#38bdf8" stroke-width="2"/>
      <ellipse cx="75" cy="75" rx="62" ry="14" fill="none" stroke="#38bdf8" stroke-width="1.5"/>
      <line x1="13" y1="75" x2="137" y2="75" stroke="#38bdf8" stroke-width="2"/>
      <line x1="75" y1="13" x2="75" y2="137" stroke="#38bdf8" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'geo-halftone-wave',
    title: 'Geometric Concentric Rings',
    category: 'Geometric & Shapes',
    tags: ['rings', 'circles', 'concentric', 'geometric', 'pattern', 'minimal'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <circle cx="75" cy="75" r="64" fill="none" stroke="#f43f5e" stroke-width="3"/>
      <circle cx="75" cy="75" r="50" fill="none" stroke="#f43f5e" stroke-width="3" opacity="0.85"/>
      <circle cx="75" cy="75" r="36" fill="none" stroke="#f43f5e" stroke-width="3" opacity="0.7"/>
      <circle cx="75" cy="75" r="22" fill="none" stroke="#f43f5e" stroke-width="3" opacity="0.55"/>
      <circle cx="75" cy="75" r="8" fill="#f43f5e"/>
    </svg>`,
  },
  {
    id: 'geo-bauhaus-arch',
    title: 'Bauhaus Studio Arch & Sun',
    category: 'Geometric & Shapes',
    tags: ['bauhaus', 'arch', 'minimal', 'art', 'poster', 'geometric'],
    width: 140,
    height: 170,
    svg: `<svg viewBox="0 0 140 170" xmlns="http://www.w3.org/2000/svg">
      <path d="M 20 155 L 20 75 A 50 50 0 0 1 120 75 L 120 155 Z" fill="#f97316"/>
      <circle cx="70" cy="65" r="26" fill="#fef08a"/>
      <path d="M 40 155 A 30 30 0 0 1 100 155 Z" fill="#0f172a"/>
    </svg>`,
  },
  {
    id: 'geo-synthwave-sun',
    title: 'Synthwave Retro Horizon Sun',
    category: 'Geometric & Shapes',
    tags: ['synthwave', 'retrowave', 'sun', 'sunset', '80s', 'neon', 'vaporwave'],
    width: 160,
    height: 160,
    svg: `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="synthSun" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="50%" stop-color="#f97316"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </linearGradient>
        <clipPath id="sunClip">
          <circle cx="80" cy="80" r="64"/>
        </clipPath>
      </defs>
      <g clip-path="url(#sunClip)">
        <rect x="10" y="10" width="140" height="78" fill="url(#synthSun)"/>
        <rect x="10" y="92" width="140" height="10" fill="url(#synthSun)"/>
        <rect x="10" y="107" width="140" height="9" fill="url(#synthSun)"/>
        <rect x="10" y="121" width="140" height="7" fill="url(#synthSun)"/>
        <rect x="10" y="133" width="140" height="6" fill="url(#synthSun)"/>
      </g>
    </svg>`,
  },

  // ==========================================
  // 10. Additional Arrows, Frames & Camera Overlays
  // ==========================================
  {
    id: 'arrow-dashed-loop',
    title: 'Dashed Loop Motion Arrow',
    category: 'Arrows & Pointers',
    tags: ['arrow', 'dashed', 'loop', 'curve', 'tutorial', 'pointer'],
    width: 180,
    height: 120,
    svg: `<svg viewBox="0 0 180 120" xmlns="http://www.w3.org/2000/svg">
      <path d="M 18 95 C 45 25, 115 25, 152 68" fill="none" stroke="#38bdf8" stroke-width="5" stroke-dasharray="10,7" stroke-linecap="round"/>
      <polygon points="164,80 136,72 156,52" fill="#38bdf8"/>
    </svg>`,
  },
  {
    id: 'arrow-dimension-line',
    title: 'Technical Dimension Spec Line',
    category: 'Arrows & Pointers',
    tags: ['dimension', 'measure', 'spec', 'blueprint', 'arrow', 'technical'],
    width: 240,
    height: 60,
    svg: `<svg viewBox="0 0 240 60" xmlns="http://www.w3.org/2000/svg">
      <line x1="16" y1="14" x2="16" y2="46" stroke="#38bdf8" stroke-width="3"/>
      <line x1="224" y1="14" x2="224" y2="46" stroke="#38bdf8" stroke-width="3"/>
      <line x1="22" y1="30" x2="82" y2="30" stroke="#38bdf8" stroke-width="2.5"/>
      <line x1="158" y1="30" x2="218" y2="30" stroke="#38bdf8" stroke-width="2.5"/>
      <polygon points="18,30 30,24 30,36" fill="#38bdf8"/>
      <polygon points="222,30 210,24 210,36" fill="#38bdf8"/>
      <rect x="86" y="16" width="68" height="28" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <text x="120" y="34" fill="#ffffff" font-family="monospace" font-weight="700" font-size="13" text-anchor="middle">1920 px</text>
    </svg>`,
  },
  {
    id: 'frame-viewfinder-rec',
    title: 'DSLR Camera Viewfinder Overlay',
    category: 'Frames & Ribbons',
    tags: ['camera', 'viewfinder', 'rec', 'dslr', 'frame', 'overlay', 'video'],
    width: 240,
    height: 160,
    svg: `<svg viewBox="0 0 240 160" xmlns="http://www.w3.org/2000/svg">
      <path d="M 14 40 L 14 14 L 40 14 M 200 14 L 226 14 L 226 40 M 14 120 L 14 146 L 40 146 M 200 146 L 226 146 L 226 120" fill="none" stroke="#ffffff" stroke-width="3.5"/>
      <line x1="110" y1="80" x2="130" y2="80" stroke="#ffffff" stroke-width="1.5" opacity="0.8"/>
      <line x1="120" y1="70" x2="120" y2="90" stroke="#ffffff" stroke-width="1.5" opacity="0.8"/>
      <circle cx="32" cy="30" r="6" fill="#ef4444"/>
      <text x="44" y="34" fill="#ffffff" font-family="monospace" font-weight="700" font-size="12">REC</text>
      <text x="180" y="34" fill="#ffffff" font-family="monospace" font-weight="700" font-size="11">ISO 400</text>
      <text x="26" y="136" fill="#ffffff" font-family="monospace" font-weight="700" font-size="11">1/120  F2.8</text>
      <rect x="188" y="125" width="24" height="12" rx="2" fill="none" stroke="#ffffff" stroke-width="2"/>
      <rect x="191" y="128" width="16" height="6" fill="#10b981"/>
    </svg>`,
  },
  {
    id: 'frame-polaroid-card',
    title: 'Instant Polaroid Photo Frame',
    category: 'Frames & Ribbons',
    tags: ['polaroid', 'instant', 'photo', 'frame', 'border', 'vintage'],
    width: 180,
    height: 220,
    svg: `<svg viewBox="0 0 180 220" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="160" height="200" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="22" y="22" width="136" height="136" fill="#0f172a" fill-opacity="0.15" stroke="#94a3b8" stroke-width="1.5"/>
    </svg>`,
  },
  {
    id: 'frame-luxury-gold',
    title: 'Art Deco Luxury Gold Frame',
    category: 'Frames & Ribbons',
    tags: ['gold', 'luxury', 'art deco', 'frame', 'border', 'vintage', 'elegant'],
    width: 200,
    height: 200,
    svg: `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <rect x="12" y="12" width="176" height="176" fill="none" stroke="#eab308" stroke-width="3"/>
      <rect x="20" y="20" width="160" height="160" fill="none" stroke="#eab308" stroke-width="1.5"/>
      <rect x="12" y="12" width="22" height="22" fill="none" stroke="#eab308" stroke-width="2.5"/>
      <rect x="166" y="12" width="22" height="22" fill="none" stroke="#eab308" stroke-width="2.5"/>
      <rect x="12" y="166" width="22" height="22" fill="none" stroke="#eab308" stroke-width="2.5"/>
      <rect x="166" y="166" width="22" height="22" fill="none" stroke="#eab308" stroke-width="2.5"/>
    </svg>`,
  },

  // ==========================================
  // 10. Extra Social & Creator Components
  // ==========================================
  {
    id: 'social-whatsapp-badge',
    title: 'WhatsApp Chat Badge',
    category: 'Social & Creator',
    tags: ['whatsapp', 'chat', 'message', 'social', 'contact', 'green'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="waGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#4ade80"/>
          <stop offset="100%" stop-color="#16a34a"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="50" fill="url(#waGrad)"/>
      <path d="M 60 28 C 42 28 28 42 28 59 C 28 65 30 71 33 76 L 28 92 L 45 87 C 50 90 55 91 60 91 C 78 91 92 77 92 59 C 92 42 78 28 60 28 Z" fill="none" stroke="#ffffff" stroke-width="6" stroke-linejoin="round"/>
      <path d="M 48 47 C 46 47 44 50 44 53 C 44 62 54 73 66 75 C 70 76 74 73 75 70 C 75 68 74 66 71 65 L 66 63 C 64 62 63 63 61 65 C 58 64 54 60 53 57 C 55 55 55 54 54 52 L 52 48 C 51 47 50 47 48 47 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'social-x-badge',
    title: 'X (Twitter) Dark Icon',
    category: 'Social & Creator',
    tags: ['x', 'twitter', 'social', 'post', 'handle', 'creator'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="100" height="100" rx="24" fill="#09090b" stroke="#3f3f46" stroke-width="3"/>
      <path d="M 34 32 L 50 32 L 62 50 L 77 32 L 87 32 L 67 56 L 90 88 L 74 88 L 60 67 L 42 88 L 32 88 L 54 62 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'social-linkedin-badge',
    title: 'LinkedIn Pro Badge',
    category: 'Social & Creator',
    tags: ['linkedin', 'work', 'business', 'career', 'social', 'profile'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="100" height="100" rx="22" fill="#0a66c2"/>
      <circle cx="38" cy="39" r="7" fill="#ffffff"/>
      <rect x="32" y="52" width="12" height="36" rx="2" fill="#ffffff"/>
      <path d="M 54 52 L 65 52 L 65 57 C 68 53 73 51 79 51 C 89 51 94 58 94 69 L 94 88 L 82 88 L 82 71 C 82 65 79 62 74 62 C 69 62 66 65 66 71 L 66 88 L 54 88 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'social-discord-pill',
    title: 'Join Discord Community Pill',
    category: 'Social & Creator',
    tags: ['discord', 'community', 'gaming', 'server', 'join', 'pill'],
    width: 300,
    height: 82,
    svg: `<svg viewBox="0 0 300 82" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="discGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#5865f2"/>
          <stop offset="100%" stop-color="#4752c4"/>
        </linearGradient>
      </defs>
      <rect x="6" y="8" width="288" height="66" rx="33" fill="url(#discGrad)"/>
      <circle cx="48" cy="41" r="20" fill="#ffffff" fill-opacity="0.18"/>
      <circle cx="42" cy="41" r="4" fill="#ffffff"/>
      <circle cx="54" cy="41" r="4" fill="#ffffff"/>
      <path d="M 38 51 Q 48 56 58 51" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      <text x="82" y="48" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="1">JOIN DISCORD</text>
    </svg>`,
  },
  {
    id: 'social-bell-notify',
    title: 'Notification Bell Ring Badge',
    category: 'Social & Creator',
    tags: ['bell', 'notify', 'youtube', 'alert', 'subscribe', 'ring'],
    width: 120,
    height: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <circle cx="60" cy="60" r="50" fill="#1e293b" stroke="#f59e0b" stroke-width="4"/>
      <path d="M 60 28 C 46 28 38 38 38 52 L 38 68 L 30 78 L 90 78 L 82 68 L 82 52 C 82 38 74 28 60 28 Z" fill="#fbbf24"/>
      <circle cx="60" cy="86" r="7" fill="#f59e0b"/>
      <circle cx="84" cy="36" r="10" fill="#ef4444" stroke="#1e293b" stroke-width="3"/>
    </svg>`,
  },
  {
    id: 'social-link-in-bio',
    title: 'Link In Bio Pill',
    category: 'Social & Creator',
    tags: ['link', 'bio', 'instagram', 'reels', 'tiktok', 'cta', 'pill'],
    width: 280,
    height: 76,
    svg: `<svg viewBox="0 0 280 76" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bioGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ec4899"/>
          <stop offset="100%" stop-color="#8b5cf6"/>
        </linearGradient>
      </defs>
      <rect x="6" y="8" width="268" height="60" rx="30" fill="url(#bioGrad)"/>
      <circle cx="40" cy="38" r="16" fill="#ffffff" fill-opacity="0.22"/>
      <path d="M 34 38 L 46 38 M 41 32 L 47 38 L 41 44" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="72" y="45" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="1.2">LINK IN BIO</text>
    </svg>`,
  },

  // ==========================================
  // 11. Typography & Titles
  // ==========================================
  {
    id: 'typo-breaking-news',
    title: 'Breaking News Banner',
    category: 'Typography & Titles',
    tags: ['breaking', 'news', 'headline', 'ticker', 'banner', 'youtube', 'thumbnail'],
    width: 360,
    height: 86,
    svg: `<svg viewBox="0 0 360 86" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="10" width="352" height="66" rx="6" fill="#dc2626"/>
      <polygon points="4,10 132,10 116,76 4,76" fill="#991b1b"/>
      <circle cx="28" cy="43" r="8" fill="#fef08a"/>
      <text x="44" y="51" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="22">LIVE</text>
      <text x="136" y="52" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="26" letter-spacing="1">BREAKING NEWS</text>
    </svg>`,
  },
  {
    id: 'typo-vs-battle',
    title: 'VS Battle Emblem',
    category: 'Typography & Titles',
    tags: ['vs', 'versus', 'battle', 'compare', 'comparison', 'thumbnail', 'gaming'],
    width: 180,
    height: 180,
    svg: `<svg viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="vsGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f97316"/>
          <stop offset="100%" stop-color="#ef4444"/>
        </linearGradient>
      </defs>
      <polygon points="90,10 162,48 162,132 90,170 18,132 18,48" fill="#0f172a" stroke="url(#vsGrad)" stroke-width="7"/>
      <line x1="114" y1="24" x2="66" y2="156" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
      <text x="90" y="108" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="60">VS</text>
    </svg>`,
  },
  {
    id: 'typo-top-10',
    title: 'TOP 10 Thumbnail Ribbon',
    category: 'Typography & Titles',
    tags: ['top 10', 'list', 'ranking', 'youtube', 'thumbnail', 'title'],
    width: 220,
    height: 90,
    svg: `<svg viewBox="0 0 220 90" xmlns="http://www.w3.org/2000/svg">
      <polygon points="12,12 210,12 196,78 4,78" fill="#facc15" stroke="#09090b" stroke-width="5"/>
      <text x="108" y="57" text-anchor="middle" fill="#09090b" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="38" letter-spacing="1">TOP 10</text>
    </svg>`,
  },
  {
    id: 'typo-before-after',
    title: 'Before / After Split Pill',
    category: 'Typography & Titles',
    tags: ['before', 'after', 'compare', 'edit', 'retouch', 'retouching', 'pill'],
    width: 300,
    height: 74,
    svg: `<svg viewBox="0 0 300 74" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="10" width="288" height="54" rx="27" fill="#18181b" stroke="#3f3f46" stroke-width="2.5"/>
      <path d="M 150 10 L 267 10 A 27 27 0 0 1 267 64 L 150 64 Z" fill="#0ea5e9"/>
      <text x="78" y="44" text-anchor="middle" fill="#e4e4e7" font-family="Arial, sans-serif" font-weight="800" font-size="18" letter-spacing="1">BEFORE</text>
      <text x="222" y="44" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="18" letter-spacing="1">AFTER</text>
    </svg>`,
  },
  {
    id: 'typo-pro-tip',
    title: 'PRO TIP Callout Tag',
    category: 'Typography & Titles',
    tags: ['pro tip', 'tutorial', 'guide', 'note', 'highlight', 'badge'],
    width: 240,
    height: 76,
    svg: `<svg viewBox="0 0 240 76" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="10" width="228" height="56" rx="14" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
      <rect x="14" y="18" width="66" height="40" rx="8" fill="#38bdf8"/>
      <text x="47" y="45" text-anchor="middle" fill="#0f172a" font-family="Arial, sans-serif" font-weight="900" font-size="20">PRO</text>
      <text x="152" y="46" text-anchor="middle" fill="#f8fafc" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="2">PRO TIP</text>
    </svg>`,
  },
  {
    id: 'typo-new-episode',
    title: 'NEW EPISODE Podcast Tag',
    category: 'Typography & Titles',
    tags: ['podcast', 'new episode', 'audio', 'show', 'series', 'banner'],
    width: 300,
    height: 78,
    svg: `<svg viewBox="0 0 300 78" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="epGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#7c3aed"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </linearGradient>
      </defs>
      <rect x="6" y="10" width="288" height="58" rx="12" fill="url(#epGrad)"/>
      <circle cx="36" cy="39" r="8" fill="#fef08a"/>
      <text x="56" y="46" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="1.5">NEW EPISODE</text>
    </svg>`,
  },
  {
    id: 'typo-tutorial-tag',
    title: 'STEP-BY-STEP Tutorial Pill',
    category: 'Typography & Titles',
    tags: ['tutorial', 'how to', 'course', 'education', 'youtube', 'tag'],
    width: 260,
    height: 74,
    svg: `<svg viewBox="0 0 260 74" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="10" width="248" height="54" rx="27" fill="#10b981"/>
      <text x="130" y="44" text-anchor="middle" fill="#052e16" font-family="Arial, sans-serif" font-weight="900" font-size="22" letter-spacing="2">TUTORIAL</text>
    </svg>`,
  },

  // ==========================================
  // 12. Mockups & Devices
  // ==========================================
  {
    id: 'mockup-smartphone',
    title: 'Modern Smartphone Frame',
    category: 'Mockups & Devices',
    tags: ['phone', 'iphone', 'mobile', 'device', 'mockup', 'ui', 'frame'],
    width: 180,
    height: 340,
    svg: `<svg viewBox="0 0 180 340" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="160" height="320" rx="28" fill="#0f172a" stroke="#64748b" stroke-width="5"/>
      <rect x="20" y="20" width="140" height="300" rx="20" fill="#1e293b" fill-opacity="0.35" stroke="#334155" stroke-width="1.5"/>
      <rect x="62" y="28" width="56" height="14" rx="7" fill="#020617"/>
      <rect x="62" y="308" width="56" height="4" rx="2" fill="#94a3b8"/>
    </svg>`,
  },
  {
    id: 'mockup-browser-window',
    title: 'macOS Browser Window Frame',
    category: 'Mockups & Devices',
    tags: ['browser', 'window', 'macos', 'web', 'desktop', 'mockup', 'ui'],
    width: 340,
    height: 220,
    svg: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="324" height="204" rx="12" fill="#0f172a" stroke="#475569" stroke-width="2.5"/>
      <path d="M 8 20 A 12 12 0 0 1 20 8 L 320 8 A 12 12 0 0 1 332 20 L 332 38 L 8 38 Z" fill="#1e293b"/>
      <circle cx="26" cy="23" r="5" fill="#ef4444"/>
      <circle cx="44" cy="23" r="5" fill="#f59e0b"/>
      <circle cx="62" cy="23" r="5" fill="#22c55e"/>
      <rect x="92" y="16" width="160" height="14" rx="7" fill="#0f172a" stroke="#334155" stroke-width="1"/>
      <rect x="18" y="48" width="304" height="154" rx="6" fill="#020617" fill-opacity="0.35" stroke="#334155" stroke-dasharray="6 4"/>
    </svg>`,
  },
  {
    id: 'mockup-music-player',
    title: 'Music Player Card Widget',
    category: 'Mockups & Devices',
    tags: ['music', 'player', 'spotify', 'card', 'widget', 'audio', 'ui'],
    width: 320,
    height: 120,
    svg: `<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="308" height="108" rx="18" fill="#0f172a" fill-opacity="0.92" stroke="#334155" stroke-width="2"/>
      <rect x="20" y="20" width="80" height="80" rx="12" fill="#6366f1"/>
      <circle cx="60" cy="60" r="20" fill="#ffffff" fill-opacity="0.25"/>
      <circle cx="60" cy="60" r="6" fill="#ffffff"/>
      <text x="116" y="44" fill="#f8fafc" font-family="Arial, sans-serif" font-weight="800" font-size="18">NOW PLAYING</text>
      <text x="116" y="65" fill="#94a3b8" font-family="Arial, sans-serif" font-size="13">Studio Chill Beats</text>
      <rect x="116" y="82" width="180" height="6" rx="3" fill="#334155"/>
      <rect x="116" y="82" width="112" height="6" rx="3" fill="#38bdf8"/>
      <circle cx="228" cy="85" r="5" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'mockup-notification-card',
    title: 'Glass Notification Toast Card',
    category: 'Mockups & Devices',
    tags: ['notification', 'toast', 'alert', 'ios', 'card', 'ui', 'widget'],
    width: 320,
    height: 92,
    svg: `<svg viewBox="0 0 320 92" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="308" height="76" rx="18" fill="#18181b" fill-opacity="0.94" stroke="#3f3f46" stroke-width="2"/>
      <rect x="20" y="22" width="48" height="48" rx="12" fill="#22c55e"/>
      <path d="M 34 46 L 41 53 L 55 39" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="82" y="42" fill="#ffffff" font-family="Arial, sans-serif" font-weight="800" font-size="16">Payment Received</text>
      <text x="82" y="62" fill="#a1a1aa" font-family="Arial, sans-serif" font-size="13">Just now · Verified</text>
    </svg>`,
  },
  {
    id: 'mockup-star-rating',
    title: '5-Star Review Rating Card',
    category: 'Mockups & Devices',
    tags: ['rating', 'stars', 'review', '5 star', 'testimonial', 'ecommerce', 'card'],
    width: 280,
    height: 94,
    svg: `<svg viewBox="0 0 280 94" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="268" height="78" rx="16" fill="#0f172a" stroke="#eab308" stroke-width="2.5"/>
      <text x="26" y="56" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="30">4.9</text>
      <text x="86" y="46" fill="#facc15" font-family="Arial, sans-serif" font-weight="700" font-size="20" letter-spacing="1">5.0 / 5</text>
      <text x="88" y="68" fill="#94a3b8" font-family="Arial, sans-serif" font-weight="600" font-size="12">VERIFIED REVIEWS</text>
    </svg>`,
  },
  {
    id: 'mockup-stat-growth',
    title: 'Analytics Growth Stat Card',
    category: 'Mockups & Devices',
    tags: ['analytics', 'growth', 'chart', 'stats', 'business', 'ui', 'card'],
    width: 260,
    height: 112,
    svg: `<svg viewBox="0 0 260 112" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="248" height="100" rx="16" fill="#0f172a" stroke="#10b981" stroke-width="2.5"/>
      <text x="22" y="34" fill="#94a3b8" font-family="Arial, sans-serif" font-weight="700" font-size="12" letter-spacing="1">MONTHLY REACH</text>
      <text x="22" y="72" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="32">+248%</text>
      <polyline points="154,78 176,62 196,68 232,34" fill="none" stroke="#10b981" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="232" cy="34" r="5" fill="#34d399"/>
    </svg>`,
  },
  {
    id: 'mockup-live-counter',
    title: 'Live Stream Viewer Pill',
    category: 'Mockups & Devices',
    tags: ['live', 'viewers', 'stream', 'counter', 'broadcast', 'ui'],
    width: 240,
    height: 64,
    svg: `<svg viewBox="0 0 240 64" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="228" height="48" rx="24" fill="#09090b" fill-opacity="0.9" stroke="#ef4444" stroke-width="2"/>
      <rect x="14" y="15" width="76" height="34" rx="17" fill="#ef4444"/>
      <circle cx="32" cy="32" r="5" fill="#ffffff"/>
      <text x="44" y="37" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="14">LIVE</text>
      <text x="156" y="38" text-anchor="middle" fill="#f4f4f5" font-family="Arial, sans-serif" font-weight="800" font-size="18">12.4K</text>
    </svg>`,
  },

  // ==========================================
  // 13. Extra Sale & Promo Badges
  // ==========================================
  {
    id: 'badge-best-seller-gold',
    title: 'Best Seller Gold Ribbon',
    category: 'Sale & Badges',
    tags: ['best seller', 'ecommerce', 'shop', 'product', 'gold', 'badge'],
    width: 250,
    height: 76,
    svg: `<svg viewBox="0 0 250 76" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bsGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#eab308"/>
        </linearGradient>
      </defs>
      <rect x="6" y="10" width="238" height="56" rx="28" fill="url(#bsGrad)"/>
      <text x="125" y="45" text-anchor="middle" fill="#1c1917" font-family="Arial, sans-serif" font-weight="900" font-size="21" letter-spacing="1.2">BEST SELLER</text>
    </svg>`,
  },
  {
    id: 'badge-flash-sale',
    title: 'Flash Sale Lightning Tag',
    category: 'Sale & Badges',
    tags: ['flash sale', 'discount', 'offer', 'promo', 'lightning', 'shop'],
    width: 260,
    height: 82,
    svg: `<svg viewBox="0 0 260 82" xmlns="http://www.w3.org/2000/svg">
      <polygon points="14,12 250,12 238,70 4,70" fill="#ef4444"/>
      <polygon points="38,20 26,44 37,44 31,64 52,37 40,37" fill="#facc15"/>
      <text x="64" y="50" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="26">FLASH SALE</text>
    </svg>`,
  },
  {
    id: 'badge-free-shipping',
    title: 'Free Shipping Pill',
    category: 'Sale & Badges',
    tags: ['free shipping', 'delivery', 'ecommerce', 'store', 'badge'],
    width: 270,
    height: 72,
    svg: `<svg viewBox="0 0 270 72" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="10" width="258" height="52" rx="12" fill="#059669" stroke="#6ee7b7" stroke-width="2"/>
      <text x="135" y="43" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-weight="900" font-size="20" letter-spacing="1.2">FREE SHIPPING</text>
    </svg>`,
  },
  {
    id: 'badge-limited-edition-stamp',
    title: 'Limited Edition Stamp',
    category: 'Sale & Badges',
    tags: ['limited', 'edition', 'exclusive', 'drop', 'luxury', 'stamp'],
    width: 260,
    height: 82,
    svg: `<svg viewBox="0 0 260 82" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="10" width="244" height="62" rx="8" fill="#09090b" stroke="#f59e0b" stroke-width="3"/>
      <rect x="14" y="16" width="232" height="50" rx="4" fill="none" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="130" y="49" text-anchor="middle" fill="#fbbf24" font-family="Arial, sans-serif" font-weight="900" font-size="20" letter-spacing="2">LIMITED EDITION</text>
    </svg>`,
  },

  // ==========================================
  // 14. Festive & Lifestyle
  // ==========================================
  {
    id: 'festive-diya-lamp',
    title: 'Festive Glowing Diya Lamp',
    category: 'Festive & Lifestyle',
    tags: ['diwali', 'diya', 'lamp', 'festive', 'indian', 'celebration', 'light'],
    width: 160,
    height: 160,
    svg: `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="diyaGlow" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stop-color="#fef08a" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="flameGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="60%" stop-color="#facc15"/>
          <stop offset="100%" stop-color="#ea580c"/>
        </linearGradient>
      </defs>
      <circle cx="80" cy="64" r="56" fill="url(#diyaGlow)"/>
      <path d="M 80 24 C 94 46 96 64 80 80 C 64 64 66 46 80 24 Z" fill="url(#flameGrad)"/>
      <path d="M 28 84 Q 80 100 132 84 Q 124 128 80 132 Q 36 128 28 84 Z" fill="#b45309" stroke="#f59e0b" stroke-width="3"/>
      <path d="M 42 96 Q 80 110 118 96" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'festive-royal-crown',
    title: 'Golden Royal Crown',
    category: 'Festive & Lifestyle',
    tags: ['crown', 'king', 'queen', 'vip', 'gold', 'winner', 'party'],
    width: 160,
    height: 130,
    svg: `<svg viewBox="0 0 160 130" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="crownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <path d="M 20 96 L 14 38 L 52 64 L 80 22 L 108 64 L 146 38 L 140 96 Z" fill="url(#crownGrad)" stroke="#fef08a" stroke-width="3" stroke-linejoin="round"/>
      <rect x="20" y="96" width="120" height="16" rx="5" fill="#b45309"/>
      <circle cx="80" cy="72" r="7" fill="#ef4444"/>
      <circle cx="48" cy="78" r="5" fill="#38bdf8"/>
      <circle cx="112" cy="78" r="5" fill="#38bdf8"/>
    </svg>`,
  },
  {
    id: 'festive-trophy-cup',
    title: 'Champion Gold Trophy',
    category: 'Festive & Lifestyle',
    tags: ['trophy', 'winner', 'award', 'champion', 'first place', 'gold'],
    width: 150,
    height: 170,
    svg: `<svg viewBox="0 0 150 170" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="trophyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#ca8a04"/>
        </linearGradient>
      </defs>
      <path d="M 40 24 L 110 24 L 104 78 C 102 98 90 110 75 110 C 60 110 48 98 46 78 Z" fill="url(#trophyGrad)"/>
      <path d="M 40 36 C 20 36 18 68 42 74 M 110 36 C 130 36 132 68 108 74" fill="none" stroke="#eab308" stroke-width="7" stroke-linecap="round"/>
      <rect x="66" y="110" width="18" height="24" fill="#ca8a04"/>
      <rect x="44" y="134" width="62" height="18" rx="4" fill="#78350f"/>
      <polygon points="75,42 80,55 94,55 83,63 87,76 75,68 63,76 67,63 56,55 70,55" fill="#fef9c3"/>
    </svg>`,
  },
  {
    id: 'festive-confetti-burst',
    title: 'Celebration Confetti Burst',
    category: 'Festive & Lifestyle',
    tags: ['confetti', 'party', 'celebration', 'birthday', 'festive', 'colorful'],
    width: 220,
    height: 160,
    svg: `<svg viewBox="0 0 220 160" xmlns="http://www.w3.org/2000/svg">
      <rect x="26" y="24" width="16" height="8" rx="3" fill="#f43f5e" transform="rotate(28 34 28)"/>
      <rect x="174" y="22" width="18" height="8" rx="3" fill="#38bdf8" transform="rotate(-32 183 26)"/>
      <circle cx="74" cy="36" r="7" fill="#facc15"/>
      <circle cx="144" cy="44" r="6" fill="#a855f7"/>
      <polygon points="110,14 116,28 130,30 119,40 122,54 110,47 98,54 101,40 90,30 104,28" fill="#fbbf24"/>
      <path d="M 44 82 Q 66 64 82 88 T 118 92" fill="none" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/>
      <path d="M 134 114 Q 158 92 184 118" fill="none" stroke="#ec4899" stroke-width="5" stroke-linecap="round"/>
      <rect x="34" y="122" width="14" height="14" rx="3" fill="#3b82f6" transform="rotate(18 41 129)"/>
      <circle cx="104" cy="130" r="8" fill="#fb923c"/>
      <polygon points="178,76 190,94 166,94" fill="#fde047"/>
    </svg>`,
  },
  {
    id: 'lifestyle-coffee-cup',
    title: 'Artisan Coffee Cup Sticker',
    category: 'Festive & Lifestyle',
    tags: ['coffee', 'cafe', 'latte', 'morning', 'drink', 'lifestyle', 'sticker'],
    width: 150,
    height: 150,
    svg: `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
      <path d="M 52 38 Q 46 28 54 18 M 74 36 Q 68 24 76 14 M 96 38 Q 90 28 98 18" fill="none" stroke="#e2e8f0" stroke-width="4" stroke-linecap="round"/>
      <path d="M 32 52 L 108 52 L 102 104 C 100 118 88 126 70 126 C 52 126 40 118 38 104 Z" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
      <path d="M 106 64 C 126 64 126 98 103 98" fill="none" stroke="#f8fafc" stroke-width="9" stroke-linecap="round"/>
      <ellipse cx="70" cy="56" rx="34" ry="8" fill="#78350f"/>
    </svg>`,
  },
  {
    id: 'lifestyle-vinyl-record',
    title: 'Retro Music Vinyl Disc',
    category: 'Festive & Lifestyle',
    tags: ['music', 'vinyl', 'record', 'retro', 'dj', 'audio', 'disc'],
    width: 160,
    height: 160,
    svg: `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
      <circle cx="80" cy="80" r="70" fill="#09090b" stroke="#27272a" stroke-width="3"/>
      <circle cx="80" cy="80" r="56" fill="none" stroke="#3f3f46" stroke-width="1.5"/>
      <circle cx="80" cy="80" r="44" fill="none" stroke="#3f3f46" stroke-width="1.5"/>
      <circle cx="80" cy="80" r="24" fill="#ef4444"/>
      <circle cx="80" cy="80" r="6" fill="#09090b"/>
    </svg>`,
  },
  {
    id: 'lifestyle-location-pin',
    title: 'Location Map Pin Badge',
    category: 'Festive & Lifestyle',
    tags: ['location', 'map', 'pin', 'travel', 'place', 'gps', 'check in'],
    width: 140,
    height: 160,
    svg: `<svg viewBox="0 0 140 160" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="pinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f43f5e"/>
          <stop offset="100%" stop-color="#be123c"/>
        </linearGradient>
      </defs>
      <path d="M 70 16 C 40 16 18 38 18 66 C 18 104 70 146 70 146 C 70 146 122 104 122 66 C 122 38 100 16 70 16 Z" fill="url(#pinGrad)"/>
      <circle cx="70" cy="66" r="20" fill="#ffffff"/>
    </svg>`,
  },

  // ==========================================
  // 15. Extra VFX & Comic Stickers
  // ==========================================
  {
    id: 'vfx-comic-pow',
    title: 'Comic POW! Action Burst',
    category: 'VFX & Emojis',
    tags: ['comic', 'pow', 'boom', 'burst', 'action', 'pop art', 'vfx'],
    width: 220,
    height: 170,
    svg: `<svg viewBox="0 0 220 170" xmlns="http://www.w3.org/2000/svg">
      <polygon points="110,8 134,42 182,20 166,64 212,84 166,106 184,150 132,128 110,162 88,128 36,150 54,106 8,84 54,64 38,20 86,42" fill="#facc15" stroke="#09090b" stroke-width="5" stroke-linejoin="round"/>
      <text x="110" y="102" text-anchor="middle" fill="#dc2626" stroke="#09090b" stroke-width="2" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="44">POW!</text>
    </svg>`,
  },
  {
    id: 'vfx-sparkle-cluster',
    title: 'Magic Sparkles Cluster',
    category: 'VFX & Emojis',
    tags: ['sparkle', 'stars', 'glitter', 'magic', 'shine', 'aesthetic', 'vfx'],
    width: 180,
    height: 180,
    svg: `<svg viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
      <path d="M 80 18 Q 84 68 134 72 Q 84 76 80 126 Q 76 76 26 72 Q 76 68 80 18 Z" fill="#fef08a"/>
      <path d="M 138 96 Q 140 122 166 124 Q 140 126 138 152 Q 136 126 110 124 Q 136 122 138 96 Z" fill="#38bdf8"/>
      <path d="M 42 118 Q 44 134 60 136 Q 44 138 42 154 Q 40 138 24 136 Q 40 134 42 118 Z" fill="#f472b6"/>
    </svg>`,
  },
  {
    id: 'vfx-neon-bolt',
    title: 'Electric Neon Lightning Bolt',
    category: 'VFX & Emojis',
    tags: ['lightning', 'bolt', 'electric', 'energy', 'neon', 'vfx', 'power'],
    width: 140,
    height: 180,
    svg: `<svg viewBox="0 0 140 180" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="boltGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#facc15"/>
        </linearGradient>
      </defs>
      <polygon points="84,12 24,98 66,98 52,168 118,76 74,76" fill="url(#boltGrad)" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
    </svg>`,
  },
];

/**
 * Deterministically shuffles or offsets elements based on a refresh counter seed.
 */
export function shuffleElements(elements: CreatorElement[], seed: number): CreatorElement[] {
  if (seed <= 0) return [...elements];
  const copy = [...elements];
  // Seeded Fisher-Yates-style permutation
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.abs(Math.sin(seed * 777 + i * 13)) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
