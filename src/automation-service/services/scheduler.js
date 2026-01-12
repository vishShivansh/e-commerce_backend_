const cron = require('node-cron');
const axios = require('axios');
const Automation = require('../models/Automation');

// Scheduler service to automatically publish scheduled posts
class AutomationScheduler {
  constructor() {
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) {
      console.log('[SCHEDULER] Already running');
      return;
    }

    // Run every minute to check for scheduled posts
    cron.schedule('* * * * *', async () => {
      await this.processScheduledPosts();
    });

    this.isRunning = true;
    console.log('[SCHEDULER] Automation scheduler started');
  }

  async processScheduledPosts() {
    try {
      const now = new Date();
      const scheduledPosts = await Automation.find({
        status: 'scheduled',
        scheduledDateTime: { $lte: now }
      });

      for (const post of scheduledPosts) {
        try {
          await this.publishPost(post);
        } catch (error) {
          console.error(`[SCHEDULER] Error publishing post ${post._id}:`, error);
          post.status = 'failed';
          post.errorMessage = error.message;
          await post.save();
        }
      }
    } catch (error) {
      console.error('[SCHEDULER] Error processing scheduled posts:', error);
    }
  }

  async publishPost(post) {
    try {
      const port = process.env.AUTOMATION_SERVICE_PORT || 5001;
      // Execute the automation (self-call)
      const response = await axios.post(`http://localhost:${port}/api/automation/execute`, {
        platform: post.platform,
        type: post.type,
        content: post.content,
        image: post.image,
        video: post.video,
        targetAudience: post.targetAudience,
        budget: post.budget,
        duration: post.duration
      });

      // Update post status
      post.status = 'published';
      post.publishedAt = new Date();
      post.apiResponse = response.data;
      await post.save();

      console.log(`[SCHEDULER] Post ${post._id} published successfully`);
    } catch (error) {
      post.status = 'failed';
      post.errorMessage = error.response?.data?.message || error.message;
      await post.save();
      throw error;
    }
  }
}

module.exports = new AutomationScheduler();

