// Add to existing api.js file

// ==================== LIVE MATCHES API ====================
export const liveMatchAPI = {
  // Live match operations
  getLiveMatches: () => api.get('/live-matches/live'),
  getLiveMatchDetails: (id) => api.get(`/live-matches/${id}/details`),
  getMatchTimeline: (id) => api.get(`/live-matches/${id}/timeline`),
  
  // Admin operations
  startLiveMatch: (matchData) => api.post('/live-matches/start', matchData),
  endLiveMatch: (matchData) => api.post('/live-matches/end', matchData),
  addMatchEvent: (eventData) => api.post('/live-matches/events', eventData),
  updateLiveScore: (id, scoreData) => api.patch(`/live-matches/${id}/score`, scoreData),
  startLiveMatch: (id) => api.post(`/live-matches/${id}/start`),
  endLiveMatch: (id) => api.post(`/live-matches/${id}/end`),
  addCommentary: (commentaryData) => api.post('/live-matches/commentary', commentaryData),
  updateMatchStatus: (statusData) => api.post('/live-matches/status', statusData),
  updateStatistics: (statsData) => api.post('/live-matches/statistics', statsData),
};