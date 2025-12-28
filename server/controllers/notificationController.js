const Notification = require('../models/Notification');

const notificationController = {
  // Get user notifications
  getUserNotifications: async (req, res) => {
    try {
      const { limit = 20, offset = 0, unreadOnly = false } = req.query;
      const userId = req.user.user_id;

      const notifications = await Notification.getUserNotifications(
        userId, 
        parseInt(limit), 
        parseInt(offset), 
        unreadOnly === 'true'
      );

      const unreadCount = await Notification.getUnreadCount(userId);

      res.json({
        success: true,
        data: notifications,
        meta: {
          total: notifications.length,
          unread_count: unreadCount,
          limit: parseInt(limit),
          offset: parseInt(offset)
        }
      });
    } catch (error) {
      console.error('Get user notifications error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notifications'
      });
    }
  },

  // Mark notification as read
  markAsRead: async (req, res) => {
    try {
      const { notificationId } = req.params;
      const userId = req.user.user_id;

      const success = await Notification.markAsRead(notificationId, userId);

      if (success) {
        res.json({
          success: true,
          message: 'Notification marked as read'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Notification not found'
        });
      }
    } catch (error) {
      console.error('Mark as read error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to mark notification as read'
      });
    }
  },

  // Mark all notifications as read
  markAllAsRead: async (req, res) => {
    try {
      const userId = req.user.user_id;
      const count = await Notification.markAllAsRead(userId);

      res.json({
        success: true,
        message: `Marked ${count} notifications as read`,
        count
      });
    } catch (error) {
      console.error('Mark all as read error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to mark notifications as read'
      });
    }
  },

  // Delete notification
  deleteNotification: async (req, res) => {
    try {
      const { notificationId } = req.params;
      const userId = req.user.user_id;

      const success = await Notification.delete(notificationId, userId);

      if (success) {
        res.json({
          success: true,
          message: 'Notification deleted'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Notification not found'
        });
      }
    } catch (error) {
      console.error('Delete notification error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete notification'
      });
    }
  },

  // Get notification preferences
  getPreferences: async (req, res) => {
    try {
      const userId = req.user.user_id;
      const preferences = await Notification.getUserPreferences(userId);

      res.json({
        success: true,
        data: preferences
      });
    } catch (error) {
      console.error('Get preferences error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notification preferences'
      });
    }
  },

  // Update notification preferences
  updatePreferences: async (req, res) => {
    try {
      const userId = req.user.user_id;
      const { preferences } = req.body;

      if (!preferences || !Array.isArray(preferences)) {
        return res.status(400).json({
          success: false,
          error: 'Preferences array is required'
        });
      }

      await Notification.updateUserPreferences(userId, preferences);

      res.json({
        success: true,
        message: 'Notification preferences updated'
      });
    } catch (error) {
      console.error('Update preferences error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update notification preferences'
      });
    }
  },

  // Send test notification
  sendTestNotification: async (req, res) => {
    try {
      const userId = req.user.user_id;
      const { type = 'match_scheduled' } = req.body;

      const notification = {
        user_id: userId,
        notification_type: type,
        title: 'Test Notification',
        message: 'This is a test notification from HU FotMob. Everything is working correctly!',
        data: JSON.stringify({
          test: true,
          timestamp: new Date().toISOString(),
          user_id: userId
        }),
        priority: 'low',
        channel: 'in_app',
        status: 'sent'
      };

      const result = await Notification.create(notification);

      res.json({
        success: true,
        message: 'Test notification sent successfully',
        notification_id: result.notification_id,
        notification: notification
      });
    } catch (error) {
      console.error('Send test notification error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to send test notification'
      });
    }
  },

  // Schedule match reminders (admin only)
  scheduleMatchReminders: async (req, res) => {
    try {
      const { match_id } = req.body;

      if (!match_id) {
        return res.status(400).json({
          success: false,
          error: 'Match ID is required'
        });
      }

      const notifications = await Notification.scheduleMatchReminders(match_id);

      res.json({
        success: true,
        message: `Match reminder notifications scheduled`,
        count: notifications.length,
        notifications: notifications
      });
    } catch (error) {
      console.error('Schedule match reminders error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to schedule match reminders'
      });
    }
  },

  // Send match result notifications (admin only)
  sendMatchResultNotifications: async (req, res) => {
    try {
      const { match_id } = req.body;

      if (!match_id) {
        return res.status(400).json({
          success: false,
          error: 'Match ID is required'
        });
      }

      const notifications = await Notification.sendMatchResultNotifications(match_id);

      res.json({
        success: true,
        message: `Match result notifications sent to ${notifications.length} users`,
        count: notifications.length
      });
    } catch (error) {
      console.error('Send match result notifications error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to send match result notifications'
      });
    }
  },

  // Get notification statistics (admin only)
  getStatistics: async (req, res) => {
    try {
      const stats = await Notification.getStatistics();

      res.json({
        success: true,
        data: stats,
        time_period: 'last_30_days'
      });
    } catch (error) {
      console.error('Get statistics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notification statistics'
      });
    }
  }
};

module.exports = notificationController;