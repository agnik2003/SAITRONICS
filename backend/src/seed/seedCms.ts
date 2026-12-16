import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { SiteContent } from '../models/SiteContent';
import { StoreSettings } from '../models/StoreSettings';
import { DEFAULT_SITE_CONTENT, DEFAULT_STORE_SETTINGS } from './cmsSeedData';

/**
 * Seeds default storefront CMS content and showroom settings if missing.
 */
export async function seedCmsIfEmpty(): Promise<{ contentSeeded: boolean; settingsSeeded: boolean }> {
  let contentSeeded = false;
  let settingsSeeded = false;

  const existingContent = await SiteContent.findOne({ singletonKey: 'default' });
  if (!existingContent) {
    await SiteContent.create(DEFAULT_SITE_CONTENT);
    contentSeeded = true;
  }

  const existingSettings = await StoreSettings.findOne({ singletonKey: 'default' });
  if (!existingSettings) {
    await StoreSettings.create(DEFAULT_STORE_SETTINGS);
    settingsSeeded = true;
  }

  return { contentSeeded, settingsSeeded };
}

if (require.main === module) {
  connectDB(env.MONGODB_URI)
    .then(() => seedCmsIfEmpty())
    .then((result) => {
      console.log('CMS seed check complete:', result);
      return disconnectDB();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('CMS seed failed:', err);
      process.exit(1);
    });
}
