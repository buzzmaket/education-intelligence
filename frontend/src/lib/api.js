import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const projectsApi = {
  list: () => api.get('/projects/'),
  get: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects/', data),
  update: (id, data) => api.patch(`/projects/${id}`, data),
}

export const documentsApi = {
  list: (projectId, params) => api.get(`/documents/${projectId}`, { params }),
  upload: (formData) => api.post('/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  createText: (data) => api.post('/documents/text', data),
  get: (id) => api.get(`/documents/doc/${id}`),
  delete: (id) => api.delete(`/documents/${id}`),
}

export const insightsApi = {
  ask: (projectId, question, userId) => api.post('/insights/ask', { project_id: projectId, question, user_id: userId }),
  list: (projectId) => api.get(`/insights/${projectId}`),
  delete: (id) => api.delete(`/insights/${id}`),
}

export const integrationsApi = {
  fetchGovData: (projectId, municipality) => api.post('/integrations/fetch-gov-data', { project_id: projectId, municipality }, { timeout: 90000 }),
  scrapeWebsite: (projectId, url) => api.post('/integrations/scrape-website', { project_id: projectId, url }),
  searchWeb: (projectId, municipality) => api.post('/integrations/search-web', { project_id: projectId, municipality }),
}

export const tasksApi = {
  list: (projectId, params) => api.get(`/tasks/${projectId}`, { params }),
  create: (data) => api.post('/tasks/', data),
  update: (id, data) => api.patch(`/tasks/${id}`, data),
  delete: (id) => api.delete(`/tasks/${id}`),
  // comments
  listComments: (taskId) => api.get(`/tasks/${taskId}/comments`),
  addComment: (taskId, data) => api.post(`/tasks/${taskId}/comments`, data),
  deleteComment: (commentId) => api.delete(`/tasks/comments/${commentId}`),
  // documents
  listDocuments: (taskId) => api.get(`/tasks/${taskId}/documents`),
  attachDocument: (taskId, docId) => api.post(`/tasks/${taskId}/documents/${docId}`),
  detachDocument: (taskId, docId) => api.delete(`/tasks/${taskId}/documents/${docId}`),
}

export const reportsApi = {
  generate: (projectId, phase, title) => api.post('/reports/generate', { project_id: projectId, phase, title }),
  list: (projectId) => api.get(`/reports/${projectId}`),
  exportPdf: (docId) => api.get(`/reports/${docId}/export-pdf`, { responseType: 'blob' }),
}

export const searchApi = {
  query: (projectId, q) => api.get('/search/', { params: { project_id: projectId, q } }),
}

export default api
