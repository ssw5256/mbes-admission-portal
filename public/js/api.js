async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    ...options
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) {
    throw new Error((data && data.error) || 'Request failed');
  }
  return data;
}

async function requireUser(allowedRole) {
  try {
    const { user } = await api('/auth/me');
    if (allowedRole && user.role !== allowedRole) {
      window.location.href = user.role === 'admin' ? '/admin.html' : '/clerk.html';
      return null;
    }
    return user;
  } catch (e) {
    window.location.href = '/login.html';
    return null;
  }
}

function statusBadge(status) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return `<span class="badge ${status}">${label}</span>`;
}
