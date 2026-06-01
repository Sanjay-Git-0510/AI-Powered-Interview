function clip(text, max = 400) {
  if (!text) return '';
  const t = String(text).replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function interviewContext(interview) {
  const skills = (interview.extractedSkills || []).slice(0, 8).join(', ');
  const reqs = (interview.alignedRequirements || []).slice(0, 5).join('; ');
  const role = interview.selectedRoleTitle || 'Software Engineer';
  return { skills, reqs, role };
}

module.exports = { clip, interviewContext };
