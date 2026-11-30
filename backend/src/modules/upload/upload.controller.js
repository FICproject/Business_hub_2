import path from 'path';
import fs from 'fs';
import { config } from '../../config';
import { cloudinaryService } from '../../services/cloudinary.service';

export const handleSingleUpload = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }

    const { folder = 'media', isPrivate = 'false' } = req.body;
    let fileUrl = null;
    let publicId = null;
    let provider = 'local';

    if (cloudinaryService.isConfigured()) {
      const cloudRes = await cloudinaryService.uploadFile(req.file.path, {
        folder,
        isPrivate: isPrivate === 'true',
      });

      if (cloudRes.success) {
        fileUrl = cloudRes.url;
        publicId = cloudRes.publicId;
        provider = 'cloudinary';

        // Optional: remove temporary local file after Cloudinary upload
        try {
          if (fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
          }
        } catch {
          // ignore
        }
      }
    }

    if (!fileUrl) {
      const host = req.get('x-forwarded-host') || req.get('host');
      const protocol = req.get('x-forwarded-proto') || req.protocol;
      const baseApiUrl = host ? `${protocol}://${host}` : (config.apiUrl || 'https://business-hub-2.onrender.com');
      fileUrl = `${baseApiUrl}/uploads/${req.file.filename}`;
      provider = 'local';
    }

    return res.json({
      success: true,
      message: 'File uploaded successfully.',
      url: fileUrl,
      publicId,
      provider,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
