const ROLE_TEMPLATES = [
  {
    id: 'role-fullstack',
    title: 'Full Stack Software Engineer',
    matchScore: 88,
    rationale: 'Matches web and API experience common on tech resumes.',
    requirements: [
      'React or similar frontend framework',
      'Node.js or backend APIs',
      'Database design (SQL or NoSQL)',
      'RESTful services',
    ],
    description:
      'Build end-to-end features across frontend and backend. Collaborate on code reviews, testing, and deployment. Strong problem-solving and communication required.',
  },
  {
    id: 'role-backend',
    title: 'Backend Engineer',
    matchScore: 82,
    rationale: 'Fits candidates with server-side and data focus.',
    requirements: [
      'API design and implementation',
      'Databases and queries',
      'Scalability basics',
      'Security best practices',
    ],
    description:
      'Design and maintain scalable backend services. Optimize performance, integrate third-party APIs, and ensure reliable data storage.',
  },
  {
    id: 'role-frontend',
    title: 'Frontend Developer',
    matchScore: 80,
    rationale: 'Aligned with UI and client-side engineering skills.',
    requirements: [
      'Modern JavaScript framework',
      'Responsive UI development',
      'State management',
      'Accessibility awareness',
    ],
    description:
      'Deliver polished user interfaces and smooth UX. Work with designers and backend teams to ship accessible, performant web applications.',
  },
];

const SKILL_KEYWORDS = [
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'Python',
  'Java',
  'MongoDB',
  'SQL',
  'AWS',
  'Docker',
  'Git',
  'REST',
  'HTML',
  'CSS',
  'Express',
  'Angular',
  'Vue',
  'C++',
  'C#',
  '.NET',
  'Kubernetes',
  'GraphQL',
  'Redis',
  'PostgreSQL',
];

function extractSkillsFromText(resume) {
  const lower = resume.toLowerCase();
  const found = SKILL_KEYWORDS.filter((skill) =>
    lower.includes(skill.toLowerCase())
  );
  const lines = resume
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && l.length < 80);
  const fromLines = lines
    .filter((l) => /skills?|technologies|stack/i.test(l) || l.includes(','))
    .flatMap((l) => l.split(/[,;|•·]/))
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 40);

  return [...new Set([...found, ...fromLines])].slice(0, 10);
}

function suggestJobsOffline(resumeText) {
  const skills = extractSkillsFromText(resumeText);
  const summary =
    skills.length > 0
      ? `Candidate profile highlights ${skills.slice(0, 5).join(', ')}.`
      : 'Technology professional with experience suitable for software engineering roles.';

  return {
    extractedSkills: skills.length ? skills : ['JavaScript', 'Problem solving', 'Team collaboration'],
    candidateSummary: summary,
    jobOptions: ROLE_TEMPLATES.map((t) => ({ ...t })),
    offlineMode: true,
  };
}

module.exports = { suggestJobsOffline, extractSkillsFromText };
