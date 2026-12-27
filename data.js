// ============================================================
//  EDIT EVERYTHING ABOUT YOU HERE — no need to touch other files
// ============================================================
window.SITE_DATA = {
  profile: {
    name: "Navjot Singh",
    role: "Aspiring Software Developer · Python, Java & AI",
    tagline: "Integrated BCA + MCA student at Guru Nanak Dev University, Amritsar — aspiring software developer exploring AI and building useful products, one project at a time.",
    currentlyLearning: ["React", "Spring Boot", "Data Structures & Algorithms"],
    location: "Amritsar, India",
    email: "navjot07x@gmail.com",
    phone: "+91 79019 63319",
    github: "https://github.com/navjot07x-dev",
    linkedin: "https://www.linkedin.com/in/navjot07x",
    twitter: "",
    resume: "resume.html",
    photo: "https://avatars.githubusercontent.com/u/266434734?v=4", // your GitHub avatar
    whatsapp: "https://wa.me/917901963319",
    gaId: "", // optional: paste your free Google Analytics ID (G-XXXX) to enable visitor analytics
    siteUrl: "https://navjot07x-dev.github.io/", // live URL — used for the QR code
    openToWork: true, // shows the "Open to Internships" badge in the hero
    githubUsername: "navjot07x-dev", // enables LIVE GitHub stats + contribution graph
    leetcodeUsername: "", // set yours to show the LeetCode stats card
    formspreeId: "", // free at formspree.io — enables real contact-form delivery (else opens mail app)
    about:
      "I'm a student in the 5-year Integrated BCA + MCA programme at Guru Nanak Dev University, Amritsar. I have completed Semester 3 of 10, with Semester 4 starting soon. My strength is turning classroom concepts — OOP, DBMS, data structures, web technologies — into working projects you can actually click and use. I'm exploring software development and AI, and I'm actively looking for internships where I can learn from production code. I love games and AI. Languages: Punjabi (native), Hindi, and English (reading and writing).",
    stats: [
      { value: "8", label: "Projects built" },
      { value: "15", label: "Certifications" },
      { value: "GNDU", label: "Amritsar · Sem 4 soon" },
    ],
  },

  // ------------------------------------------------------------
  //  YOUR ACADEMIC JOURNEY — add/edit entries here.
  //  progress = percentage of the degree completed (Sem 3/10 = 30)
  // ------------------------------------------------------------
  education: {
    degree: "Integrated BCA + MCA (5-Year Programme)",
    college: "Guru Nanak Dev University, Amritsar, Punjab",
    semester: 3,
    totalSemesters: 10,
    progress: 30,
    summary:
      "A 5-year dual-degree programme covering computer science foundations in the BCA years, then advanced computing in the MCA years. Semester 4 starts soon; currently focused on software development, Python and SQL, and exploring AI and Generative AI alongside coursework.",
  },

  // ------------------------------------------------------------
  //  ADD A PROJECT: copy one { ... } block, paste it, edit values.
  //  category must match a filter: "Web" | "3D" | "App" | "Design"
  //  image: link, or a local file like "assets/projects/my-project.svg"
  // ------------------------------------------------------------
  projects: [
    {
      title: "Ghost Learns You — Adaptive Maze AI",
      featured: true,
      category: "Game",
      year: "2026",
      description: "A 3D browser maze game where the ghost hunts you with A* pathfinding and learns your habits — favourite turns, routes and shortcuts — then intercepts where you will probably go. Daily seeded maze, AI-brain view, playable on mobile.",
      caseStudy: {
        problem: "Most student games have enemies that just chase you. I wanted an opponent that visibly adapts to each player.",
        built: "Procedural mazes in a lantern-lit Three.js scene (custom shaders: fbm grain, normal-mapped wood/stone, puddle reflections and caustics, bloom, ACES tone mapping). The ghost replans with A*, records turn choices and a visit heatmap, simulates the player forward and intercepts the predicted tile. Learning persists in localStorage with a reset option; logic is unit-tested in Node, including a balance simulation.",
        learned: "Behaviour tracking plus prediction can feel like learning without any ML — and showing the AI brain (path, heatmap, prediction) makes the system explainable in interviews.",
      },
      tags: ["JavaScript", "Three.js", "A* Pathfinding", "Game AI", "Shaders"],
      image: "assets/projects/ghost-learns-you.svg",
      live: "https://navjot07x-dev.github.io/ghost-learns-you/",
      code: "https://github.com/navjot07x-dev/navjot07x-dev.github.io/tree/main/ghost-learns-you",
    },
    {
      title: "Local RAG API",
      featured: true,
      category: "AI",
      year: "2026",
      description: "100% local, offline document Q&A (RAG) API using FastAPI, ChromaDB (hybrid vector + BM25 RRF) and Ollama — answers grounded in your files with page-level citations.",
      caseStudy: {
        problem: "Cloud AI tools need API keys and send your documents to someone else's server.",
        built: "A privacy-first RAG pipeline: PDF/TXT/MD ingestion, page-aware chunking, hybrid vector + keyword retrieval with reciprocal rank fusion, and a local Ollama model answering with exact source citations. Benchmarked on a real 98-page university syllabus PDF.",
        learned: "How retrieval quality decides RAG quality — chunk size, hybrid search and phrase boosting mattered more than the model.",
      },
      tags: ["Python", "FastAPI", "ChromaDB", "Ollama", "RAG"],
      image: "assets/projects/local-rag-api.svg",
      live: "#",
      code: "https://github.com/navjot07x-dev/local-rag-api",
    },
    {
      title: "Data Analytics Dashboard",
      featured: true,
      category: "AI",
      year: "2026",
      description: "Interactive CSV/Excel analytics dashboard with data-quality audit, cleaning, IQR outlier detection, Plotly charts and auto-insights, built with Streamlit.",
      caseStudy: {
        problem: "Raw CSV/Excel files hide missing values, duplicates and outliers, so charts built straight on them mislead.",
        built: "A Streamlit dashboard that audits data quality first, cleans it, flags outliers with IQR, then shows Plotly charts and auto-generated insights. Deployed live on Streamlit Cloud with sample data.",
        learned: "Data cleaning and honest auditing matter more than fancy charts — insights are only as good as the data under them.",
      },
      tags: ["Python", "Streamlit", "Pandas", "Plotly"],
      image: "assets/projects/data-analytics-dashboard.svg",
      live: "https://data-analytics-dashboard52k.streamlit.app/",
      code: "https://github.com/navjot07x-dev/data-analytics-dashboard",
    },
    {
      title: "This Portfolio",
      category: "Web",
      year: "2026",
      description: "My personal portfolio — clean light theme, animated developer code-card hero, data-driven projects and certificates, and a live GitHub section. Hosted free on GitHub Pages.",
      caseStudy: {
        problem: "Student portfolios usually look static and forgettable, and updating them means editing HTML everywhere.",
        built: "A fully data-driven page: projects, certificates, skills and learning notes render from one editable data file, with search/filter/sort, light-dark theme, printable resume and live GitHub repositories.",
        learned: "Designing content as data first makes a site easy to keep honest and up to date.",
      },
      tags: ["JavaScript", "CSS", "GitHub Pages"],
      image: "assets/projects/portfolio.svg",
      live: "https://navjot07x-dev.github.io/",
      code: "https://github.com/navjot07x-dev/navjot07x-dev.github.io",
    },
    {
      title: "Campus Connect",
      category: "Web",
      year: "2026",
      description: "A college notice & events portal — announcements, exams, events and timetable updates in one place, with category filters and posting saved in the browser.",
      caseStudy: {
        problem: "Notices get buried in chat groups and students miss deadlines and event updates.",
        built: "A portal where students browse notices by category and try posting a notice in-browser, saved with localStorage — no server needed.",
        learned: "DOM rendering, filtering and localStorage persistence, plus responsive front-end layout.",
      },
      tags: ["HTML/CSS", "JavaScript", "LocalStorage"],
      image: "assets/projects/campus-connect.svg",
      live: "https://navjot07x-dev.github.io/campus-connect/",
      code: "https://github.com/navjot07x-dev/campus-connect",
    },
    {
      title: "Library Management System",
      category: "App",
      year: "2026",
      description: "Console-based Java library system to list/add books, issue and return books with a late fine, and search by title or author — data persists to a file between runs.",
      caseStudy: {
        problem: "Tracking issued books, returns and late fines by hand is error-prone, even for a small library.",
        built: "A menu-driven Java console app: add/list/search books, issue and return with a small late fine, and persistence to a text file between runs.",
        learned: "OOP design in practice — encapsulation, ArrayList and streams, and file I/O for simple persistence.",
      },
      tags: ["Java", "OOP", "File I/O"],
      image: "assets/projects/library-management.svg",
      live: "#",
      code: "https://github.com/navjot07x-dev/library-management",
    },
    {
      title: "StudyMate Notes App",
      category: "App",
      year: "2026",
      description: "Organise semester notes by subject, search topics fast, and revise with flashcards. Practice project for dynamic UI and local storage.",
      caseStudy: {
        problem: "Class notes scattered across notebooks and chats are hard to search the night before a test.",
        built: "Subject-wise notes with instant search and tap-to-flip flashcards for revision, saved in the browser with localStorage.",
        learned: "JavaScript CRUD, live filtering and designing a small tool around one clear student workflow.",
      },
      tags: ["JavaScript", "LocalStorage", "UI Design"],
      image: "assets/projects/studymate.svg",
      live: "https://navjot07x-dev.github.io/studymate/",
      code: "https://github.com/navjot07x-dev/studymate",
    },
    {
      title: "Student Attendance Tracker",
      category: "Web",
      year: "2026",
      description: "Track subject-wise attendance, see percentage at a glance, and get warned before dropping below the 75% threshold.",
      caseStudy: {
        problem: "Students often realise too late that their attendance has dropped below the 75% requirement.",
        built: "Subject-wise attendance tracking with live percentage calculation and a warning before crossing the 75% threshold, saved in localStorage.",
        learned: "State management and dynamic DOM rendering — every tap must update percentages and warnings instantly.",
      },
      tags: ["JavaScript", "LocalStorage", "DOM"],
      image: "assets/projects/attendance-tracker.svg",
      live: "https://navjot07x-dev.github.io/attendance-tracker/",
      code: "https://github.com/navjot07x-dev/attendance-tracker",
    },
  ],

  // ------------------------------------------------------------
  //  ADD A CERTIFICATE: copy one { ... } block, paste it, edit.
  //  image: put your certificate photo in assets/certs/ first,
  //         e.g. "assets/certs/my-certificate.jpg", or leave "" for the
  //         styled preview. Paste the real verify link in "verify".
  // ------------------------------------------------------------
  certificates: [
    {
      title: "Claude Code in Action",
      issuer: "Anthropic",
      date: "Aug 2026",
      credentialId: "beacbe3hhg3i",
      skills: ["Claude Code", "AI-assisted Development"],
      image: "",
      verify: "https://verify.skilljar.com/c/beacbe3hhg3i",
    },
    {
      title: "AI For Everyone",
      issuer: "DeepLearning.AI",
      date: "Aug 2026",
      credentialId: "H1ARUSWCV68J",
      skills: ["Artificial Intelligence", "Machine Learning"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/records/H1ARUSWCV68J",
    },
    {
      title: "Generative AI Fundamentals",
      issuer: "IBM",
      date: "Jul 2026",
      credentialId: "73NVQ0PMASP8",
      skills: ["Generative AI", "Prompt Engineering", "LLMs"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/specialization/certificate/73NVQ0PMASP8",
    },
    {
      title: "Open Source Software Development Methods",
      issuer: "The Linux Foundation",
      date: "Jul 2026",
      credentialId: "F392TANW7RX6",
      skills: ["Open Source", "GitHub"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/records/F392TANW7RX6",
    },
    {
      title: "AI for App Building",
      issuer: "Google",
      date: "Jul 2026",
      credentialId: "QM9DRVUUS85I",
      skills: ["Artificial Intelligence", "App Building"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/records/QM9DRVUUS85I",
    },
    {
      title: "Boost Your Productivity with GitHub Copilot",
      issuer: "Microsoft",
      date: "Jul 2026",
      credentialId: "3IX6XW4NKL4X",
      skills: ["GitHub Copilot", "AI-assisted Development"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/records/3IX6XW4NKL4X",
    },
    {
      title: "Introduction to Generative AI",
      issuer: "Google Cloud",
      date: "Jul 2026",
      credentialId: "HRODK82QK1EQ",
      skills: ["Generative AI"],
      image: "",
      verify: "https://www.coursera.org/account/accomplishments/records/HRODK82QK1EQ",
    },
    {
      title: "Computer Networking - Digital Network Security",
      issuer: "Alison",
      date: "Jul 2026",
      credentialId: "1447-59696607",
      skills: ["Computer Networking", "Network Security"],
      image: "",
      verify: "https://alison.com/verify/461938f9a7",
    },
    {
      title: "Generative AI: Introduction and Applications",
      issuer: "IBM",
      date: "2026",
      credentialId: "",
      skills: ["Generative AI"],
      image: "",
      verify: "",
    },
    {
      title: "Generative AI: Prompt Engineering Basics",
      issuer: "IBM",
      date: "2026",
      credentialId: "",
      skills: ["Prompt Engineering"],
      image: "",
      verify: "",
    },
    {
      title: "Generative AI: Foundation Models and Platforms",
      issuer: "IBM",
      date: "2026",
      credentialId: "",
      skills: ["Foundation Models", "LLMs"],
      image: "",
      verify: "",
    },
    {
      title: "Generative AI: Business Transformation and Career Growth",
      issuer: "IBM",
      date: "2026",
      credentialId: "",
      skills: ["Generative AI"],
      image: "",
      verify: "",
    },
    {
      title: "Generative AI: Impact, Considerations, and Ethical Issues",
      issuer: "IBM",
      date: "2026",
      credentialId: "",
      skills: ["AI Ethics"],
      image: "",
      verify: "",
    },
    {
      title: "Introduction to Generative AI for Developers With Copilot",
      issuer: "Microsoft",
      date: "2026",
      credentialId: "",
      skills: ["Generative AI", "GitHub Copilot"],
      image: "",
      verify: "",
    },
    {
      title: "AI Awareness for Safety Professionals",
      issuer: "Alison",
      date: "2026",
      credentialId: "",
      skills: ["Artificial Intelligence"],
      image: "",
      verify: "",
    },
  ],

  // Coding profiles — set handle + url to yours; GitHub stats load live if githubUsername is set above.
  codingProfiles: [
    { platform: "GitHub", icon: "🐙", handle: "@navjot07x-dev", url: "https://github.com/navjot07x-dev" },
    { platform: "LinkedIn", icon: "💼", handle: "navjot07x", url: "https://www.linkedin.com/in/navjot07x" },
  ],

  // Achievements — edit/add yours (hackathons, workshops, competitions…)
  achievements: [],

  // Recommendations — replace with real quotes from teachers/peers (with permission)
  testimonials: [],

  // Learning log ("Now") — newest first; add a line each month.
  learningLog: [
    { date: "2026", text: "Redesigned my portfolio — clean light interface, custom project covers, live GitHub section, and this log." },
    { date: "2026", text: "Learning React and Spring Boot alongside my coursework (Java OOP, DBMS, DSA, Web Tech)." },
    { date: "2026", text: "Completed AI and Generative AI certifications with DeepLearning.AI, IBM, Google and Anthropic — full list on my LinkedIn." },
  ],

  // "What I'm learning" notes — add a post by copying a block. Body = paragraphs.
  posts: [
    {
      title: "DBMS Normalisation, Explained Simply",
      date: "2026",
      tag: "DBMS · SQL",
      excerpt: "Why splitting tables into 1NF → 2NF → 3NF stops duplicate data bugs before they start.",
      body: [
        "Normalisation is just a set of rules for organising tables so the same fact isn't stored twice. Duplicate data is where bugs breed: update a student's phone number in one place but not another, and your database now disagrees with itself.",
        "1NF says every cell holds one value. 2NF removes partial dependency (a non-key column that depends on only part of a composite key). 3NF removes transitive dependency (a column that depends on another non-key column).",
        "My takeaway from DBMS coursework: designing these rules on paper first makes the SQL queries afterwards far simpler. Five minutes of schema thinking saves hours of debugging.",
      ],
    },
    {
      title: "OOP in Java: Classes Are Blueprints, Objects Are Houses",
      date: "2026",
      tag: "Java · OOP",
      excerpt: "Encapsulation, inheritance and polymorphism — the mental model that finally made them click.",
      body: [
        "A class is a blueprint; an object is a house built from it. Same blueprint, many different houses — that's instantiation, and it's the core idea everything else hangs off.",
        "Encapsulation means hiding the internals behind methods (a house has doors and locks; you don't rebuild the plumbing). Inheritance lets a subclass reuse and extend a parent class. Polymorphism lets one method name behave differently per object type.",
        "These aren't exam definitions to memorise — they're design tools. When my Library project grew, private fields with getter/setter methods stopped a whole class of bugs immediately.",
      ],
    },
  ],

  strengths: [
    { icon: "🤖", title: "AI tools with local LLMs", detail: "Private, offline AI that runs on your own machine — document Q&A with citations, no API keys, no data leaving the device.", proof: "Local RAG API", link: "https://github.com/navjot07x-dev/local-rag-api" },
    { icon: "📊", title: "Data dashboards", detail: "Turn messy CSV/Excel files into clean, honest insights — quality audit, cleaning, outlier detection and interactive charts.", proof: "Data Analytics Dashboard", link: "https://data-analytics-dashboard52k.streamlit.app/" },
    { icon: "🎓", title: "Web apps for students", detail: "Small, fast tools for real student problems — notes, attendance and campus notices that work in the browser, no sign-up.", proof: "StudyMate · Campus Connect · Attendance Tracker", link: "https://navjot07x-dev.github.io/studymate/" },
    { icon: "☕", title: "Java OOP systems", detail: "Console systems built on clean object-oriented design — classes, collections and file persistence.", proof: "Library Management System", link: "https://github.com/navjot07x-dev/library-management" },
  ],

  roadmap: [
    { goal: "React", detail: "Build component-based UIs beyond vanilla JavaScript — goal for Semester 4." },
    { goal: "Spring Boot", detail: "Java backends and REST APIs, building on OOP and DBMS coursework — goal for Semester 4." },
    { goal: "DSA + C++", detail: "Data structures, algorithms and problem-solving practice for internships — ongoing goal." },
    { goal: "2027 internship", detail: "Apply what I build in a real team and learn from production code — actively seeking." },
  ],

  skillGroups: [
    { group: "Languages", items: [
      { name: "Python", detail: "FastAPI · Streamlit · Pandas · Plotly", link: "https://github.com/navjot07x-dev/local-rag-api" },
      { name: "Java", detail: "OOP · Collections · File I/O", link: "https://github.com/navjot07x-dev/library-management" },
      { name: "JavaScript", detail: "DOM apps · LocalStorage · Live search", link: "https://github.com/navjot07x-dev/studymate" },
      { name: "SQL", detail: "Schema design · Normalisation · Queries" },
    ]},
    { group: "AI & Data", items: [
      { name: "Local RAG", detail: "ChromaDB · Ollama · Hybrid search · Citations", link: "https://github.com/navjot07x-dev/local-rag-api" },
      { name: "Generative AI", detail: "Prompt engineering · LLMs · AI-assisted development" },
      { name: "Data analysis", detail: "Pandas cleaning · IQR outliers · Plotly charts", link: "https://github.com/navjot07x-dev/data-analytics-dashboard" },
    ]},
    { group: "Web", items: [
      { name: "HTML · CSS", detail: "Responsive layout · Light/dark themes · Accessibility basics" },
      { name: "FastAPI · Streamlit", detail: "APIs and data apps, deployed live" },
      { name: "GitHub Pages", detail: "Static hosting for this portfolio and web apps" },
    ]},
    { group: "Tools", items: [
      { name: "Git & GitHub", detail: "Version control · READMEs · Live demos" },
      { name: "VS Code", detail: "Daily editor for Python, Java and web work" },
    ]},
    { group: "Currently learning", items: [
      { name: "React · Spring Boot", detail: "Semester 4 goals — component UIs and Java backends" },
      { name: "DSA · C++", detail: "Problem-solving practice for internships" },
    ]},
  ],
};
