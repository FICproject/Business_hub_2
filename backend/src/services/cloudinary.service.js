import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import { config } from '../config';

// Initialize Cloudinary instance if credentials are present
if (config.cloudinary.isConfigured) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
  console.log('[Cloudinary Service]: Successfully configured with Cloud Name:', config.cloudinary.cloudName);
} else {
  console.log('[Cloudinary Service]: Cloudinary credentials not detected. Falling back to secure local disk storage.');
}

export const cloudinaryService = {
  isConfigured: () => config.cloudinary.isConfigured,

  /**
   * Upload a file to Cloudinary from local disk path
   * @param {string} filePath - Absolute path to local file
   * @param {object} options - { folder, isPrivate, resourceType, tags }
   */
  async uploadFile(filePath, options = {}) {
    if (!config.cloudinary.isConfigured) {
      return {
        success: false,
        fallback: true,
        message: 'Cloudinary not configured. Stored locally.',
      };
    }

    try {
      const folder = options.folder ? `business_hub/${options.folder}` : 'business_hub/uploads';
      const resourceType = options.resourceType || 'auto';
      const isPrivate = Boolean(options.isPrivate);

      const uploadOptions = {
        folder,
        resource_type: resourceType,
        use_filename: true,
        unique_filename: true,
        overwrite: false,
        ...(isPrivate ? { type: 'authenticated' } : {}),
        tags: options.tags || ['business_hub'],
      };

      const result = await cloudinary.uploader.upload(filePath, uploadOptions);

      return {
        success: true,
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        bytes: result.bytes,
        resourceType: result.resource_type,
        isPrivate,
        isCloudinary: true,
      };
    } catch (error) {
      console.error('[Cloudinary Upload Error]:', error.message);
      return {
        success: false,
        error: error.message,
        fallback: true,
      };
    }
  },

  /**
   * Upload a buffer directly using upload stream
   */
  async uploadBuffer(buffer, options = {}) {
    if (!config.cloudinary.isConfigured) {
      return {
        success: false,
        fallback: true,
        message: 'Cloudinary not configured.',
      };
    }

    return new Promise((resolve) => {
      const folder = options.folder ? `business_hub/${options.folder}` : 'business_hub/uploads';
      const isPrivate = Boolean(options.isPrivate);

      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: options.resourceType || 'auto',
          ...(isPrivate ? { type: 'authenticated' } : {}),
        },
        (error, result) => {
          if (error) {
            console.error('[Cloudinary Buffer Upload Error]:', error.message);
            resolve({ success: false, error: error.message });
          } else {
            resolve({
              success: true,
              url: result.secure_url,
              publicId: result.public_id,
              format: result.format,
              bytes: result.bytes,
              resourceType: result.resource_type,
              isCloudinary: true,
            });
          }
        }
      );
      stream.end(buffer);
    });
  },

  /**
   * Generate a secure, time-limited signed download/preview URL for private assets
   * @param {string} publicId - Cloudinary asset public ID
   * @param {number} expiresInSeconds - Expiration time (default 120s)
   */
  getSignedUrl(publicId, expiresInSeconds = 120) {
    if (!config.cloudinary.isConfigured || !publicId) {
      return null;
    }

    try {
      const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
      return cloudinary.utils.url(publicId, {
        sign_url: true,
        type: 'authenticated',
        secure: true,
        expires_at: expiresAt,
      });
    } catch (error) {
      console.error('[Cloudinary Signed URL Error]:', error.message);
      return null;
    }
  },

  /**
   * Delete an asset from Cloudinary
   */
  async deleteFile(publicId, options = {}) {
    if (!config.cloudinary.isConfigured || !publicId) {
      return { success: false, message: 'Not configured or missing publicId.' };
    }

    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: options.resourceType || 'image',
        type: options.isPrivate ? 'authenticated' : 'upload',
      });
      return { success: result.result === 'ok', result };
    } catch (error) {
      console.error('[Cloudinary Delete Error]:', error.message);
      return { success: false, error: error.message };
    }
  },
};
