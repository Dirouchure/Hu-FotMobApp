const { pool } = require('../config/database');

class Media {
  // Get all media items with filters
  static async getAllMedia(filters = {}) {
    try {
      const {
        page = 1,
        limit = 20,
        type = null,
        category_id = null,
        match_id = null,
        team_id = null,
        player_id = null,
        status = 'approved',
        is_featured = null,
        search = null,
        sort_by = 'created_at',
        sort_order = 'DESC'
      } = filters;

      const offset = (page - 1) * limit;
      
      let query = `
        SELECT 
          mi.*,
          mc.category_name,
          mc.category_type,
          m.match_date,
          m.home_team_id,
          m.away_team_id,
          ht.name as home_team_name,
          at.name as away_team_name,
          t.name as team_name,
          t.team_color,
          p.full_name as player_name,
          p.position as player_position,
          u.username as uploader_username,
          u.full_name as uploader_name,
          COUNT(DISTINCT ml.user_id) as like_count,
          COUNT(DISTINCT mc2.comment_id) as comment_count,
          (SELECT GROUP_CONCAT(tag_name) 
           FROM media_tags mt 
           JOIN media_item_tags mit ON mt.tag_id = mit.tag_id 
           WHERE mit.media_id = mi.media_id) as tags
        FROM media_items mi
        LEFT JOIN media_categories mc ON mi.category_id = mc.category_id
        LEFT JOIN matches m ON mi.match_id = m.match_id
        LEFT JOIN teams ht ON m.home_team_id = ht.team_id
        LEFT JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN teams t ON mi.team_id = t.team_id
        LEFT JOIN players p ON mi.player_id = p.player_id
        LEFT JOIN users u ON mi.uploaded_by = u.user_id
        LEFT JOIN media_likes ml ON mi.media_id = ml.media_id
        LEFT JOIN media_comments mc2 ON mi.media_id = mc2.media_id AND mc2.status = 'active'
        WHERE mi.status = ?
      `;

      const params = [status];

      // Apply filters
      if (type) {
        query += ' AND mi.file_type = ?';
        params.push(type);
      }

      if (category_id) {
        query += ' AND mi.category_id = ?';
        params.push(category_id);
      }

      if (match_id) {
        query += ' AND mi.match_id = ?';
        params.push(match_id);
      }

      if (team_id) {
        query += ' AND mi.team_id = ?';
        params.push(team_id);
      }

      if (player_id) {
        query += ' AND mi.player_id = ?';
        params.push(player_id);
      }

      if (is_featured !== null) {
        query += ' AND mi.is_featured = ?';
        params.push(is_featured ? 1 : 0);
      }

      if (search) {
        query += ' AND (mi.title LIKE ? OR mi.description LIKE ?)';
        const searchTerm = `%${search}%`;
        params.push(searchTerm, searchTerm);
      }

      // Group and sort
      query += ` GROUP BY mi.media_id ORDER BY ${sort_by} ${sort_order} LIMIT ? OFFSET ?`;
      params.push(limit, offset);

      const [mediaItems] = await pool.execute(query, params);

      // Get total count for pagination
      const countQuery = `
        SELECT COUNT(*) as total 
        FROM media_items mi 
        WHERE mi.status = ?
        ${category_id ? ' AND mi.category_id = ?' : ''}
        ${match_id ? ' AND mi.match_id = ?' : ''}
        ${team_id ? ' AND mi.team_id = ?' : ''}
        ${search ? ' AND (mi.title LIKE ? OR mi.description LIKE ?)' : ''}
      `;

      const countParams = [status];
      if (category_id) countParams.push(category_id);
      if (match_id) countParams.push(match_id);
      if (team_id) countParams.push(team_id);
      if (search) {
        const searchTerm = `%${search}%`;
        countParams.push(searchTerm, searchTerm);
      }

      const [countResult] = await pool.execute(countQuery, countParams);
      const total = countResult[0].total;

      return {
        media: mediaItems,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      console.error('Get all media error:', error);
      throw error;
    }
  }

  // Get single media item by ID
  static async getMediaById(mediaId) {
    try {
      const query = `
        SELECT 
          mi.*,
          mc.category_name,
          mc.category_type,
          m.match_date,
          ht.name as home_team_name,
          at.name as away_team_name,
          t.name as team_name,
          t.team_color,
          p.full_name as player_name,
          u.username as uploader_username,
          u.full_name as uploader_name,
          COUNT(DISTINCT ml.user_id) as like_count,
          (SELECT GROUP_CONCAT(CONCAT(mt.tag_id, ':', mt.tag_name)) 
           FROM media_tags mt 
           JOIN media_item_tags mit ON mt.tag_id = mit.tag_id 
           WHERE mit.media_id = mi.media_id) as tags
        FROM media_items mi
        LEFT JOIN media_categories mc ON mi.category_id = mc.category_id
        LEFT JOIN matches m ON mi.match_id = m.match_id
        LEFT JOIN teams ht ON m.home_team_id = ht.team_id
        LEFT JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN teams t ON mi.team_id = t.team_id
        LEFT JOIN players p ON mi.player_id = p.player_id
        LEFT JOIN users u ON mi.uploaded_by = u.user_id
        LEFT JOIN media_likes ml ON mi.media_id = ml.media_id
        WHERE mi.media_id = ?
        GROUP BY mi.media_id
      `;

      const [media] = await pool.execute(query, [mediaId]);
      
      if (media.length === 0) {
        return null;
      }

      // Parse tags
      const mediaItem = media[0];
      if (mediaItem.tags) {
        mediaItem.tags = mediaItem.tags.split(',').map(tag => {
          const [id, name] = tag.split(':');
          return { tag_id: parseInt(id), tag_name: name };
        });
      } else {
        mediaItem.tags = [];
      }

      // Increment view count
      await pool.execute(
        'UPDATE media_items SET view_count = view_count + 1 WHERE media_id = ?',
        [mediaId]
      );

      return mediaItem;
    } catch (error) {
      console.error('Get media by ID error:', error);
      throw error;
    }
  }

  // Create new media item
  static async createMedia(mediaData) {
    try {
      const {
        title,
        description,
        file_name,
        file_path,
        file_type,
        file_size,
        file_extension,
        mime_type,
        category_id,
        match_id,
        team_id,
        player_id,
        tournament_id,
        width,
        height,
        duration,
        thumbnail_path,
        uploaded_by,
        tags = []
      } = mediaData;

      const [result] = await pool.execute(
        `INSERT INTO media_items 
         (title, description, file_name, file_path, file_type, file_size, 
          file_extension, mime_type, category_id, match_id, team_id, 
          player_id, tournament_id, width, height, duration, 
          thumbnail_path, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title, description, file_name, file_path, file_type, file_size,
          file_extension, mime_type, category_id, match_id, team_id,
          player_id, tournament_id, width, height, duration,
          thumbnail_path, uploaded_by
        ]
      );

      const mediaId = result.insertId;

      // Add tags if provided
      if (tags.length > 0) {
        await Media.addTagsToMedia(mediaId, tags);
      }

      return { media_id: mediaId };
    } catch (error) {
      console.error('Create media error:', error);
      throw error;
    }
  }

  // Update media item
  static async updateMedia(mediaId, updateData) {
    try {
      const {
        title,
        description,
        category_id,
        match_id,
        team_id,
        player_id,
        tournament_id,
        status,
        is_featured,
        tags
      } = updateData;

      const updateFields = [];
      const params = [];

      if (title !== undefined) {
        updateFields.push('title = ?');
        params.push(title);
      }

      if (description !== undefined) {
        updateFields.push('description = ?');
        params.push(description);
      }

      if (category_id !== undefined) {
        updateFields.push('category_id = ?');
        params.push(category_id);
      }

      if (match_id !== undefined) {
        updateFields.push('match_id = ?');
        params.push(match_id);
      }

      if (team_id !== undefined) {
        updateFields.push('team_id = ?');
        params.push(team_id);
      }

      if (player_id !== undefined) {
        updateFields.push('player_id = ?');
        params.push(player_id);
      }

      if (tournament_id !== undefined) {
        updateFields.push('tournament_id = ?');
        params.push(tournament_id);
      }

      if (status !== undefined) {
        updateFields.push('status = ?');
        params.push(status);
      }

      if (is_featured !== undefined) {
        updateFields.push('is_featured = ?');
        params.push(is_featured);
      }

      if (updateFields.length === 0) {
        return { success: false, message: 'No fields to update' };
      }

      params.push(mediaId);

      const query = `UPDATE media_items SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE media_id = ?`;
      
      const [result] = await pool.execute(query, params);

      // Update tags if provided
      if (tags !== undefined) {
        await Media.updateMediaTags(mediaId, tags);
      }

      return { success: result.affectedRows > 0 };
    } catch (error) {
      console.error('Update media error:', error);
      throw error;
    }
  }

  // Delete media item
  static async deleteMedia(mediaId) {
    try {
      const [result] = await pool.execute(
        'DELETE FROM media_items WHERE media_id = ?',
        [mediaId]
      );
      return { success: result.affectedRows > 0 };
    } catch (error) {
      console.error('Delete media error:', error);
      throw error;
    }
  }

  // Add tags to media
  static async addTagsToMedia(mediaId, tags) {
    try {
      // First, ensure all tags exist
      for (const tagName of tags) {
        const [existingTag] = await pool.execute(
          'SELECT tag_id FROM media_tags WHERE tag_name = ?',
          [tagName]
        );

        if (existingTag.length === 0) {
          await pool.execute(
            'INSERT INTO media_tags (tag_name) VALUES (?)',
            [tagName]
          );
        }
      }

      // Get tag IDs
      const placeholders = tags.map(() => '?').join(',');
      const [tagResults] = await pool.execute(
        `SELECT tag_id FROM media_tags WHERE tag_name IN (${placeholders})`,
        tags
      );

      // Add relationships
      const tagIds = tagResults.map(tag => tag.tag_id);
      const values = tagIds.map(tagId => [mediaId, tagId]);

      if (values.length > 0) {
        const insertQuery = 'INSERT IGNORE INTO media_item_tags (media_id, tag_id) VALUES ?';
        await pool.query(insertQuery, [values]);
      }

      return true;
    } catch (error) {
      console.error('Add tags to media error:', error);
      throw error;
    }
  }

  // Update media tags
  static async updateMediaTags(mediaId, tags) {
    try {
      // Remove existing tags
      await pool.execute(
        'DELETE FROM media_item_tags WHERE media_id = ?',
        [mediaId]
      );

      // Add new tags
      if (tags.length > 0) {
        await Media.addTagsToMedia(mediaId, tags);
      }

      return true;
    } catch (error) {
      console.error('Update media tags error:', error);
      throw error;
    }
  }

  // Toggle like on media
  static async toggleLike(mediaId, userId) {
    try {
      // Check if already liked
      const [existingLike] = await pool.execute(
        'SELECT like_id FROM media_likes WHERE media_id = ? AND user_id = ?',
        [mediaId, userId]
      );

      if (existingLike.length > 0) {
        // Unlike
        await pool.execute(
          'DELETE FROM media_likes WHERE media_id = ? AND user_id = ?',
          [mediaId, userId]
        );
        return { liked: false };
      } else {
        // Like
        await pool.execute(
          'INSERT INTO media_likes (media_id, user_id) VALUES (?, ?)',
          [mediaId, userId]
        );
        return { liked: true };
      }
    } catch (error) {
      console.error('Toggle like error:', error);
      throw error;
    }
  }

  // Add comment to media
  static async addComment(mediaId, userId, comment, parentCommentId = null) {
    try {
      const [result] = await pool.execute(
        `INSERT INTO media_comments (media_id, user_id, comment, parent_comment_id)
         VALUES (?, ?, ?, ?)`,
        [mediaId, userId, comment, parentCommentId]
      );

      return { comment_id: result.insertId };
    } catch (error) {
      console.error('Add comment error:', error);
      throw error;
    }
  }

  // Get media comments
  static async getMediaComments(mediaId, limit = 50, offset = 0) {
    try {
      const [comments] = await pool.execute(
        `SELECT 
          mc.*,
          u.username,
          u.full_name,
          u.role,
          (SELECT COUNT(*) FROM media_comments mc2 
           WHERE mc2.parent_comment_id = mc.comment_id AND mc2.status = 'active') as reply_count
         FROM media_comments mc
         JOIN users u ON mc.user_id = u.user_id
         WHERE mc.media_id = ? AND mc.status = 'active' AND mc.parent_comment_id IS NULL
         ORDER BY mc.created_at DESC
         LIMIT ? OFFSET ?`,
        [mediaId, limit, offset]
      );

      return comments;
    } catch (error) {
      console.error('Get media comments error:', error);
      throw error;
    }
  }

  // Get media categories
  static async getCategories(type = null) {
    try {
      let query = 'SELECT * FROM media_categories WHERE is_active = TRUE';
      const params = [];

      if (type) {
        query += ' AND category_type = ?';
        params.push(type);
      }

      query += ' ORDER BY category_name ASC';

      const [categories] = await pool.execute(query, params);
      return categories;
    } catch (error) {
      console.error('Get categories error:', error);
      throw error;
    }
  }

  // Get albums
  static async getAlbums(filters = {}) {
    try {
      const {
        page = 1,
        limit = 20,
        album_type = null,
        is_public = true,
        created_by = null,
        search = null
      } = filters;

      const offset = (page - 1) * limit;
      
      let query = `
        SELECT 
          ma.*,
          u.username as creator_username,
          u.full_name as creator_name,
          mi.file_path as cover_image,
          COUNT(ai.media_id) as item_count
        FROM media_albums ma
        LEFT JOIN users u ON ma.created_by = u.user_id
        LEFT JOIN media_items mi ON ma.cover_media_id = mi.media_id
        LEFT JOIN album_items ai ON ma.album_id = ai.album_id
        WHERE ma.is_public = ?
      `;

      const params = [is_public];

      if (album_type) {
        query += ' AND ma.album_type = ?';
        params.push(album_type);
      }

      if (created_by) {
        query += ' AND ma.created_by = ?';
        params.push(created_by);
      }

      if (search) {
        query += ' AND (ma.album_name LIKE ? OR ma.description LIKE ?)';
        const searchTerm = `%${search}%`;
        params.push(searchTerm, searchTerm);
      }

      query += ' GROUP BY ma.album_id ORDER BY ma.created_at DESC LIMIT ? OFFSET ?';
      params.push(limit, offset);

      const [albums] = await pool.execute(query, params);

      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total 
        FROM media_albums ma 
        WHERE ma.is_public = ?
        ${album_type ? ' AND ma.album_type = ?' : ''}
        ${created_by ? ' AND ma.created_by = ?' : ''}
        ${search ? ' AND (ma.album_name LIKE ? OR ma.description LIKE ?)' : ''}
      `;

      const countParams = [is_public];
      if (album_type) countParams.push(album_type);
      if (created_by) countParams.push(created_by);
      if (search) {
        const searchTerm = `%${search}%`;
        countParams.push(searchTerm, searchTerm);
      }

      const [countResult] = await pool.execute(countQuery, countParams);
      const total = countResult[0].total;

      return {
        albums,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      console.error('Get albums error:', error);
      throw error;
    }
  }

  // Get album details
    // Get album details
  static async getAlbumById(albumId) {
    try {
      const [albums] = await pool.execute(
        `SELECT 
          ma.*,
          u.username as creator_username,
          u.full_name as creator_name,
          mi.file_path as cover_image
         FROM media_albums ma
         LEFT JOIN users u ON ma.created_by = u.user_id
         LEFT JOIN media_items mi ON ma.cover_media_id = mi.media_id
         WHERE ma.album_id = ?`,
        [albumId]
      );

      if (albums.length === 0) {
        return null;
      }

      const album = albums[0];

      // Get album items
      const [items] = await pool.execute(
        `SELECT 
          mi.*,
          mc.category_name,
          u.username as uploader_username
         FROM album_items ai
         JOIN media_items mi ON ai.media_id = mi.media_id
         LEFT JOIN media_categories mc ON mi.category_id = mc.category_id
         LEFT JOIN users u ON mi.uploaded_by = u.user_id
         WHERE ai.album_id = ? AND mi.status = 'approved'
         ORDER BY ai.sort_order ASC, ai.added_at DESC`,
        [albumId]
      );

      album.items = items;

      return album;
    } catch (error) {
      console.error('Get album by ID error:', error);
      throw error;
    }
  }

  // Create album
  static async createAlbum(albumData) {
    try {
      const {
        album_name,
        description,
        album_type,
        cover_media_id,
        is_public = true,
        created_by,
        items = []
      } = albumData;

      const [result] = await pool.execute(
        `INSERT INTO media_albums 
         (album_name, description, album_type, cover_media_id, is_public, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [album_name, description, album_type, cover_media_id, is_public, created_by]
      );

      const albumId = result.insertId;

      // Add items to album
      if (items.length > 0) {
        await Media.addItemsToAlbum(albumId, items, created_by);
      }

      return { album_id: albumId };
    } catch (error) {
      console.error('Create album error:', error);
      throw error;
    }
  }

  // Add items to album
  static async addItemsToAlbum(albumId, items, addedBy) {
    try {
      const values = items.map((mediaId, index) => [albumId, mediaId, index + 1, addedBy]);
      
      if (values.length > 0) {
        const query = 'INSERT IGNORE INTO album_items (album_id, media_id, sort_order, added_by) VALUES ?';
        await pool.query(query, [values]);
      }

      // Update album item count
      await pool.execute(
        'UPDATE media_albums SET item_count = item_count + ? WHERE album_id = ?',
        [items.length, albumId]
      );

      return true;
    } catch (error) {
      console.error('Add items to album error:', error);
      throw error;
    }
  }

  // Get featured media
  static async getFeaturedMedia(limit = 12) {
    try {
      const [media] = await pool.execute(
        `SELECT 
          mi.*,
          mc.category_name,
          t.name as team_name,
          u.username as uploader_username
         FROM media_items mi
         LEFT JOIN media_categories mc ON mi.category_id = mc.category_id
         LEFT JOIN teams t ON mi.team_id = t.team_id
         LEFT JOIN users u ON mi.uploaded_by = u.user_id
         WHERE mi.status = 'approved' AND mi.is_featured = TRUE
         ORDER BY mi.created_at DESC
         LIMIT ?`,
        [limit]
      );

      return media;
    } catch (error) {
      console.error('Get featured media error:', error);
      throw error;
    }
  }

  // Get media statistics
  static async getStatistics() {
    try {
      const [stats] = await pool.execute(`
        SELECT 
          COUNT(*) as total_media,
          SUM(CASE WHEN file_type = 'image' THEN 1 ELSE 0 END) as total_images,
          SUM(CASE WHEN file_type = 'video' THEN 1 ELSE 0 END) as total_videos,
          SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN is_featured = TRUE THEN 1 ELSE 0 END) as featured,
          SUM(view_count) as total_views,
          SUM(download_count) as total_downloads,
          COUNT(DISTINCT uploaded_by) as total_uploaders
        FROM media_items
      `);

      const [recentUploads] = await pool.execute(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as count,
          file_type
        FROM media_items
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY DATE(created_at), file_type
        ORDER BY date DESC
      `);

      return {
        summary: stats[0],
        recent: recentUploads
      };
    } catch (error) {
      console.error('Get media statistics error:', error);
      throw error;
    }
  }

  // Get related media
  static async getRelatedMedia(mediaId, limit = 6) {
    try {
      // Get current media details
      const [currentMedia] = await pool.execute(
        'SELECT category_id, match_id, team_id, player_id FROM media_items WHERE media_id = ?',
        [mediaId]
      );

      if (currentMedia.length === 0) {
        return [];
      }

      const media = currentMedia[0];
      
      let query = `
        SELECT 
          mi.*,
          mc.category_name,
          u.username as uploader_username
        FROM media_items mi
        LEFT JOIN media_categories mc ON mi.category_id = mc.category_id
        LEFT JOIN users u ON mi.uploaded_by = u.user_id
        WHERE mi.status = 'approved' AND mi.media_id != ?
      `;

      const params = [mediaId];

      // Add conditions based on current media
      if (media.category_id) {
        query += ' AND mi.category_id = ?';
        params.push(media.category_id);
      } else if (media.match_id) {
        query += ' AND mi.match_id = ?';
        params.push(media.match_id);
      } else if (media.team_id) {
        query += ' AND mi.team_id = ?';
        params.push(media.team_id);
      } else if (media.player_id) {
        query += ' AND mi.player_id = ?';
        params.push(media.player_id);
      }

      query += ' ORDER BY mi.created_at DESC LIMIT ?';
      params.push(limit);

      const [relatedMedia] = await pool.execute(query, params);
      return relatedMedia;
    } catch (error) {
      console.error('Get related media error:', error);
      throw error;
    }
  }
}

module.exports = Media;