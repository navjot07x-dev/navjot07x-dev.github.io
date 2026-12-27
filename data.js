// ============================================================
//  EDIT EVERYTHING ABOUT YOU HERE — no need to touch other files
// ============================================================
window.SITE_DATA = {
  profile: {
    name: "Navjot Singh",
    role: "MCA Student · Aspiring Full-Stack Developer",
    tagline: "An Integrated BCA + MCA student and web developer — using modern tools and AI to build useful products, one project at a time.",
    currentlyLearning: ["React", "Spring Boot", "Data Structures & Algorithms", "Three.js"],
    location: "Amritsar, India",
    email: "navjot07x@gmail.com",
    phone: "+91 79019 63319",
    github: "https://github.com/navjot07x-dev",
    linkedin: "", // paste your LinkedIn URL — button appears once set
    twitter: "",
    resume: "assets/resume.pdf",
    photo: "https://avatars.githubusercontent.com/u/266434734?v=4", // your GitHub avatar
    whatsapp: "https://wa.me/917901963319",
    gaId: "", // optional: paste your free Google Analytics ID (G-XXXX) to enable visitor analytics
    siteUrl: "https://navjot07x-dev.github.io/", // live URL — used for the QR code
    openToWork: true, // shows the "Open to Internships" badge in the hero
    githubUsername: "navjot07x-dev", // enables LIVE GitHub stats + contribution graph
    leetcodeUsername: "", // set yours to show the LeetCode stats card
    formspreeId: "", // free at formspree.io — enables real contact-form delivery (else opens mail app)
    about:
      "I'm a student in the 5-year Integrated BCA + MCA programme, currently in Semester 4 of 10. My strength is turning classroom concepts — OOP, DBMS, data structures, web technologies — into working projects you can actually click and use. I'm now exploring full-stack development and real-time 3D on the web, and I'm actively looking for internships where I can learn from production code.",
    stats: [
      { value: "5", label: "Projects built" },
      { value: "4", label: "Certifications" },
      { value: "2026", label: "Seeking internships" },
    ],
  },

  // ------------------------------------------------------------
  //  YOUR ACADEMIC JOURNEY — add/edit entries here.
  //  progress = percentage of the degree completed (Sem 4/10 = 40)
  // ------------------------------------------------------------
  education: {
    degree: "Integrated BCA + MCA (5-Year Programme)",
    college: "Your College / University Name", // <- change this
    semester: 4,
    totalSemesters: 10,
    progress: 40,
    summary:
      "A 5-year dual-degree programme covering computer science foundations in the BCA years, then advanced computing in the MCA years. Currently focused on full-stack development, Java, and building project-based skills alongside coursework.",
  },

  // ------------------------------------------------------------
  //  ADD A PROJECT: copy one { ... } block, paste it, edit values.
  //  category must match a filter: "Web" | "3D" | "App" | "Design"
  //  image: link, or a local file like "assets/my-project.jpg"
  // ------------------------------------------------------------
  projects: [
    {
      title: "This 3D Portfolio",
      category: "3D",
      year: "2026",
      description: "My personal portfolio with a real-time Three.js hero scene — built to practise WebGL, scroll animation and performance optimisation. Drag the model!",
      caseStudy: {
        problem: "Student portfolios usually look static and forgettable — and a heavy 3D site can easily feel slow on a phone.",
        built: "A real-time Three.js hero (drag-to-spin, scroll-driven camera) over a fully data-driven page: projects and certificates are rendered from one editable data file, with rendering paused off-screen and capped pixel ratio for smooth 60fps.",
        learned: "WebGL scene setup, performance budgets (DPR caps, particle counts), and designing so content still works with WebGL unavailable.",
      },
      tags: ["Three.js", "JavaScript", "CSS3"],
      image: "assets/projects/portfolio.jpg",
      live: "https://navjot07x-dev.github.io/",
      code: "https://github.com/navjot07x-dev/navjot07x-dev.github.io",
    },
    {
      title: "Campus Connect",
      category: "Web",
      year: "2025",
      description: "A college notice & events portal — students get announcements, timetables and club updates in one place. Built with HTML, CSS, JavaScript and a database backend.",
      caseStudy: {
        problem: "Notices get buried in chat groups and students miss deadlines and event updates.",
        built: "A portal where admins post notices/events and students browse by category — planned with a relational schema (users, notices, categories) before writing code.",
        learned: "How DBMS normalisation and simple CRUD thinking shape a real product, plus responsive front-end layout.",
      },
      tags: ["HTML/CSS", "JavaScript", "MySQL"],
      image: "assets/projects/campus.jpg",
      live: "https://navjot07x-dev.github.io/campus-connect/",
      code: "https://github.com/navjot07x-dev/campus-connect",
    },
    {
      title: "Library Management System",
      category: "App",
      year: "2025",
      description: "Java + DBMS mini-project to issue/return books, track fines and search the catalogue — my OOP and SQL concepts in one working system.",
      tags: ["Java", "OOP", "File I/O"],
      image: "assets/projects/library.jpg",
      live: "#",
      code: "https://github.com/navjot07x-dev/library-management",
    },
    {
      title: "StudyMate Notes App",
      category: "App",
      year: "2026",
      description: "Organise semester notes by subject, search topics fast, and revise with flashcards. Practice project for dynamic UI and local storage.",
      tags: ["JavaScript", "LocalStorage", "UI Design"],
      image: "assets/projects/studymate.jpg",
      live: "https://navjot07x-dev.github.io/studymate/",
      code: "https://github.com/navjot07x-dev/studymate",
    },
    {
      title: "Student Attendance Tracker",
      category: "Web",
      year: "2025",
      description: "Track subject-wise attendance, see percentage at a glance, and get warned before dropping below the 75% threshold.",
      tags: ["JavaScript", "Charts", "DOM"],
      image: "assets/projects/attendance.jpg",
      live: "https://navjot07x-dev.github.io/attendance-tracker/",
      code: "https://github.com/navjot07x-dev/attendance-tracker",
    },
  ],

  // ------------------------------------------------------------
  //  ADD A CERTIFICATE: copy one { ... } block, paste it, edit.
  //  image: put your certificate photo in assets/certs/ first,
  //         e.g. "assets/certs/nptel-c.jpg", or leave "" for the
  //         styled preview. Paste the real verify link in "verify".
  // ------------------------------------------------------------
  certificates: [
    {
      title: "Problem Solving Through Programming in C",
      issuer: "NPTEL / IIT Kharagpur",
      date: "2025",
      credentialId: "NPTEL-C-2025",
      skills: ["C Programming", "Problem Solving"],
      image: "",
      verify: "#",
    },
    {
      title: "Programming in Java",
      issuer: "NPTEL / IIT Madras",
      date: "2025",
      credentialId: "NPTEL-JAVA-2025",
      skills: ["Java", "OOP"],
      image: "",
      verify: "#",
    },
    {
      title: "Crash Course on Python",
      issuer: "Google / Coursera",
      date: "2024",
      credentialId: "GOOG-PY-2024",
      skills: ["Python", "Automation"],
      image: "",
      verify: "#",
    },
    {
      title: "Web Design for Everybody",
      issuer: "University of Michigan / Coursera",
      date: "2026",
      credentialId: "UMICH-WEB-2026",
      skills: ["HTML5", "CSS3", "Responsive Design"],
      image: "",
      verify: "#",
    },
  ],

  // Coding profiles — set handle + url to yours; GitHub stats load live if githubUsername is set above.
  codingProfiles: [
    { platform: "GitHub", icon: "🐙", handle: "@navjot07x-dev", url: "https://github.com/navjot07x-dev" },
    { platform: "LeetCode", icon: "🧩", handle: "@your-username", url: "https://leetcode.com/" },
    { platform: "CodeChef", icon: "👨‍🍳", handle: "@your-username", url: "https://www.codechef.com/" },
    { platform: "HackerRank", icon: "🌱", handle: "@your-username", url: "https://www.hackerrank.com/" },
  ],

  // Achievements — edit/add yours (hackathons, workshops, competitions…)
  achievements: [
    { icon: "🏆", title: "Smart India Hackathon", org: "College Innovation Cell", date: "2026", detail: "Participated as a team member — built a working prototype in 36 hours." },
    { icon: "💻", title: "Web Development Workshop", org: "Technical Fest, Your College", date: "2025", detail: "Attended hands-on sessions on HTML, CSS and JavaScript fundamentals." },
    { icon: "🎓", title: "Tech Fest Volunteer", org: "Your College", date: "2025", detail: "Helped organise coding events and assisted participants during the fest." },
  ],

  // Recommendations — replace with real quotes from teachers/peers (with permission)
  testimonials: [
    { quote: "A sincere and curious student who consistently submits quality work and helps classmates understand concepts.", name: "Computer Science Faculty", role: "Your College — replace with a real teacher's name + quote" },
    { quote: "Great team player — always ready to build, test, and present project ideas with enthusiasm.", name: "Classmate & Project Partner", role: "Replace with a real peer's name + quote" },
  ],

  // Learning log ("Now") — newest first; add a line each month.
  learningLog: [
    { date: "2026", text: "Redesigned my portfolio — clean light interface, custom project covers, live GitHub section, and this log." },
    { date: "2026", text: "Learning React and Spring Boot alongside Semester 4 coursework (Java OOP, DBMS, DSA, Web Tech)." },
    { date: "2026", text: "Published learning notes on DBMS normalisation, Java OOP, and web performance." },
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
        "My takeaway from building the Library Management project: designing these rules on paper first made the SQL queries afterwards far simpler. Five minutes of schema thinking saves hours of debugging.",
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
    {
      title: "What I Learned Building a 3D Portfolio (Three.js)",
      date: "2026",
      tag: "Web · Three.js",
      excerpt: "Drag-to-spin scenes, scroll-driven cameras, and keeping WebGL at 60fps on a student laptop budget.",
      body: [
        "Three.js turns a canvas into a 3D stage: a scene, a camera, lights, and meshes. My hero uses a torus knot, a wireframe cage spinning the opposite way, floating shards and a particle starfield.",
        "The hard part isn't adding objects — it's performance. I capped the device pixel ratio, reduced particle counts on mobile, and paused rendering entirely when the hero scrolls off-screen or the tab is hidden.",
        "Always ship a fallback: if WebGL fails, the page content must still read perfectly. Decoration should never carry information the visitor needs.",
      ],
    },
  ],

  skills: [
    { name: "Java & OOP", level: 80 },
    { name: "HTML · CSS · JavaScript", level: 85 },
    { name: "Python & C", level: 78 },
    { name: "DBMS & SQL", level: 75 },
    { name: "Data Structures & Algorithms", level: 70 },
    { name: "Git, GitHub & Tools", level: 82 },
  ],
};
