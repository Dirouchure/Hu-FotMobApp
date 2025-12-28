const express = require('express');
const cors = require('cors');
const http = require('http');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Socket.io setup (if you implemented live matches)
let socketServer = null;
try {
  const SocketServer = require('./socket/socketServer');
  socketServer = new SocketServer(server);
  console.log('🔌 Socket.io server initialized');
} catch (error) {
  console.log('⚠️  Socket.io not configured, continuing without it');
}

// Middleware
app.use(cors());
app.use(express.json());

// Add socket to request object if available
app.use((req, res, next) => {
  if (socketServer) {
    req.io = socketServer.io;
  }
  next();
});

// Import routes
const mediaRoutes = require('./routes/mediaRoutes');
const authRoutes = require('./routes/authRoutes');
const teamRoutes = require('./routes/teamRoutes');
const playerRoutes = require('./routes/playerRoutes');
const matchRoutes = require('./routes/matchRoutes');
const venueRoutes = require('./routes/venueRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const liveMatchRoutes = require('./routes/liveMatchRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const bracketRoutes = require('./routes/bracketRoutes');
const notificationRoutes = require('./routes/notificationRoutes'); // NEW

// Use routes
app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/live-matches', liveMatchRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/brackets', bracketRoutes);
app.use('/api/notifications', notificationRoutes); // NEW
app.use('/api/media', mediaRoutes); //new

// Test route
app.get('/api/test', (req, res) => {
  res.json({ 
    message: 'Server is running!',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      database: 'connected',
      socket: socketServer ? 'active' : 'disabled'
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    path: req.originalUrl
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}/api`);
  console.log(`🔍 Test endpoint: http://localhost:${PORT}/api/test`);
  console.log(`❤️  Health check: http://localhost:${PORT}/api/health`);
  console.log(`🏆 Bracket API: http://localhost:${PORT}/api/brackets`);
  console.log(`🔔 Notifications API: http://localhost:${PORT}/api/notifications`); // NEW
  
  if (socketServer) {
    console.log(`🔌 Socket.io server is ready`);
  }
});