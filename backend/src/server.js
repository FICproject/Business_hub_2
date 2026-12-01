import app from './app';
import { config } from './config';
import { connectDB } from './config/db';
import { seedData } from './utils/seed';
import { dbStore } from './services/storage';
import { runSubscriptionLifecycleSweep } from './modules/subscriptions/subscriptions.controller';
const startServer = async () => {
    // Connect directly to MongoDB Atlas
    await connectDB();
    // Load all collections from MongoDB Atlas
    await dbStore.init();
    // If Administrator account is missing, initialize clean platform essentials
    const adminExists = dbStore.collection.users.some((u) => u.roles?.includes('admin'));
    if (!adminExists) {
        await seedData();
    }
    // Initial subscription lifecycle check & periodic sweep (every 6 hours)
    runSubscriptionLifecycleSweep();
    setInterval(() => {
        try {
            runSubscriptionLifecycleSweep();
        } catch (err) {
            console.error('[Subscription Sweep Error]:', err.message);
        }
    }, 6 * 60 * 60 * 1000);
    app.listen(config.port, () => {
        console.log(`====================================================`);
        console.log(`   BUSINESS HUB UNIFIED API SERVER`);
        console.log(`   Running on: http://localhost:${config.port}`);
        console.log(`   Environment: ${config.env}`);
        console.log(`   Health Check: http://localhost:${config.port}/api/health`);
        console.log(`====================================================`);
    });
};
startServer().catch((err) => {
    console.error('Fatal error starting Business Hub server:', err);
});
