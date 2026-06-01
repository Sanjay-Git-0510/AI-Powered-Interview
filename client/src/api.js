const API_BASE = '/api/interview';

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Request failed');
  }
  return data;
}

export async function analyzeResume(file) {
  const formData = new FormData();
  formData.append('resume', file);

  const res = await fetch(`${API_BASE}/analyze-resume`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse(res);
}

export async function startInterview(
  resume,
  jobDescription,
  selectedRoleTitle,
  { extractedSkills, alignedRequirements } = {}
) {
  const res = await fetch(`${API_BASE}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      resume,
      jobDescription,
      selectedRoleTitle,
      extractedSkills,
      alignedRequirements,
    }),
  });
  return handleResponse(res);
}

export async function getInterview(id) {
  const res = await fetch(`${API_BASE}/${id}`);
  return handleResponse(res);
}

export async function submitAnswer(id, payload) {
  const res = await fetch(`${API_BASE}/${id}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function endInterview(id) {
  const res = await fetch(`${API_BASE}/${id}/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return handleResponse(res);
}
