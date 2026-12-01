import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 12000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
}, (error) => Promise.reject(error));

export const authAPI = {
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    return response.data;
  },
  register: async ({ name, email, password, role, department }) => {
    const response = await api.post('/auth/register', { name, email, password, role, department });
    return response.data;
  },
  getProfile: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
  getState: async (userId) => {
    const params = userId ? { user_id: userId } : {};
    const response = await api.get('/auth/state', { params });
    return response.data;
  }
};

export const requestsAPI = {
  getAll: async (params = {}) => {
    const response = await api.get('/requests', { params });
    return response.data;
  },
  create: async ({ description, amount, user_id }) => {
    const response = await api.post('/requests', { description, amount, user_id });
    return response.data;
  },
  updateStatus: async (id, { status, action_taken, admin_name, role }) => {
    const response = await api.patch(`/requests/${id}/status`, { status, action_taken, admin_name, role });
    return response.data;
  },
  escalate: async (id, { reason, target_lead }) => {
    const response = await api.post(`/requests/${id}/escalate`, { reason, target_lead });
    return response.data;
  },
  submitFeedback: async (id, { satisfied, comment }) => {
    const response = await api.post(`/requests/${id}/feedback`, { satisfied, comment });
    return response.data;
  },
  advance: async (id, action_taken) => {
    const response = await api.post(`/requests/${id}/advance`, { action_taken });
    return response.data;
  },
  sendHelperChat: async ({ message, history, requestId }) => {
    const response = await api.post('/requests/helper-chat', { message, history, requestId });
    return response.data;
  }
};

export const helperChatAPI = {
  sendMessage: async ({ message, history, requestId }) => {
    const response = await api.post('/requests/helper-chat', { message, history, requestId });
    return response.data;
  }
};

export const dashboardAPI = {
  getStats: async () => {
    const response = await api.get('/dashboard/stats');
    return response.data;
  }
};

export default api;
