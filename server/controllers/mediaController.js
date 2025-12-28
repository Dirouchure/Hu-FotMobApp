const Media = require('../models/Media');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/media';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB max file size
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|mp4|mov|avi|pdf|doc|docx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error('Only image, video, and document files are allowed'));
    }
  }
});

const mediaController = {
  // Get all media with filters
  getAllMedia: async (req, res) => {
    try {
      const filters = {
        page: req.query.page || 1,
        limit: req.query.limit || 20,
        type: req.query.type,
        category_id: req.query.category_id,
        match_id: req.query.match_id,
        team_id: req.query.team_id,
        player_id: req.query.player_id,
        status: req.query.status || 'approved',
        is_featured: req.query.is_featured,
        search: req.query.search,
        sort_by: req.query.sort_by || 'created_at',
        sort_order: req.query.sort_order || 'DESC'
      };

      const result = await Media.getAllMedia(filters);

      res.json({
        success: true,
        data: result.media,
        pagination: result.pagination
      });
    } catch (error) {
      console.error('Get all media error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get media items'
      });
    }
  },

  // Get single media item
  getMediaById: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const media = await Media.getMediaById(mediaId);

      if (!media) {
        return res.status(404).json({
          success: false,
          error: 'Media not found'
        });
      }

      // Get related media
      const relatedMedia = await Media.getRelatedMedia(mediaId);

      res.json({
        success: true,
        data: media,
        related: relatedMedia
      });
    } catch (error) {
      console.error('Get media by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get media item'
      });
    }
  },

  // Upload media file
  uploadMedia: [
    upload.single('file'),
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            error: 'No file uploaded'
          });
        }

        const userId = req.user.user_id;
        const {
          title,
          description,
          category_id,
          match_id,
          team_id,
          player_id,
          tournament_id,
          tags
        } = req.body;

        // Determine file type
        let fileType = 'document';
        const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
        const videoTypes = ['video/mp4', 'video/mov', 'video/avi'];

        if (imageTypes.includes(req.file.mimetype)) {
          fileType = 'image';
        } else if (videoTypes.includes(req.file.mimetype)) {
          fileType = 'video';
        }

        // Create thumbnail for images/videos (simplified - in production use sharp/ffmpeg)
        let thumbnailPath = null;
        if (fileType === 'image') {
          thumbnailPath = req.file.path; // Same as original for now
        }

        const mediaData = {
          title: title || req.file.originalname,
          description: description || '',
          file_name: req.file.originalname,
          file_path: req.file.path,
          file_type: fileType,
          file_size: req.file.size,
          file_extension: path.extname(req.file.originalname).substring(1),
          mime_type: req.file.mimetype,
          category_id: category_id || null,
          match_id: match_id || null,
          team_id: team_id || null,
          player_id: player_id || null,
          tournament_id: tournament_id || null,
          width: null, // Would need image processing
          height: null,
          duration: null, // Would need video processing
          thumbnail_path: thumbnailPath,
          uploaded_by: userId,
          tags: tags ? tags.split(',') : []
        };

        const result = await Media.createMedia(mediaData);

        res.json({
          success: true,
          message: 'Media uploaded successfully',
          data: {
            media_id: result.media_id,
            file_path: req.file.path,
            title: mediaData.title
          }
        });
      } catch (error) {
        console.error('Upload media error:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to upload media'
        });
      }
    }
  ],

  // Update media item
  updateMedia: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const updateData = req.body;

      const result = await Media.updateMedia(mediaId, updateData);

      if (result.success) {
        res.json({
          success: true,
          message: 'Media updated successfully'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Media not found'
        });
      }
    } catch (error) {
      console.error('Update media error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update media'
      });
    }
  },

  // Delete media item
  deleteMedia: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const userId = req.user.user_id;

      // Check if user owns the media or is admin
      const media = await Media.getMediaById(mediaId);
      if (!media) {
        return res.status(404).json({
          success: false,
          error: 'Media not found'
        });
      }

      // Only allow deletion if user is owner or admin
      if (media.uploaded_by !== userId && req.user.role !== 'super_admin') {
        return res.status(403).json({
          success: false,
          error: 'You do not have permission to delete this media'
        });
      }

      // Delete file from filesystem
      try {
        if (fs.existsSync(media.file_path)) {
          fs.unlinkSync(media.file_path);
        }
        if (media.thumbnail_path && fs.existsSync(media.thumbnail_path)) {
          fs.unlinkSync(media.thumbnail_path);
        }
      } catch (fsError) {
        console.error('File deletion error:', fsError);
      }

      const result = await Media.deleteMedia(mediaId);

      if (result.success) {
        res.json({
          success: true,
          message: 'Media deleted successfully'
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Media not found'
        });
      }
    } catch (error) {
      console.error('Delete media error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete media'
      });
    }
  },

  // Toggle like on media
  toggleLike: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const userId = req.user.user_id;

      const result = await Media.toggleLike(mediaId, userId);

      res.json({
        success: true,
        message: result.liked ? 'Media liked' : 'Media unliked',
        liked: result.liked
      });
    } catch (error) {
      console.error('Toggle like error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to toggle like'
      });
    }
  },

  // Add comment to media
  addComment: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const userId = req.user.user_id;
      const { comment, parent_comment_id } = req.body;

      if (!comment || comment.trim().length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Comment is required'
        });
      }

      const result = await Media.addComment(mediaId, userId, comment.trim(), parent_comment_id);

      res.json({
        success: true,
        message: 'Comment added successfully',
        comment_id: result.comment_id
      });
    } catch (error) {
      console.error('Add comment error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to add comment'
      });
    }
  },

  // Get media comments
  getComments: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const { limit = 50, offset = 0 } = req.query;

      const comments = await Media.getMediaComments(mediaId, parseInt(limit), parseInt(offset));

      res.json({
        success: true,
        data: comments
      });
    } catch (error) {
      console.error('Get comments error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get comments'
      });
    }
  },

  // Get media categories
  getCategories: async (req, res) => {
    try {
      const { type } = req.query;
      const categories = await Media.getCategories(type);

      res.json({
        success: true,
        data: categories
      });
    } catch (error) {
      console.error('Get categories error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get categories'
      });
    }
  },

  // Get albums
  getAlbums: async (req, res) => {
    try {
      const filters = {
        page: req.query.page || 1,
        limit: req.query.limit || 20,
        album_type: req.query.album_type,
        is_public: req.query.is_public !== 'false',
        created_by: req.query.created_by,
        search: req.query.search
      };

      const result = await Media.getAlbums(filters);

      res.json({
        success: true,
        data: result.albums,
        pagination: result.pagination
      });
    } catch (error) {
      console.error('Get albums error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get albums'
      });
    }
  },

  // Get album by ID
  getAlbumById: async (req, res) => {
    try {
      const { albumId } = req.params;
      const album = await Media.getAlbumById(albumId);

      if (!album) {
        return res.status(404).json({
          success: false,
          error: 'Album not found'
        });
      }

      res.json({
        success: true,
        data: album
      });
    } catch (error) {
      console.error('Get album by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get album'
      });
    }
  },

  // Create album
  createAlbum: async (req, res) => {
    try {
      const userId = req.user.user_id;
      const {
        album_name,
        description,
        album_type,
        cover_media_id,
        is_public,
        items
      } = req.body;

      if (!album_name || !album_type) {
        return res.status(400).json({
          success: false,
          error: 'Album name and type are required'
        });
      }

      const albumData = {
        album_name,
        description: description || '',
        album_type,
        cover_media_id: cover_media_id || null,
        is_public: is_public !== false,
        created_by: userId,
        items: items ? items.split(',').map(id => parseInt(id)) : []
      };

      const result = await Media.createAlbum(albumData);

      res.json({
        success: true,
        message: 'Album created successfully',
        album_id: result.album_id
      });
    } catch (error) {
      console.error('Create album error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create album'
      });
    }
  },

  // Get featured media
  getFeaturedMedia: async (req, res) => {
    try {
      const { limit = 12 } = req.query;
      const featured = await Media.getFeaturedMedia(parseInt(limit));

      res.json({
        success: true,
        data: featured
      });
    } catch (error) {
      console.error('Get featured media error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get featured media'
      });
    }
  },

  // Get media statistics (admin only)
  getStatistics: async (req, res) => {
    try {
      const stats = await Media.getStatistics();

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      console.error('Get media statistics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get media statistics'
      });
    }
  },

  // Serve media file
  serveMedia: async (req, res) => {
    try {
      const { mediaId } = req.params;
      const media = await Media.getMediaById(mediaId);

      if (!media) {
        return res.status(404).json({
          success: false,
          error: 'Media not found'
        });
      }

      // Check if file exists
      if (!fs.existsSync(media.file_path)) {
        return res.status(404).json({
          success: false,
          error: 'Media file not found'
        });
      }

      // Increment download count
      await pool.execute(
        'UPDATE media_items SET download_count = download_count + 1 WHERE media_id = ?',
        [mediaId]
      );

      // Log download
      await pool.execute(
        'INSERT INTO media_download_logs (media_id, user_id, ip_address, user_agent) VALUES (?, ?, ?, ?)',
        [mediaId, req.user?.user_id || null, req.ip, req.get('User-Agent')]
      );

      // Serve file
      res.sendFile(path.resolve(media.file_path));
    } catch (error) {
      console.error('Serve media error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to serve media'
      });
    }
  }
};

module.exports = mediaController;