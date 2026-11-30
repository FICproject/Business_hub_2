import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
export const config = {
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '5000', 10),
    apiUrl: process.env.API_URL || (process.env.NODE_ENV === 'production' ? 'https://business-hub-2.onrender.com' : 'http://localhost:5000'),
    clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
    adminUrl: process.env.ADMIN_URL || 'http://localhost:3001',
    mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/business_hub',
    jwtSecret: process.env.JWT_SECRET || 'business_hub_jwt_super_secret_key_2026_default',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    minAge: 18,
    // Cloudinary Storage Config
    cloudinary: {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
        apiKey: process.env.CLOUDINARY_API_KEY || '',
        apiSecret: process.env.CLOUDINARY_API_SECRET || '',
        isConfigured: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
    },
    // Razorpay Payment Gateway Config
    razorpay: {
        keyId: process.env.RAZORPAY_KEY_ID || '',
        keySecret: process.env.RAZORPAY_KEY_SECRET || '',
        webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
        isConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    },
};
