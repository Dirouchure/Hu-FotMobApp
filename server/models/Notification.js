const { pool } = require('../config/database');

class Notification {
  // Create a new notification
  static async create(notificationData) {
    try {
      const {
        user_id,
        team_id,
        notification_type,
        title,
        message,
        data = null,
        priority = 'medium',
        channel = 'in_app',
        status = 'pending',
        scheduled_for = null
      } = notificationData;

      const [result] = await pool.execute(
        `INSERT INTO notifications 
         (user_id, team_id, notification_type, title, message, data, priority, channel, status, scheduled_for)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user_id, team_id, notification_type, title, message, 
         data ? JSON.stringify(data) : null, priority, channel, status, scheduled_for]
      );

      return { notification_id: result.insertId };
    } catch (error) {
      console.error('Create notification error:', error);
      throw error;
    }
  }

  // Create notification for multiple users
  static async createBulk(notificationsData) {
    try {
      if (notificationsData.length === 0) return [];

      const values = [];
      const placeholders = [];
      
      notificationsData.forEach(notification => {
        values.push(
          notification.user_id,
          notification.team_id,
          notification.notification_type,
          notification.title,
          notification.message,
          notification.data ? JSON.stringify(notification.data) : null,
          notification.priority || 'medium',
          notification.channel || 'in_app',
          notification.status || 'pending',
          notification.scheduled_for || null
        );
        placeholders.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      });

      const query = `INSERT INTO notifications 
                     (user_id, team_id, notification_type, title, message, data, priority, channel, status, scheduled_for)
                     VALUES ${placeholders.join(', ')}`;

      const [result] = await pool.execute(query, values);
      return result.affectedRows;
    } catch (error) {
      console.error('Create bulk notifications error:', error);
      throw error;
    }
  }

  // Get user notifications
  static async getUserNotifications(userId, limit = 20, offset = 0, unreadOnly = false) {
    try {
      let query = `SELECT 
        n.*,
        t.name as team_name,
        t.team_color
       FROM notifications n
       LEFT JOIN teams t ON n.team_id = t.team_id
       WHERE n.user_id = ?`;
      
      const params = [userId];
      
      if (unreadOnly) {
        query += ' AND n.status = "sent" AND n.read_at IS NULL';
      }
      
      query += ' ORDER BY n.created_at DESC, n.priority DESC LIMIT ? OFFSET ?';
      params.push(limit, offset);

      const [notifications] = await pool.execute(query, params);
      return notifications;
    } catch (error) {
      console.error('Get user notifications error:', error);
      throw error;
    }
  }

  // Mark notification as read
  static async markAsRead(notificationId, userId) {
    try {
      const [result] = await pool.execute(
        `UPDATE notifications 
         SET status = 'read', read_at = CURRENT_TIMESTAMP
         WHERE notification_id = ? AND user_id = ?`,
        [notificationId, userId]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Mark as read error:', error);
      throw error;
    }
  }

  // Mark all notifications as read
  static async markAllAsRead(userId) {
    try {
      const [result] = await pool.execute(
        `UPDATE notifications 
         SET status = 'read', read_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND status = 'sent' AND read_at IS NULL`,
        [userId]
      );
      return result.affectedRows;
    } catch (error) {
      console.error('Mark all as read error:', error);
      throw error;
    }
  }

  // Delete notification
  static async delete(notificationId, userId) {
    try {
      const [result] = await pool.execute(
        'DELETE FROM notifications WHERE notification_id = ? AND user_id = ?',
        [notificationId, userId]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Delete notification error:', error);
      throw error;
    }
  }

  // Get unread count for user
  static async getUnreadCount(userId) {
    try {
      const [result] = await pool.execute(
        `SELECT COUNT(*) as count 
         FROM notifications 
         WHERE user_id = ? AND status = 'sent' AND read_at IS NULL`,
        [userId]
      );
      return result[0].count;
    } catch (error) {
      console.error('Get unread count error:', error);
      throw error;
    }
  }

  // Get notification preferences
  static async getUserPreferences(userId) {
    try {
      const [preferences] = await pool.execute(
        `SELECT * FROM user_notification_preferences 
         WHERE user_id = ?`,
        [userId]
      );
      return preferences;
    } catch (error) {
      console.error('Get user preferences error:', error);
      throw error;
    }
  }

  // Update notification preferences
  static async updateUserPreferences(userId, preferences) {
    try {
      await pool.execute(
        'DELETE FROM user_notification_preferences WHERE user_id = ?',
        [userId]
      );

      if (preferences.length > 0) {
        const values = [];
        const placeholders = [];
        
        preferences.forEach(pref => {
          values.push(
            userId,
            pref.notification_type,
            pref.email_enabled ? 1 : 0,
            pref.sms_enabled ? 1 : 0,
            pref.push_enabled ? 1 : 0,
            pref.in_app_enabled ? 1 : 0
          );
          placeholders.push('(?, ?, ?, ?, ?, ?)');
        });

        const query = `INSERT INTO user_notification_preferences 
                       (user_id, notification_type, email_enabled, sms_enabled, push_enabled, in_app_enabled)
                       VALUES ${placeholders.join(', ')}`;
        
        await pool.execute(query, values);
      }

      return true;
    } catch (error) {
      console.error('Update user preferences error:', error);
      throw error;
    }
  }

  // Get notification template
  static async getTemplate(templateName, templateType) {
    try {
      const [templates] = await pool.execute(
        `SELECT * FROM notification_templates 
         WHERE template_name = ? AND template_type = ? AND status = 'active'`,
        [templateName, templateType]
      );
      return templates[0] || null;
    } catch (error) {
      console.error('Get template error:', error);
      throw error;
    }
  }

  // Schedule match reminder notifications
  static async scheduleMatchReminders(matchId) {
    try {
      // For now, just create a simple notification for admin
      const notification = {
        user_id: 1, // Admin user
        notification_type: 'match_scheduled',
        title: 'Match Reminder Scheduled',
        message: `Match reminders have been scheduled for match ID: ${matchId}`,
        data: JSON.stringify({ match_id: matchId }),
        priority: 'medium',
        channel: 'in_app',
        status: 'sent'
      };

      const result = await Notification.create(notification);
      return [notification];
    } catch (error) {
      console.error('Schedule match reminders error:', error);
      throw error;
    }
  }

  // Send match result notifications
  static async sendMatchResultNotifications(matchId) {
    try {
      // Create notifications for all active users
      const [users] = await pool.execute(
        `SELECT user_id FROM users WHERE status = 'active'`
      );

      const notifications = users.map(user => ({
        user_id: user.user_id,
        notification_type: 'match_result',
        title: 'Match Result Available',
        message: `Match result for match ID ${matchId} has been published`,
        data: JSON.stringify({ match_id: matchId }),
        priority: 'medium',
        channel: 'in_app',
        status: 'pending'
      }));

      if (notifications.length > 0) {
        await Notification.createBulk(notifications);
      }

      return notifications;
    } catch (error) {
      console.error('Send match result notifications error:', error);
      throw error;
    }
  }

  // Get pending notifications for sending
  static async getPendingNotifications(limit = 100) {
    try {
      const [notifications] = await pool.execute(
        `SELECT n.*, u.email, u.full_name, u.role
         FROM notifications n
         JOIN users u ON n.user_id = u.user_id
         WHERE n.status = 'pending' 
         AND (n.scheduled_for IS NULL OR n.scheduled_for <= NOW())
         ORDER BY n.priority DESC, n.created_at ASC
         LIMIT ?`,
        [limit]
      );
      return notifications;
    } catch (error) {
      console.error('Get pending notifications error:', error);
      throw error;
    }
  }

  // Update notification status
  static async updateStatus(notificationId, status, error = null) {
    try {
      const [result] = await pool.execute(
        `UPDATE notifications 
         SET status = ?, sent_at = CASE WHEN ? = 'sent' THEN CURRENT_TIMESTAMP ELSE NULL END,
             error_message = ?
         WHERE notification_id = ?`,
        [status, status, error, notificationId]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Update notification status error:', error);
      throw error;
    }
  }

  // Get notification statistics
  static async getStatistics() {
    try {
      const [stats] = await pool.execute(`
        SELECT 
          COUNT(*) as total_notifications,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN status = 'read' THEN 1 ELSE 0 END) as read,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
          notification_type,
          COUNT(DISTINCT user_id) as unique_users
        FROM notifications
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
        GROUP BY notification_type
        ORDER BY total_notifications DESC
      `);

      const [dailyStats] = await pool.execute(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as count,
          notification_type
        FROM notifications
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY DATE(created_at), notification_type
        ORDER BY date DESC
      `);

      return { summary: stats, daily: dailyStats };
    } catch (error) {
      console.error('Get statistics error:', error);
      throw error;
    }
  }
}

module.exports = Notification;