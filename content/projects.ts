export type ProjectMetadata = {
    id: string;
    title: string;
    subtitle: string;
    tagline?: string;
    coverImage?: string;
    /** Case study cover section background color (e.g. '#0d0c0f'). */
    coverBgColor?: string;
    /** Case study cover: use larger phone mockup. */
    coverLarge?: boolean;
    /** Case study cover: very big, immersive (taller section + much larger image). Good for wide images. */
    coverImmersive?: boolean;
    /** Path to logo image (e.g. SVG) shown in case study sidebar. */
    logo?: string;
    year?: string;
    role?: string;
    team?: string;
    /** If set, this prefix of team is shown in green in the sidebar (e.g. "Bryan: Co-Founder"). */
    teamHighlight?: string;
    tools?: string[];
    links?: { label: string; url: string }[];
    // Card styling
    special?: string[];
    bgColor?: string;
    borderColor?: string;
    borderThickness?: number;
    /** When true, use dark text on frosted-glass tags (for light card bg). Omit to auto-derive from bgColor. */
    tagTextDark?: boolean;
};

export const projects: Record<string, ProjectMetadata> = {
    stripe: {
        id: 'stripe',
        title: 'Stripe',
        subtitle: 'SOFTWARE ENGINEERING INTERN',
        tagline: 'Getting merchants their fee bills in hours instead of days.',
        coverImage: '/p/stripe/stripe.png',
        coverBgColor: '#ffffff',
        coverLarge: true,
        logo: '/p/stripe/card.png',
        year: '2026',
        role: 'Software Engineering Intern',
        team: 'Bryan: SWE Intern, and my team at Stripe',
        teamHighlight: 'Bryan: SWE Intern',
        tools: ['Java', 'Scala', 'MongoDB'],
        special: ['100k+ Merchants'],
        bgColor: '#533AFD',
        tagTextDark: false,
    },
    minion: {
        id: 'minion',
        title: 'Minion',
        subtitle: 'PERSONAL PROJECT',
        tagline: 'An assistant I text to keep track of things for me.',
        coverImage: '/p/minion/cover.svg',
        coverBgColor: '#f4d03f',
        coverLarge: true,
        year: '2026',
        role: 'Solo Developer',
        tools: ['Python', 'OpenAI API', 'SQLite', 'iMessage'],
        bgColor: '#f4d03f',
        tagTextDark: true,
    },
    reels: {
        id: 'reels',
        title: 'Solid Mocha',
        subtitle: 'AI EXPLAINER REELS',
        tagline: 'Short 3D explainers, animated with code that AI writes.',
        coverImage: '/p/reels/cover.jpg',
        coverBgColor: '#0a1c30',
        coverImmersive: true,
        year: '2026',
        role: 'Creator',
        tools: ['Three.js', 'Claude', 'Node.js', 'FFmpeg'],
        links: [
            { label: 'TikTok', url: 'https://www.tiktok.com/@solid.mocha' },
        ],
        bgColor: '#0a1c30',
        tagTextDark: false,
    },
    runway: {
        id: 'runway',
        title: 'Runway',
        subtitle: 'MOBILE APP',
        tagline: 'Bite-sized lessons that fit how we learn today.',
        coverImage: '/p/runway/title-ss.png',
        logo: '/p/runway/logo.png',
        year: '2024',
        role: 'Co-Founder & Developer',
        team: 'Bryan: Co-Founder, Jacob & the wonderful team',
        teamHighlight: 'Bryan: Co-Founder',
        tools: ['React Native', 'Firebase', 'Swift'],
        links: [
            { label: 'Website', url: 'https://runwaymobile.app' },
            { label: 'App Store', url: 'https://apps.apple.com/us/app/runway-gamify-learning/id6639588047?itsct=apps_box_badge&itscg=30200' },
            { label: 'GitHub', url: 'https://github.com/byung806/runway' },
        ],
        special: ['1k+ Users'],
        bgColor: '#32193d',
    },
    'first-light': {
        id: 'first-light',
        title: 'First Light',
        subtitle: 'SWIFT PLAYGROUND',
        tagline: 'Teaching firework chemistry through interactive 3D visualizations.',
        coverImage: '/p/first-light/title-ss.png',
        year: '2025',
        role: 'Solo Developer',
        tools: ['Swift', 'SceneKit', 'Swift Playground'],
        links: [
            { label: 'GitHub', url: 'https://github.com/byung806/First-Light' },
        ],
        special: ['Apple WWDC Winner'],
        bgColor: '#f6f6f6',
        tagTextDark: false,
        logo: '/p/first-light/apple.svg',
    },
    '3d-renderer': {
        id: '3d-renderer',
        title: '3D Wireframe Renderer',
        subtitle: 'LINEAR ALGEBRA',
        tagline: 'Building a 3D graphics renderer from linear algebra fundamentals.',
        coverImage: '/p/3d-renderer/cube-inverted.png',
        year: '2025',
        role: 'Solo Developer',
        tools: ['Python', 'Linear Algebra', 'NumPy'],
        links: [
            { label: 'GitHub', url: 'https://github.com/byung806/3d-final-project' },
        ],
        bgColor: '#1a1a1a',
    },
    'troopwebhost': {
        id: 'troopwebhost',
        title: 'Boy Scouts Management',
        subtitle: 'DESKTOP APP',
        tagline: 'Automating rosters, reporting, and scheduling for 100+ active users.',
        coverImage: '/p/troopwebhost/boy-scouts.png',
        logo: '/p/troopwebhost/bsa.webp',
        year: '2023',
        role: 'Lead Developer',
        tools: ['Python', 'Tkinter', 'BeautifulSoup', 'Threading'],
        links: [
            { label: 'GitHub', url: 'https://github.com/byung806/Troop-Web-Host-Improvement' },
        ],
        special: ['100+ Users'],
        bgColor: '#f6f6f6',
    },
    'eeg-classification': {
        id: 'eeg-classification',
        title: 'Frontotemporal Dementia Research',
        subtitle: 'RESEARCH',
        tagline: 'Making machine-aided diagnosis explainable to doctors.',
        coverImage: '/p/eeg-classification/eeg_data.png',
        coverImmersive: true,
        logo: '/p/eeg-classification/umd.svg',
        year: '2024',
        role: 'Research Intern',
        team: 'Bryan: Research Intern, and the wonderful lab members',
        teamHighlight: 'Bryan: Research Intern',
        tools: ['Python', 'scikit-learn', 'NumPy', 'Discrete Wavelet Transform'],
        links: [
            { label: 'GitHub', url: 'https://github.com/byung806/EEG-Feature-Classification' },
        ],
        special: ['Regeneron STS Scholar'],
        bgColor: '#ffffff',
        borderColor: '#eaecef',
    },
    'guestbook': {
        id: 'guestbook',
        title: 'Guestbook',
        subtitle: 'INTERACTIVE',
        year: '2025',
        special: ['Interactive'],
        bgColor: '#ffffff',
        borderColor: '#f1f1f1',
        borderThickness: 2,
    },
    'planet-garden': {
        id: 'planet-garden',
        title: 'Planet Garden',
        subtitle: 'INTERACTIVE',
        year: '2025',
        special: ['Interactive'],
        bgColor: '#0a0e27',
    },
    echo: {
        id: 'echo',
        title: 'Echo',
        subtitle: 'GAME · TARTANHACKS 2026',
        tagline: 'A time travel 2D platformer that compresses down to just 15 KB.',
        coverImage: '/p/echo/echo.png',
        coverBgColor: '#0d0c0f',
        coverImmersive: true,
        year: '2026',
        role: 'Developer',
        team: 'Bryan: Developer, Alan Dong, Michael Li, Seunghyun Bae',
        teamHighlight: 'Bryan: Developer',
        tools: ['JavaScript', 'HTML5', 'Canvas'],
        links: [
            { label: 'Play Demo', url: 'https://justanothernoob4648.github.io/tartanhacks26/' },
            { label: 'LinkedIn', url: 'https://www.linkedin.com/feed/update/urn:li:activity:7426682086251626496/' },
        ],
        special: ['TartanHacks Winner'],
        bgColor: '#1a1625',
    },
};
