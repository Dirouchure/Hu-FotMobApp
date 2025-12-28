const socketIO = require("socket.io");

class SocketServer {
  constructor(server) {
    this.io = socketIO(server, {
      cors: {
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true,
      },
      transports: ["websocket", "polling"],
    });

    this.activeMatches = new Map(); // Store active match rooms
    this.setupSocketEvents();
  }

  setupSocketEvents() {
    this.io.on("connection", (socket) => {
      console.log("🔌 New client connected:", socket.id);

      // Join match room
      socket.on("join-match", (matchId) => {
        socket.join(`match-${matchId}`);
        console.log(`Client ${socket.id} joined match ${matchId}`);

        // Send current match data
        if (this.activeMatches.has(matchId)) {
          socket.emit("match-data", this.activeMatches.get(matchId));
        }
      });

      // Leave match room
      socket.on("leave-match", (matchId) => {
        socket.leave(`match-${matchId}`);
        console.log(`Client ${socket.id} left match ${matchId}`);
      });

      // Update match data (admin only)
      socket.on("update-match", (data) => {
        const { matchId, event, type } = data;

        // Store in active matches
        if (!this.activeMatches.has(matchId)) {
          this.activeMatches.set(matchId, {
            events: [],
            statistics: {},
            commentary: [],
          });
        }

        const matchData = this.activeMatches.get(matchId);

        switch (type) {
          case "event":
            matchData.events.unshift(event);
            break;
          case "statistic":
            matchData.statistics = { ...matchData.statistics, ...event };
            break;
          case "commentary":
            matchData.commentary.unshift(event);
            break;
          case "score":
            matchData.score = event;
            break;
          case "status":
            matchData.status = event;
            break;
        }

        // Broadcast to all clients in match room
        this.io.to(`match-${matchId}`).emit("match-update", {
          type,
          data: event,
          timestamp: new Date().toISOString(),
        });

        console.log(`Match ${matchId} updated: ${type}`);
      });

      // Admin control
      socket.on("admin-control", (data) => {
        const { matchId, action, data: actionData } = data;

        switch (action) {
          case "start-match":
            this.io.to(`match-${matchId}`).emit("match-started", actionData);
            break;
          case "end-match":
            this.io.to(`match-${matchId}`).emit("match-ended", actionData);
            this.activeMatches.delete(matchId);
            break;
          case "pause-match":
            this.io.to(`match-${matchId}`).emit("match-paused", actionData);
            break;
          case "resume-match":
            this.io.to(`match-${matchId}`).emit("match-resumed", actionData);
            break;
        }
      });

      // Disconnect
      socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
      });
    });
  }

  // Emit match update to specific room
  emitToMatch(matchId, event, data) {
    this.io.to(`match-${matchId}`).emit(event, data);
  }

  // Broadcast to all connected clients
  broadcast(event, data) {
    this.io.emit(event, data);
  }
}

module.exports = SocketServer;
