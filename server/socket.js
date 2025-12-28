import io from 'socket.io-client';

class SocketService {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
  }

  connect(token) {
    if (this.socket?.connected) {
      return this.socket;
    }

    const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
    
    this.socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: { token }
    });

    this.setupEventListeners();
    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.listeners.clear();
    }
  }

  setupEventListeners() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('Socket connected:', this.socket.id);
      this.emitEvent('socket-connected', { socketId: this.socket.id });
    });

    this.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      this.emitEvent('socket-disconnected', { reason });
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      this.emitEvent('socket-error', { error });
    });

    // Match events
    this.socket.on('match-update', (data) => {
      this.emitEvent('match-update', data);
    });

    this.socket.on('match-event-added', (data) => {
      this.emitEvent('match-event-added', data);
    });

    this.socket.on('match-status-updated', (data) => {
      this.emitEvent('match-status-updated', data);
    });

    this.socket.on('commentary-added', (data) => {
      this.emitEvent('commentary-added', data);
    });

    this.socket.on('statistics-updated', (data) => {
      this.emitEvent('statistics-updated', data);
    });
  }

  // Join match room
  joinMatch(matchId) {
    if (this.socket?.connected) {
      this.socket.emit('join-match', matchId);
    }
  }

  // Leave match room
  leaveMatch(matchId) {
    if (this.socket?.connected) {
      this.socket.emit('leave-match', matchId);
    }
  }

  // Send match update (admin only)
  sendMatchUpdate(matchId, type, data) {
    if (this.socket?.connected) {
      this.socket.emit('update-match', {
        matchId,
        event: data,
        type
      });
    }
  }

  // Send admin control command
  sendAdminControl(matchId, action, data = {}) {
    if (this.socket?.connected) {
      this.socket.emit('admin-control', {
        matchId,
        action,
        data
      });
    }
  }

  // Event listener management
  addEventListener(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
  }

  removeEventListener(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emitEvent(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in ${event} callback:`, error);
        }
      });
    }
  }

  // Check connection status
  isConnected() {
    return this.socket?.connected || false;
  }

  // Get socket ID
  getSocketId() {
    return this.socket?.id || null;
  }
}

// Create singleton instance
const socketService = new SocketService();
export default socketService;